import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { engine, useLang, useStore } from '../store/store';
import { COVERS, PLANT, SECTIONED, type PartId } from '../content/parts';
import { sensorById } from '../content/sensors';
import { componentOf } from '../content/components';
import { FAULTS } from '../content/faults';
import { buildMachine, poseMachine, type Machine } from './buildMachine';
import { temperatureColor, type PartMaterial } from './materials';
import { viewSetup } from './views';
import { shaftFeatures, shaftSpeeds, slowScale } from '../sim/display';
import type { Config } from '../config/types';
import { Charge, ChargeGeometry } from './Charge';
import { AirFlow, MaterialFlow, SprayEffects, TorqueFlow } from './Flows';
import { recorder } from './recorder';

const LONG = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), GEAR = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), CROSS = new THREE.Plane(new THREE.Vector3(1, 0, 0), -2);
export const sceneRef: { machine: Machine | null; gl: THREE.WebGLRenderer | null } = { machine: null, gl: null };

/** Live temperature of a component for the temperature view, °C */
export function partTemperature(p: PartId | null, band?: number): number {
  const T = engine.temps;
  switch (p) {
    case 'pinion': return band !== undefined ? T.pinion[band] : T.pinion.reduce((a, b) => a + b, 0) / T.pinion.length;
    case 'girthGear': return 28 + (T.pinion.reduce((a, b) => a + b, 0) / T.pinion.length - 28) * 0.75;
    case 'pinionBearings': return T.pinionBearing; case 'gearbox': case 'gears': case 'planetary': return p === 'gears' ? T.gearbox + 6 : T.gearbox;
    case 'mainBearings': case 'slideShoes': return T.bearingA; case 'stator': case 'ringMotor': return T.winding; case 'rotor': return T.winding * 0.95; case 'motor': return 28 + (T.winding - 28) * 0.35; case 'slipRings': return 28 + (T.winding - 28) * 0.8;
    case 'shell': case 'heads': return 28 + (T.cement - 28) * 0.72; case 'liner1': return T.cement * 0.9; case 'liner2': case 'balls': case 'dischargeDiaphragm': return T.cement; case 'diaphragm': return T.cement * 0.95;
    case 'dischargeHousing': case 'elevator': return 28 + (T.cement - 28) * 0.8; case 'separator': case 'returnLine': return 28 + (T.cement - 28) * 0.65; case 'filter': case 'fan': return 28 + (T.airOut - 28) * 0.8;
    case 'lube': return 28 + (T.bearingA - 28) * 0.7; case 'auxDrive': return engine.auxClutch ? 45 : 28; default: return 28;
  }
}
/** Health 0..100 of the wear parts for the maintenance view */
function partHealth(p: PartId | null): number | null {
  const h = engine.health();
  switch (p) { case 'liner1': case 'liner2': return h.liners; case 'balls': return h.balls; case 'diaphragm': case 'dischargeDiaphragm': return h.diaphragm; case 'girthGear': case 'pinion': return h.girthGear; case 'pinionBearings': return h.pinionBearing; case 'gears': return h.gearbox; case 'mainBearings': case 'slideShoes': return h.mainBearings; case 'spray': return 100 - 60 * engine.fx.nozzleBlocked; case 'slipRings': case 'hsCoupling': case 'lsCoupling': return 95; default: return null; }
}
const healthColor = (h: number, out: THREE.Color) => (h > 50 ? out.set('#d8a72c').lerp(new THREE.Color('#4fae78'), (h - 50) / 50) : out.set('#d0452f').lerp(new THREE.Color('#d8a72c'), h / 50));

function MachineView({ machine }: { machine: Machine }) {
  const s = useStore(), { materials, root } = machine;
  const explode = useRef(0);
  // transparency, cut planes, selection
  useEffect(() => {
    GEAR.constant = machine.layout.gearX + 0.02;
    const share = (p: PartId | null, kind?: string) => (p && s.partTransparency[p] !== undefined ? s.partTransparency[p]! : p && s.section === 'mill' && PLANT.has(p) ? 80 : p && s.transparent && COVERS.has(p) && !(p === 'slideShoes' && kind !== 'sheet') /* the shoes stay solid, only their cover is glass */ ? s.coverTransparency : 0) / 100;
    const cutLong = (p: PartId | null) => p !== null && SECTIONED.has(p) && (s.section === 'long' || (s.section === 'mill' && !PLANT.has(p)));
    for (const m of materials.all.values()) {
      const p = m.userData.part, t = share(p, m.userData.kind), planes = s.section === 'cross' ? [CROSS] : cutLong(p) ? [LONG] : s.section === 'gear' && p === 'gearGuard' ? [GEAR] : [];
      m.clippingPlanes = planes; const soft = m.userData.soft; m.side = planes.length && t === 0 && soft === 1 ? THREE.DoubleSide : THREE.FrontSide; m.transparent = t > 0 || soft < 1; m.opacity = (1 - t) * soft; m.depthWrite = t < 0.05 && soft === 1; m.visible = t < 0.995; m.needsUpdate = true;
      m.userData.selected = p !== null && p === s.selected;
    }
    root.traverse((o) => {
      const ls = o as THREE.LineSegments; if (ls.isLineSegments) { const p = o.userData.edgeOf as PartId, t = share(p); ls.visible = t > 0.1; const m = ls.material as THREE.LineBasicMaterial; m.opacity = 0.25 + 0.4 * t; m.clippingPlanes = s.section === 'cross' ? [CROSS] : cutLong(p) ? [LONG] : s.section === 'gear' && p === 'gearGuard' ? [GEAR] : []; }
      // transparent covers are drawn last, from the inside to the outside
      const mesh = o as THREE.Mesh; if (mesh.isMesh) { const t = share(o.userData.part, (mesh.material as PartMaterial).userData.kind); const soft = (mesh.material as PartMaterial).userData.soft < 1; mesh.renderOrder = t > 0 ? (o.userData.part === 'gearGuard' ? 4 : 3) : soft ? 1 : 0; mesh.castShadow = t < 0.3 && !soft; }
    });
    paint();
  }, [materials, root, s.partTransparency, s.transparent, s.coverTransparency, s.section, s.selected, s.temperature, s.anatomy]);

  const paint = () => {
    const st = useStore.getState();
    for (const m of materials.all.values()) {
      const { part, kind, color, emissive, band } = (m as PartMaterial).userData;
      m.color.copy(color); m.emissive.copy(emissive); m.emissiveIntensity = 1;
      if (st.temperature && part && part !== 'foundation' && part !== 'platforms') { temperatureColor(partTemperature(part, band), m.color); m.emissive.copy(m.color).multiplyScalar(0.08); }
      else if (st.anatomy) { const h = partHealth(part); if (h !== null) { healthColor(h, m.color); m.emissive.copy(m.color).multiplyScalar(0.18); } else m.color.lerp(new THREE.Color('#6b757b'), 0.6); }
      else if (part === 'pinion' && band !== undefined) { const hot = Math.max(0, (engine.temps.pinion[band] - 80) / 35); if (hot > 0) m.emissive.set('#ff3a10').multiplyScalar(Math.min(0.8, hot)); }
      else if (part === 'girthGear' && kind === 'gear') m.color.lerp(new THREE.Color('#5e5a4c'), 0.35 * engine.spray); // lubricant film on the flanks
      if ((part === 'mainBearings' || part === 'slideShoes') && kind === 'bronze' && !st.temperature) { const hot = Math.max(0, (engine.temps.bearingA - 62) / 30); if (hot > 0) m.emissive.set('#ff3a10').multiplyScalar(Math.min(0.7, hot)); }
      if (m.userData.selected) { m.emissive.set('#f28c28'); m.emissiveIntensity = 0.32; }
    }
  };
  const count = useRef(0);
  useFrame(() => {
    poseMachine(machine, engine, frameTime.value);
    if (++count.current % 15 === 0) paint();
    const target = useStore.getState().explode;
    if (Math.abs(target - explode.current) > 0.001) {
      explode.current += (target - explode.current) * 0.12; if (Math.abs(target - explode.current) <= 0.001) explode.current = target;
      root.traverse((o) => { const v = o.userData.move as THREE.Vector3 | null; if (v) o.position.copy(v).multiplyScalar(explode.current); });
    }
  });
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return; e.stopPropagation();
    const st = useStore.getState();
    for (const h of e.intersections) {
      const part = h.object.userData.part as PartId | undefined; if (!part) continue;
      const mat = (h.object as THREE.Mesh).material as THREE.Material;
      if (!h.object.visible || mat.opacity < 0.5 * ((mat as PartMaterial).userData.soft ?? 1) || !mat.visible || mat.clippingPlanes?.some((p) => p.distanceToPoint(h.point) < 0)) continue;
      return st.select(part);
    }
  };
  return <group onClick={click}><primitive object={root} /><Charge machine={machine} /></group>;
}

function CameraRig({ machine }: { machine: Machine }) {
  const view = useStore((s) => s.view), stamp = useStore((s) => s.viewStamp), tour = useStore((s) => s.tour);
  const { camera } = useThree(); const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const anim = useRef<{ t: number; p0: THREE.Vector3; p1: THREE.Vector3; a0: THREE.Vector3; a1: THREE.Vector3 } | null>(null), light = useRef<THREE.PointLight>(null), first = useRef(true);
  const inside = viewSetup(view, machine.layout, machine.config.drive).inside;
  useEffect(() => {
    if (!controls) return; const v = viewSetup(view, machine.layout, machine.config.drive);
    const p1 = new THREE.Vector3(...v.eye), a1 = new THREE.Vector3(...v.at);
    // narrow screens need more distance
    const aspect = (camera as THREE.PerspectiveCamera).aspect; if (!v.inside && aspect < 1.5) p1.sub(a1).multiplyScalar(Math.min(2.2, 1.5 / aspect)).add(a1);
    if (first.current) { first.current = false; camera.position.copy(p1); controls.target.copy(a1); controls.update(); return; }
    anim.current = { t: 0, p0: camera.position.clone(), p1, a0: controls.target.clone(), a1 };
  }, [view, stamp, machine, controls]);
  useFrame((_, dt) => {
    const a = anim.current;
    if (a && controls) { a.t = Math.min(1, a.t + Math.min(dt, 0.35) / 0.9); const k = a.t * a.t * (3 - 2 * a.t); camera.position.lerpVectors(a.p0, a.p1, k); controls.target.lerpVectors(a.a0, a.a1, k); controls.update(); if (a.t >= 1) anim.current = null; }
    else if (tour && controls) { const o = camera.position.clone().sub(controls.target); o.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.min(dt, 0.1) * 2 * Math.PI) / 30); camera.position.copy(controls.target).add(o); camera.lookAt(controls.target); }
    if (light.current) light.current.position.copy(camera.position);
  });
  return <pointLight ref={light} intensity={inside ? 20 : 0} distance={18} decay={1.5} color="#fff1de" />;
}

/** Time between two pictures, smoothed (s). The slow motion and the motion blur depend on it. */
const frameTime = { value: 1 / 60 };
/** Runs the simulation. The render loop only hands over the elapsed time. */
function Clock() {
  const n = useRef(0), acc = useRef(0), frames = useRef({ n: 0, t: performance.now() });
  const drive = useRef({ config: null as Config | null, speeds: {} as Record<string, number>, features: {} as Record<string, number[]>, k: 1, n: 0 });
  const gl = useThree((s) => s.gl);
  useFrame((_, dt) => {
    const s = useStore.getState();
    frameTime.value += (Math.min(dt, 0.1) - frameTime.value) * Math.min(0.5, dt * 2);
    // the auxiliary drive turns so slowly that its shafts need no slow motion
    const slow = s.slowShafts && !engine.auxClutch, f0 = drive.current;
    if (f0.config !== s.config) { f0.config = s.config; f0.speeds = shaftSpeeds(s.config); f0.features = shaftFeatures(s.config); f0.k = 1; }
    if (++f0.n % 30 === 1 || !slow || f0.k === 1) { const k = slow ? slowScale(s.config, Math.max(engine.omega, engine.nominalOmega), frameTime.value, f0.speeds, f0.features) : 1; if (!slow || f0.k === 1 || k < f0.k || k >= f0.k * 4) f0.k = k; }
    if (!s.paused) engine.advance(dt, s.timeFactor, f0.k);
    acc.current += dt; if (acc.current > 0.125) { acc.current = 0; s.refresh(); }
    // shadows are redrawn every third frame only
    if (++n.current % 3 === 0) gl.shadowMap.needsUpdate = true;
    const f = frames.current; f.n++; const now = performance.now(); if (now - f.t > 1000) { s.set({ fps: Math.round((f.n * 1000) / (now - f.t)) }); f.n = 0; f.t = now; }
  }, -1);
  return null;
}

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => { const p = new THREE.PMREMGenerator(gl), t = p.fromScene(new RoomEnvironment(), 0.03).texture; scene.environment = t; scene.environmentIntensity = 0.5; return () => { scene.environment = null; t.dispose(); p.dispose(); }; }, [gl, scene]);
  return null;
}

/** Name of the selected component and a pulsing marker at the place of the active fault. */
function Markers({ machine }: { machine: Machine }) {
  const lang = useLang(), selected = useStore((s) => s.selected), labels = useStore((s) => s.overlays.labels); useStore((s) => s.tick);
  const sid = useStore((s) => s.sensor), sensor = sid ? sensorById(sid) : undefined;
  const at = (p: PartId): [number, number, number] | null => { const b = machine.bounds.get(p); if (!b) return null; const c = b.getCenter(new THREE.Vector3()); return [c.x, b.max.y + 0.15, c.z]; };
  const fault = engine.faultId, fp = fault ? FAULTS[fault].part : null, fpos = fp ? at(fp) : null, sp = selected ? at(selected) : null;
  const shown = labels ? ([...machine.bounds.keys()].filter((p) => p !== selected && !['foundation', 'platforms', 'gears', 'rotor', 'stator', 'slipRings', 'balls', 'liner1', 'liner2', 'diaphragm', 'dischargeDiaphragm'].includes(p))) : [];
  return <>
    {shown.map((p) => { const q = at(p)!; return <Html key={p} position={q} center zIndexRange={[5, 0]}><button className="whitespace-nowrap rounded bg-ink/75 px-1.5 py-0.5 text-[11px] text-fog hover:bg-torque hover:text-ink" onClick={() => useStore.getState().select(p)}>{componentOf(p, engine.config.drive).name[lang]}</button></Html>; })}
    {sp && <Html position={sp} center zIndexRange={[15, 0]}><span className="pointer-events-none whitespace-nowrap rounded bg-torque px-2 py-1 text-xs font-semibold text-ink">{componentOf(selected!, engine.config.drive).name[lang]}</span></Html>}
    {sensor && <group position={sensor.at(machine.layout)}><mesh renderOrder={40}><sphereGeometry args={[0.13, 18, 14]} /><meshBasicMaterial color="#5fc0f0" depthTest={false} transparent /></mesh><Html position={[0, 0.38, 0]} center zIndexRange={[17, 0]}><span className="pointer-events-none whitespace-nowrap rounded bg-oil px-2 py-1 text-xs font-semibold text-ink">{sensor.name[lang]}</span></Html></group>}
    {fault && fpos && <Html position={[fpos[0], fpos[1] + 0.5, fpos[2]]} center zIndexRange={[16, 0]}><span className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded bg-ink/90 px-2 py-1 text-xs text-fog"><span className="fault-dot" />{FAULTS[fault].name[lang]}</span></Html>}
  </>;
}

export default function Scene() {
  const config = useStore((s) => s.config), quality = useStore((s) => s.quality);
  const machine = useMemo(() => buildMachine(config), [config]);
  useEffect(() => { sceneRef.machine = machine; return () => machine.dispose(); }, [machine]);
  const dpr: [number, number] = quality === 'low' ? [1, 1] : quality === 'medium' ? [1, 1.5] : [1, 2];
  return (
    <Canvas shadows={quality !== 'low'} dpr={dpr} camera={{ fov: 38, near: 0.08, far: 160, position: [20, 14, 25] }} gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; gl.toneMappingExposure = 1.05; sceneRef.gl = gl; (window as unknown as Record<string, unknown>).__scene = sceneRef; recorder.canvas = gl.domElement; (window as unknown as { __gl: THREE.WebGLRenderer }).__gl = gl; }}
      onPointerMissed={(e) => { if (e.type === 'click') useStore.getState().select(null); }}>
      <color attach="background" args={['#262b2f']} /><fog attach="fog" args={['#262b2f', 55, 120]} />
      <Environment />
      <directionalLight position={[22, 30, 20]} intensity={2.1} color="#fff3e2" castShadow={quality !== 'low'} shadow-mapSize={quality === 'high' ? [3072, 3072] : [2048, 2048]} shadow-camera-left={-24} shadow-camera-right={26} shadow-camera-top={24} shadow-camera-bottom={-16} shadow-camera-near={5} shadow-camera-far={85} shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <directionalLight position={[-14, 12, -22]} intensity={0.9} color="#bcd4e4" />
      <Clock />
      <MachineView key={machine.root.uuid} machine={machine} />
      <ChargeGeometry machine={machine} /><MaterialFlow machine={machine} /><AirFlow machine={machine} /><TorqueFlow machine={machine} /><SprayEffects machine={machine} />
      <Markers machine={machine} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} maxDistance={75} minDistance={0.4} />
      <CameraRig machine={machine} />
    </Canvas>
  );
}
