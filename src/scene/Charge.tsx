import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { engine, useLang, useStore, type Quality } from '../store/store';
import { ballPosition, chargeMarks, type BallSeed } from '../sim/ballMotion';
import { segmentCentroid } from '../engineering/charge';
import { detachmentAngle } from '../engineering/charge';
import { rng } from '../sim/signals';
import { smoothstep } from '../engineering/guard';
import { fmt } from '../i18n';
import { MATERIALS } from '../config/defaults';
import type { Machine } from './buildMachine';

const COUNTS: Record<Quality, [number, number]> = { low: [900, 2400], medium: [2200, 3800], high: [3800, 7000] };
/** Chamber 2 is drawn with balls in its outer layers only. Powder fills the inside. */
const S_MIN2 = 0.78;

/** Dark and light grains, so that the powder between the balls does not look like a smooth block. */
function powderTexture() {
  const el = document.createElement('canvas'); el.width = el.height = 256; const g = el.getContext('2d')!, r = rng(77);
  g.fillStyle = '#b5b2ab'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { const v = 70 + r() * 185; g.fillStyle = `rgba(${v},${v},${v * 0.97},0.5)`; g.beginPath(); g.arc(r() * 256, r() * 256, 1 + r() * 4, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(el); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 1.6); t.colorSpace = THREE.SRGBColorSpace; return t;
}
interface Set { mesh: THREE.InstancedMesh; seeds: (BallSeed & { x: number; r: number; big: number })[]; enlarge: number }

function makeSet(n: number, x0: number, len: number, sMin: number, J: number, D: number, grading: Record<string, number>, sorted: boolean, seed: number, mat: THREE.Material): Set {
  const r = rng(seed), classes = Object.entries(grading).map(([d, w]) => ({ d: Number(d), w })).sort((a, b) => b.d - a.d);
  // number of balls per class follows mass / volume, softened so that big balls stay visible
  const share = classes.map((c) => c.w / c.d ** 1.5), sum = share.reduce((a, b) => a + b, 0) || 1;
  const sizes: number[] = []; classes.forEach((c, i) => { for (let k = 0; k < Math.round((n * share[i]) / sum); k++) sizes.push(c.d); });
  while (sizes.length < n) sizes.push(classes.at(-1)?.d ?? 30); sizes.length = n;
  const v3 = sizes.reduce((a, d) => a + d ** 3, 0);
  const volume = J * (Math.PI / 4) * D * D * len * (1 - sMin * sMin) * 0.6;
  const scale = Math.cbrt((6 * volume) / (Math.PI * v3)); // metres per mm of ball diameter
  // sizes are in falling order: the running volume gives an even filling along the chamber
  let run = 0;
  const seeds = sizes.map((d) => {
    const rad = (d * scale) / 2; run += d ** 3 / v3;
    // classifying liners sort: big balls at the inlet side, small balls at the outlet side
    const x = sorted ? Math.min(1, Math.max(0, run + 0.16 * (r() - 0.5))) : r();
    return { s: Math.sqrt(sMin * sMin + (1 - sMin * sMin) * r()), u: r(), c: r(), x: x0 + rad + x * (len - 2 * rad), r: rad, big: r() };
  });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 11, 8), mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.userData = { part: 'balls', move: null };
  const warm = new THREE.Color('#b59f86'), cold = new THREE.Color('#8e9ba3'), c = new THREE.Color();
  const all = [90, 20];
  sizes.forEach((d, i) => mesh.setColorAt(i, c.copy(cold).lerp(warm, Math.min(1, Math.max(0, (d - all[1]) / (all[0] - all[1])))).multiplyScalar(0.75 + 0.4 * r())));
  return { mesh, seeds, enlarge: (scale * 1000) };
}

const p = { y: 0, z: 0 };
function place(set: Set, y0: number, leakTo: number | null, mixFrom: number, len: number) {
  const a = set.mesh.instanceMatrix.array as Float32Array, m = engine.motion, loop = engine.loop, leak = engine.fx.ballLeak;
  const mix = Math.min(1, (1 - engine.fx.lift) * 1.2 + (engine.faultId === 'wrongGrading' ? 1 : 0));
  for (let i = 0; i < set.seeds.length; i++) {
    const b = set.seeds[i], o = i * 16; ballPosition(b, loop, m, b.r, p);
    let x = b.x;
    if (mixFrom >= 0 && mix > 0) x += (mixFrom + b.r + b.big * (len - 2 * b.r) - x) * mix; // sorting is lost
    if (leakTo !== null && leak > 0 && b.big < 0.12 * leak) x = leakTo + b.u * 4; // balls that passed a broken diaphragm
    a[o] = a[o + 5] = a[o + 10] = b.r; a[o + 15] = 1; a[o + 12] = x; a[o + 13] = y0 + p.y; a[o + 14] = p.z;
  }
  set.mesh.instanceMatrix.needsUpdate = true;
}

export const enlargement = { value: 1 };

export function Charge({ machine }: { machine: Machine }) {
  const quality = useStore((s) => s.quality), section = useStore((s) => s.section), selected = useStore((s) => s.selected);
  const transparency = useStore((s) => s.partTransparency.balls ?? 0);
  const { config: c, layout: L } = machine;
  const mats = useMemo(() => {
    const flat = (m: THREE.MeshStandardMaterial, color: string) => { m.onBeforeCompile = (s) => { s.uniforms.uCut = { value: new THREE.Color(color) }; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uCut;\nvoid main() {').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n if (!gl_FrontFacing) gl_FragColor = vec4(uCut, opacity);'); }; return m; };
    return { ball: flat(new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.75, side: THREE.DoubleSide }), '#5a6166'), powder: flat(new THREE.MeshStandardMaterial({ color: MATERIALS[c.material].color, map: powderTexture(), roughness: 1, metalness: 0, side: THREE.DoubleSide }), '#6d675d') };
  }, [c.material]);
  useEffect(() => () => { mats.ball.dispose(); mats.powder.map?.dispose(); mats.powder.dispose(); }, [mats]);
  const sets = useMemo(() => {
    const [n1, n2] = COUNTS[quality];
    const a = L.two ? makeSet(n1, 0, c.L1, 0, c.J, c.D, c.grading1, false, 17, mats.ball) : makeSet(n1 + n2, 0, c.L1, 0.6, c.J, c.D, c.grading1, false, 17, mats.ball);
    const b = L.two ? makeSet(n2, L.x2, c.L2, S_MIN2, c.J, c.D, c.grading2, true, 91, mats.ball) : null;
    enlargement.value = a.enlarge;
    return { a, b };
  }, [c, L, quality, mats]);
  useEffect(() => () => { for (const s of [sets.a, sets.b]) if (s) { s.mesh.geometry.dispose(); s.mesh.dispose(); } }, [sets]);

  // powder between the balls
  const powder = useRef<THREE.Group>(null), key = useRef(-1);
  const bodies = useMemo(() => (L.two ? [[0, L.x1], [L.x2, L.x3]] : [[0, L.x3]]).map(([x0, x1]) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mats.powder); m.position.x = x0; m.userData = { part: 'balls', move: null, len: x1 - x0 }; m.receiveShadow = true; return m; }), [L, mats]);
  const rebuild = () => {
    const loop = engine.loop; key.current = loop.theta;
    const pts: THREE.Vector2[] = []; for (let i = 0; i < loop.n; i += 3) pts.push(new THREE.Vector2(-loop.pts[i * 2 + 1], loop.pts[i * 2] - loop.cy));
    for (const m of bodies) { m.geometry.dispose(); m.geometry = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: m.userData.len - 0.02, bevelEnabled: false }).rotateY(Math.PI / 2); }
  };
  useEffect(() => { rebuild(); return () => { for (const m of bodies) m.geometry.dispose(); }; }, [bodies]);

  useEffect(() => {
    const planes = section === 'cross' ? [new THREE.Plane(new THREE.Vector3(1, 0, 0), -2)] : [];
    for (const m of [mats.ball, mats.powder]) { m.clippingPlanes = planes; m.transparent = transparency > 0; m.opacity = 1 - transparency / 100; m.depthWrite = transparency < 40; m.needsUpdate = true; }
    mats.ball.emissive.set(selected === 'balls' ? '#5a2c06' : '#000000');
  }, [section, transparency, selected, mats]);

  useFrame(() => {
    if (key.current !== engine.loop.theta) rebuild();
    const y = L.axisY;
    place(sets.a, y, L.two ? L.x2 + 0.2 : null, -1, 1);
    if (sets.b) place(sets.b, y, null, L.x2, c.L2);
    const g = powder.current; if (!g) return;
    const cen = smoothstep(0.98, 1.1, engine.relSpeed); g.visible = cen < 0.5;
    g.position.y = y; g.rotation.x = -engine.delta;
    [engine.material.level1, engine.material.level2].forEach((lv, i) => {
      const m = bodies[i]; if (!m) return;
      const base = i === 1 || !L.two ? 0.74 : 0.58, s = Math.min(1.1, Math.max(0.3, base + 0.26 * (lv - 1)) );
      m.scale.set(1, s, Math.min(s, 0.985)); m.position.y = engine.loop.cy;
    });
  });
  return (
    <group>
      <primitive object={sets.a.mesh} /> {sets.b && <primitive object={sets.b.mesh} />}
      <group ref={powder}>{bodies.map((m, i) => <primitive key={i} object={m} />)}</group>
    </group>
  );
}

/** Toe, shoulder, centre of gravity, torque arm and detachment angle, drawn in the cross-section. */
export function ChargeGeometry({ machine }: { machine: Machine }) {
  const on = useStore((s) => s.overlays.charge), lang = useLang(); useStore((s) => s.tick);
  if (!on) return null;
  const L = machine.layout, D = machine.config.D, x = 1.93, y = L.axisY, loop = engine.loop;
  const cg = segmentCentroid(D, engine.effectiveJ), k = chargeMarks(loop, engine.delta, cg);
  const rel = engine.relSpeed, a = rel > 0.05 && rel < 1 ? detachmentAngle(rel) : null, R = D / 2;
  const v = (q: { y: number; z: number }): [number, number, number] => [x, y + q.y, q.z];
  const lab = 'whitespace-nowrap rounded bg-ink/85 px-1.5 py-0.5 text-[11px] text-fog pointer-events-none select-none';
  const arrow: [number, number, number] = [x, y + k.cog.y - 0.95, k.cog.z];
  return (
    <group renderOrder={20}>
      <Line points={[[x, y, 0], v(k.toe)]} color="#8fb7cc" lineWidth={1.2} dashed dashSize={0.12} gapSize={0.08} depthTest={false} />
      <Line points={[[x, y, 0], v(k.shoulder)]} color="#8fb7cc" lineWidth={1.2} dashed dashSize={0.12} gapSize={0.08} depthTest={false} />
      <Line points={[v(k.toe), v(k.shoulder)]} color="#8fb7cc" lineWidth={1.6} depthTest={false} />
      <Line points={[[x, y + 0.2, 0], [x, y - R, 0]]} color="#e8eef1" lineWidth={1} dashed dashSize={0.08} gapSize={0.06} depthTest={false} />
      <Line points={[[x, y + k.cog.y, 0], v(k.cog)]} color="#f28c28" lineWidth={4} depthTest={false} />
      <Line points={[v(k.cog), arrow]} color="#f28c28" lineWidth={3} depthTest={false} />
      <mesh position={arrow} rotation={[Math.PI, 0, 0]} renderOrder={21}><coneGeometry args={[0.07, 0.2, 14]} /><meshBasicMaterial color="#f28c28" depthTest={false} /></mesh>
      <mesh position={v(k.cog)} renderOrder={22}><sphereGeometry args={[0.075, 16, 12]} /><meshBasicMaterial color="#ffd9ad" depthTest={false} /></mesh>
      {a !== null && <>
        <Line points={[[x, y, 0], [x, y + R, 0]]} color="#d8c25a" lineWidth={1} dashed dashSize={0.08} gapSize={0.06} depthTest={false} />
        <Line points={[[x, y, 0], [x, y + R * Math.cos(a), R * Math.sin(a)]]} color="#d8c25a" lineWidth={2} depthTest={false} />
        <Line points={Array.from({ length: 20 }, (_, i) => [x, y + 0.7 * Math.cos((a * i) / 19), 0.7 * Math.sin((a * i) / 19)] as [number, number, number])} color="#d8c25a" lineWidth={1.5} depthTest={false} />
        <Html position={[x, y + 0.95 * Math.cos(a / 2), 0.95 * Math.sin(a / 2)]} center><span className={lab}>{lang === 'de' ? 'Ablösewinkel' : 'Detachment'} {fmt((a * 180) / Math.PI, 1, lang)}°</span></Html>
      </>}
      <Html position={v({ y: k.toe.y * 1.1, z: k.toe.z * 1.1 })} center><span className={lab}>{lang === 'de' ? 'Fuß' : 'Toe'}</span></Html>
      <Html position={v({ y: k.shoulder.y * 1.12, z: k.shoulder.z * 1.12 })} center><span className={lab}>{lang === 'de' ? 'Schulter' : 'Shoulder'}</span></Html>
      <Html position={[x, y + k.cog.y - 1.12, k.cog.z]} center><span className={lab}>{fmt((engine.ballMass * 9.81) / 1000, 2, lang)} MN</span></Html>
      <Html position={[x, y + k.cog.y + 0.2, k.cog.z / 2]} center><span className={lab}>{lang === 'de' ? 'Hebelarm' : 'Torque arm'} {fmt(k.cog.z, 2, lang)} m</span></Html>
    </group>
  );
}
