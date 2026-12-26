import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { engine, useLang, useStore } from '../store/store';
import { ballPosition } from '../sim/ballMotion';
import { DELAY_ELEVATOR, DELAY_RETURN } from '../sim/material';
import { rng } from '../sim/signals';
import { rad } from '../engineering/guard';
import { fmt, l, type L as Text } from '../i18n';
import type { Machine } from './buildMachine';
import type { V3 } from './geo';
import { NOZZLES, SPRAY_ANGLE } from './build/girth';

/** Stages of the material path. The order is the order in the plant. */
export const STAGES: Text[] = [
  l('Feed: fresh material and returns enter the mill', 'Aufgabe: Frischgut und Grieße gelangen in die Mühle'), l('Chamber 1: coarse grinding by impact', 'Kammer 1: Grobmahlung durch Schlag'), l('Intermediate diaphragm: material passes, balls stay', 'Trennwand: Material geht durch, Kugeln bleiben'),
  l('Chamber 2: fine grinding by friction', 'Kammer 2: Feinmahlung durch Reibung'), l('Discharge diaphragm and housing', 'Austragswand und Austragsgehäuse'), l('Bucket elevator', 'Becherwerk'), l('Separator: sorting by fineness', 'Sichter: Trennung nach Feinheit'),
  l('Fines leave as product', 'Feingut geht als Produkt'), l('Coarse returns go back to the mill inlet', 'Grieße gehen zurück zum Mühleneinlauf'),
];
interface Path { curve: THREE.CatmullRomCurve3 }
const path = (pts: V3[]): Path => ({ curve: new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1) });
const N = 1100, NA = 260;
const V = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), COL = new THREE.Color(), COARSE = new THREE.Color('#a8713c'), FINE = new THREE.Color('#efe6d2');
const yz = { y: 0, z: 0 };

export function MaterialFlow({ machine }: { machine: Machine }) {
  const on = useStore((s) => s.overlays.material), follow = useStore((s) => s.follow), lang = useLang(), stage = useStore((s) => s.followStage);
  const { layout: L, config: c, design: d } = machine;
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null, camera = useThree((s) => s.camera);
  const label = useRef<THREE.Group>(null);
  const sim = useMemo(() => {
    const y = L.axisY, E = L.elevator, S = L.separator, F = L.filter, x0 = (L.slide ? -0.6 : L.xIn - L.jw / 2 - 0.2);
    const paths: Record<number, Path> = {
      0: path([[x0 - 2.9, y + 3.6, 0], [x0 - 0.6, y + 3.55, 0], [x0 - 0.55, y + 2, 0], [x0 + 0.1, y - 0.1, 0], [0.1, y - L.R * 0.45, 0.1]]),
      4: path([[L.x3, y - L.R * 0.35, 0.3], [L.xEnd + 0.6, y - L.jr * 0.5, 0.1], [L.dischargeX, y - 1, 0], [L.dischargeX, y - 2.6, 0.1], ...(L.wet ? [[L.dischargeX, 1.2, 0] as V3] : [[L.dischargeX, 1.1, E.z + 0.6] as V3])]),
      5: path([[E.x, 0.9, E.z + 0.4], [E.x, E.h * 0.5, E.z + 0.55], [E.x, E.h + 0.6, E.z + 0.2], [E.x - 0.7, E.h + 0.45, E.z]]),
      6: L.closed ? path([[E.x - 0.7, E.h + 0.4, E.z], [S.x + 0.5, S.y + 2.2, S.z], [S.x + 1.2, S.y + 1.5, S.z + 0.5], [S.x + 0.3, S.y + 1.0, S.z + 1.2]]) : path([[E.x - 0.7, E.h + 0.4, E.z], [S.x, 11.6, F.z]]),
      7: L.closed ? path([[S.x, S.y + 1, S.z], [S.x - 1.5, S.y + 1.4, S.z], [S.x - 2.8, S.y + 1.5, S.z], [F.x + 1.6, 11.5, F.z], [F.x + 1.2, 7.5, F.z], [F.x + 0.4, 3.3, F.z], [F.x - 1.6, 3.25, F.z]]) : path([[S.x, 11.4, F.z], [S.x, 6, F.z]]),
      8: path([[S.x, S.y - 0.5, S.z], [S.x, S.y - 2.4, S.z], [x0 - 0.55, y + 3.1, -0.55], [x0 - 0.55, y + 2, -0.1], [x0 + 0.1, y - 0.1, 0], [0.1, y - L.R * 0.45, 0.1]]),
    };
    if (L.wet) paths[7] = path([[L.dischargeX + 1.2, 0.7, 0.7], [L.dischargeX + 1.9, y + 2.5, 0.7], [L.dischargeX + 1.9, y + 3, -7]]);
    const r = rng(5), A = d.sepFeed / 3600, m1 = L.two ? c.materialMass * Math.min(0.7, Math.max(0.2, (c.L1 / d.L) * 1.13)) : c.materialMass;
    // time spent in each stage at nominal speed, seconds
    const T = [10, m1 / A, L.two ? 4 : 0.01, L.two ? (c.materialMass - m1) / A : 0.01, L.wet ? 6 : DELAY_ELEVATOR * 0.25, L.wet ? 0.01 : DELAY_ELEVATOR * 0.5, L.wet ? 0.01 : DELAY_ELEVATOR * 0.25, 12, DELAY_RETURN];
    const back = L.closed ? 1 - 1 / d.circulation : 0;
    const weights = T.map((t, i) => t * (i === 0 || i === 7 ? 1 / d.circulation : i === 8 ? back : 1)), sum = weights.reduce((a, b) => a + b, 0);
    const parts = Array.from({ length: N }, () => { let q = r() * sum, st = 0; while (st < 8 && q > weights[st]) { q -= weights[st]; st++; } return { st, t: r(), s: 0.72 + 0.3 * r(), u: r(), c: 1, o1: r() - 0.5, o2: r() - 0.5, turns: Math.floor(r() * 2), v: 0.8 + 0.4 * r() }; });
    Object.assign(parts[0], { st: 0, t: 0, turns: 0, s: 1, v: 1 });
    return { paths, T, back, parts, last: engine.time, r };
  }, [machine]);
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: '#5a4630', emissiveIntensity: 0.35 }), N); m.frustumCulled = false; m.raycast = () => {}; for (let i = 0; i < N; i++) m.setColorAt(i, COL.set('#fff')); return m; }, []);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  useEffect(() => { if (follow) { Object.assign(sim.parts[0], { st: 0, t: 0, turns: 0 }); useStore.getState().set({ followStage: 0 }); } }, [follow, sim]);

  useFrame(() => {
    const dt = engine.time - sim.last; sim.last = engine.time; if (dt < 0) return;
    mesh.visible = on || follow; if (!mesh.visible) return;
    const sp = Math.max(0, engine.omega) / engine.nominalOmega, y = L.axisY, motion = engine.motion, feeding = engine.feedOn;
    for (let i = 0; i < N; i++) {
      const p = sim.parts[i], lead = i === 0 && follow;
      const inMill = p.st === 1 || p.st === 3, slow = p.st === 1 ? engine.fx.flow1 * sp : p.st === 3 ? engine.fx.flow2 * sp : p.st === 2 ? sp : p.st === 0 && !feeding ? 0 : engine.running ? 1 : 0.2;
      p.t += (dt * slow * (lead ? 1 : p.v)) / sim.T[p.st];
      let guard = 0;
      while (p.t >= 1 && guard++ < 12) {
        p.t = (p.t - 1) * 0.5;
        if (p.st === 6) { const again = lead ? p.turns < Math.round(d.circulation) - 1 : sim.r() < sim.back; p.st = again && L.closed ? 8 : 7; }
        else if (p.st === 7) { p.st = 0; p.turns = 0; } else if (p.st === 8) { p.st = 1; p.turns++; }
        else p.st++;
        p.u = lead ? 0.1 : sim.r();
      }
      if (inMill || p.st === 2) {
        const [a, b] = p.st === 1 ? [0.1, L.x1] : p.st === 2 ? [L.x1, L.x2] : [L.x2, L.x3];
        ballPosition(p, engine.loop, motion, 0.03, yz); V.set(a + (b - a) * p.t, y + yz.y, yz.z);
      } else { sim.paths[p.st].curve.getPoint(p.t, V); const w = p.st === 5 ? 0.28 : 0.13; if (!lead) { V.x += p.o1 * w; V.z += p.o2 * w; V.y += (p.o1 + p.o2) * 0.05; } }
      const wear = Math.min(1, p.turns * 0.35 + (p.st === 1 ? 0.35 * p.t : p.st > 1 ? 0.35 : 0) + (p.st === 3 ? 0.4 * p.t : p.st > 3 && p.st < 8 ? 0.4 : 0)), size = lead ? 0.13 : 0.055 - 0.028 * wear;
      mesh.setMatrixAt(i, M4.makeScale(size, size, size).setPosition(V));
      if (lead) {
        mesh.setColorAt(i, COL.set('#ff7a1a')); label.current?.position.copy(V);
        if (useStore.getState().followStage !== p.st) useStore.getState().set({ followStage: p.st });
        if (controls) { const k = 0.08, dx = V.x - controls.target.x, dy = V.y - controls.target.y, dz = V.z - controls.target.z; controls.target.x += dx * k; controls.target.y += dy * k; controls.target.z += dz * k; camera.position.x += dx * k; camera.position.y += dy * k; camera.position.z += dz * k; }
      } else mesh.setColorAt(i, COL.copy(COARSE).lerp(FINE, p.st === 8 ? wear * 0.5 : wear));
    }
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <><primitive object={mesh} />{follow && <group ref={label}><Html center position={[0, 0.5, 0]}><span className="pointer-events-none whitespace-nowrap rounded bg-torque px-2 py-1 text-xs font-semibold text-ink">{STAGES[stage][lang]}</span></Html></group>}</>;
}

export function AirFlow({ machine }: { machine: Machine }) {
  const on = useStore((s) => s.overlays.air), L = machine.layout;
  const sim = useMemo(() => {
    const y = L.axisY, F = L.filter, r = rng(33);
    const duct = path([[L.xEnd + 0.4, y + 0.4, 0], [L.dischargeX, y + 1, 0], [L.dischargeX, y + 3.6, -0.4], [L.dischargeX - 2.2, y + 4.2, -3.6], [L.xEnd * 0.5 + 3, y + 4.3, -3.75], [F.x + 3.2, y + 4.3, -3.9], [F.x + 1.4, 7.6, F.z + 1.2]]);
    return { duct, len: duct.curve.getLength(), last: engine.time, parts: Array.from({ length: NA }, () => ({ s: r() * (L.xEnd + 24), a: r(), b: r() })) };
  }, [L]);
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.022, 0.022), new THREE.MeshBasicMaterial({ color: '#8fd3f0', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }), NA); m.frustumCulled = false; m.raycast = () => {}; return m; }, []);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  useFrame(() => {
    const dt = engine.time - sim.last; sim.last = engine.time; mesh.visible = on && !L.wet && engine.running; if (!mesh.visible || dt < 0) return;
    const v = machine.config.airVelocity * engine.fx.ventilation, mill = L.xEnd + 1.5, total = mill + sim.len, R = L.R;
    for (let i = 0; i < NA; i++) {
      const p = sim.parts[i]; p.s = (p.s + dt * (p.s < mill ? v : v * 9)) % total;
      if (p.s < mill) {
        // free space above the charge, narrowed to the central screen at the diaphragm
        const x = p.s - 1.1, d = L.two ? Math.abs(x - (L.x1 + L.x2) / 2) : 9, squeeze = Math.min(1, 0.22 + d * 0.55, 0.3 + Math.max(0, x + 0.6) * 0.5, 0.25 + Math.max(0, L.xEnd - x) * 0.6);
        const ang = Math.PI * 2 * p.a, q = Math.sqrt(p.b) * R * 0.48;
        V.set(x, L.axisY + (Math.sin(ang) * q + R * 0.34) * squeeze, (Math.cos(ang) * q * 1.3 - R * 0.28) * squeeze); mesh.setMatrixAt(i, M4.makeScale(0.35, 1, 1).setPosition(V));
      } else {
        const t = (p.s - mill) / sim.len; sim.duct.curve.getPoint(t, V); const dir = sim.duct.curve.getTangent(t); Q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        V.y += (p.a - 0.5) * 0.4; V.z += (p.b - 0.5) * 0.4; M4.compose(V, Q, new THREE.Vector3(0.8, 1, 1)); mesh.setMatrixAt(i, M4);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

/** Orange arrows from the motor to the mill shell. Speed follows the power, size follows the torque. */
export function TorqueFlow({ machine }: { machine: Machine }) {
  const on = useStore((s) => s.overlays.torque), lang = useLang(); useStore((s) => s.tick);
  const { layout: L, config: c, design: d } = machine, y = L.axisY;
  const routes = useMemo(() => {
    const out: { curve: THREE.CurvePath<THREE.Vector3>; len: number }[] = [];
    const line = (pts: V3[]) => { const p = new THREE.CurvePath<THREE.Vector3>(); for (let i = 1; i < pts.length; i++) p.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i - 1]), new THREE.Vector3(...pts[i]))); out.push({ curve: p, len: p.getLength() }); };
    if (d.geared) for (const s of c.drive === 'dual' ? [1, -1] : [1]) {
      const g = L.gb, o2 = g.x - 0.2 * L.k, o1 = g.x + 0.32 * L.k, a = Math.atan2(L.pz * s, -(L.py - y));
      const rim: V3[] = Array.from({ length: 20 }, (_, i) => { const q = a + (s > 0 ? 1 : 1) * (i / 19) * 1.9; return [L.gearX, y - L.girthR * 0.93 * Math.cos(q), L.girthR * 0.93 * Math.sin(q)]; });
      const last = rim[rim.length - 1], k = (L.shellOut + 0.06) / (L.girthR * 0.93);
      line([[L.motorX, L.py, s * g.zMotor], [o1, L.py, s * g.zMotor], [o1, L.py, s * g.zInter], [o2, L.py, s * g.zInter], [o2, L.py, s * L.pz], [L.gearX, L.py, s * L.pz], ...rim, [L.gearX, y + (last[1] - y) * k, last[2] * k], [1, y + (last[1] - y) * k, last[2] * k]]);
    } else if (c.drive === 'central') line([[L.central.motorX, y, 0], [L.xEnd + 0.4, y, 0], [L.xEnd + 0.2, y + L.shellOut + 0.05, 0], [1, y + L.shellOut + 0.05, 0]]);
    else for (const q of [0, 2.1, 4.2]) { const r = L.shellOut + 0.7, ring: V3[] = Array.from({ length: 24 }, (_, i) => [L.gearX, y - r * Math.cos(q + (i / 23) * 1.8), r * Math.sin(q + (i / 23) * 1.8)]), e = ring[23], k = (L.shellOut + 0.05) / r; line([...ring, [L.gearX, y + (e[1] - y) * k, e[2] * k], [1, y + (e[1] - y) * k, e[2] * k]]); }
    return out;
  }, [machine]);
  const n = 34;
  const obj = useMemo(() => {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#f28c28', transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }), glow = new THREE.MeshBasicMaterial({ color: '#f28c28', transparent: true, opacity: 0.3, depthTest: false, toneMapped: false });
    const cones = routes.map((r) => { const m = new THREE.InstancedMesh(new THREE.ConeGeometry(0.13, 0.34, 14), mat, n); m.frustumCulled = false; m.renderOrder = 30; m.raycast = () => {}; g.add(m); for (const c of r.curve.curves) { const l3 = c as THREE.LineCurve3, dir = l3.v2.clone().sub(l3.v1), len = dir.length(); if (len < 1e-3) continue; const t = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 8), glow); t.position.copy(l3.v1).addScaledVector(dir, 0.5); t.quaternion.setFromUnitVectors(UP, dir.normalize()); t.renderOrder = 29; t.raycast = () => {}; g.add(t); } return m; });
    return { g, cones, mat, glow };
  }, [routes]);
  useEffect(() => () => { obj.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); obj.mat.dispose(); obj.glow.dispose(); }, [obj]);
  const phase = useRef(0);
  useFrame((_, dt) => {
    const load = engine.driveTorque / d.torque; obj.g.visible = on && load > 0.02; if (!obj.g.visible) return;
    if (!useStore.getState().paused) phase.current += Math.min(dt, 0.05) * (0.25 + 1.9 * Math.max(0, engine.omega / engine.nominalOmega)) * Math.min(2, useStore.getState().timeFactor);
    routes.forEach((r, k) => {
      for (let i = 0; i < n; i++) { const t = ((phase.current / r.len + i / n) % 1 + 1) % 1; r.curve.getPointAt(t, V); const a = r.curve.getPointAt(Math.min(1, t + 0.004)), b = r.curve.getPointAt(Math.max(0, t - 0.004)); Q.setFromUnitVectors(UP, a.sub(b).normalize()); const s = (0.55 + 0.75 * t) * (0.6 + 0.4 * load); M4.compose(V, Q, new THREE.Vector3(s, s, s)); obj.cones[k].setMatrixAt(i, M4); }
      obj.cones[k].instanceMatrix.needsUpdate = true;
    });
  });
  const load = engine.driveTorque / d.torque, tag = (p: V3, name: Text, v: number) => <Html key={name.en} position={p} center zIndexRange={[20, 0]}><span className="pointer-events-none whitespace-nowrap rounded bg-ink/90 px-2 py-1 text-xs text-fog">{name[lang]} <b className="text-torque">{fmt(v, v < 100 ? 1 : 0, lang)} kNm</b></span></Html>;
  return <><primitive object={obj.g} />{on && load > 0.02 && <>
    {c.drive === 'central' ? tag([L.central.motorX, y + 2.2, 0], l('Motor', 'Motor'), (d.motorTorque * load) / 1000) : d.geared && tag([L.motorX, L.py + 2.3 * L.k, L.gb.zMotor], l('Motor', 'Motor'), (d.motorTorque * load) / 1000 / d.pinions)}
    {d.geared && tag([L.gearX, L.py - 0.75, L.pz + 0.8], l('Pinion shaft', 'Ritzelwelle'), d.pinionTorque * load)}
    {tag([L.xEnd * 0.35, y + L.shellOut + 0.7, 0], l('Mill shell', 'Mühlenmantel'), engine.driveTorque)}
  </>}</>;
}

/** Spray cones on the girth gear and the lubricant film in the mesh. */
export function SprayEffects({ machine }: { machine: Machine }) {
  const { layout: L, design: d } = machine;
  const g = useMemo(() => {
    const grp = new THREE.Group(); if (!d.geared) return { grp, cones: [], films: [] };
    const a = rad(SPRAY_ANGLE), tip = L.girthR + L.m, rs = tip + 0.13;
    const cones = Array.from({ length: NOZZLES }, (_, i) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.2, 18, 1, true), new THREE.MeshBasicMaterial({ color: '#d8c98f', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(L.gearX + L.face * ((i + 0.5) / NOZZLES - 0.5), L.axisY - (rs - 0.06) * Math.sin(a), (rs - 0.06) * Math.cos(a)); m.quaternion.setFromUnitVectors(UP, new THREE.Vector3(0, -Math.sin(a), Math.cos(a))); m.raycast = () => {}; grp.add(m); return m;
    });
    // film patches between the flanks, one per zone of the pinion face
    const dir = new THREE.Vector3(0, L.py - L.axisY, L.pz).normalize();
    const films = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry((L.face / 6) * 0.94, 0.16, 0.012), new THREE.MeshBasicMaterial({ color: '#2a2519', transparent: true, opacity: 0.75, depthWrite: false })); m.position.set(L.gearX + L.face * ((i + 0.5) / 6 - 0.5), L.axisY + dir.y * L.girthR, dir.z * L.girthR); m.rotation.x = Math.atan2(-dir.y, dir.z); m.raycast = () => {}; grp.add(m); return m; });
    return { grp, cones, films };
  }, [machine]);
  useEffect(() => () => { g.grp.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); }, [g]);
  useFrame(() => {
    const on = engine.spray > 0.3 && engine.time % 5 < 2.4;
    g.cones.forEach((m, i) => { m.visible = on && !(i === 3 && engine.fx.nozzleBlocked > 0.3); });
    g.films.forEach((m, i) => { const dry = i === 4 ? engine.fx.nozzleBlocked : 0, mat = m.material as THREE.MeshBasicMaterial; m.visible = engine.spray > 0.1; mat.color.set('#2a2519').lerp(COL.set('#ff4a1c'), dry); mat.opacity = 0.35 + 0.4 * engine.spray; });
  });
  return <primitive object={g.grp} />;
}
