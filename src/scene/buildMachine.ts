import * as THREE from 'three';
import type { Config } from '../config/types';
import { deriveDesign, type Design } from '../config/design';
import { PLANETARY } from '../engineering/drive';
import type { PartId } from '../content/parts';
import { planetaryAngles, trainAngles } from '../sim/kinematics';
import { blurred, CAGE, FAN_RPM, SEPARATOR_RPM, shaftFeatures, shaftSpeeds } from '../sim/display';
import type { Engine } from '../sim/engine';
import { Builder, disposeTree } from './geo';
import { makeLayout, type Layout } from './layout';
import { MaterialLibrary } from './materials';
import { buildEnds, buildMill } from './build/mill';
import { buildSupport } from './build/support';
import { buildGirthGear, buildGuardAndSpray, buildPinion, buildPinionDamage } from './build/girth';
import { auxPositions, buildCentral, buildDriveTrain, buildRingMotor, buildSwitchgear } from './build/drives';
import { bucketGeometry, buildCircuit } from './build/circuit';

export interface Machine {
  root: THREE.Group; groups: Record<string, THREE.Group>; layout: Layout; design: Design; config: Config; materials: MaterialLibrary;
  /** bounding box of each component, in model coordinates */
  bounds: Map<PartId, THREE.Box3>;
  /** sharp and blurred teeth, holes and blades of every shaft */
  shafts: Map<string, Shaft>;
  buckets: THREE.InstancedMesh | null; triangles: number; dispose: () => void;
}

export interface Shaft { speed: number; features: number[]; blurred: boolean; sharp: THREE.Object3D[]; swept: THREE.Object3D[] }

export function buildMachine(c: Config): Machine {
  const design = deriveDesign(c), L = makeLayout(c, design), materials = new MaterialLibrary(), b = new Builder(materials);
  const dual = c.drive === 'dual', geared = c.drive === 'single' || dual;
  b.makeGroup('mill', 0, L.axisY, 0); b.makeGroup('oilFilm');
  for (const [id, s] of [['1', 1], ['2', -1]] as const) {
    b.makeGroup(`pinion${id}`, L.gearX, L.py, s * L.pz); b.makeGroup(`cage${id}`, L.gearX, L.py, s * L.pz);
    b.makeGroup(`inter${id}`, L.gb.x, L.py, s * L.gb.zInter);
    b.makeGroup(`slowCage${id}`, L.gb.x, L.py, s * L.pz); b.makeGroup(`midCage${id}`, L.gb.x, L.py, s * L.gb.zInter); b.makeGroup(`fastCage${id}`, L.gb.x, L.py, s * L.gb.zMotor);
    b.makeGroup(`motor${id}`, L.gb.x, c.drive === 'central' ? L.axisY : L.py, c.drive === 'central' ? 0 : s * L.gb.zMotor);
  }
  const ax = auxPositions(L);
  b.makeGroup('auxClutch', ax.clutch - 0.12, L.py, L.gb.zMotor); b.makeGroup('auxMotor', ax.motor, L.py, L.gb.zMotor);
  b.makeGroup('separatorRotor', L.separator.x, L.separator.y + 1.0, L.separator.z); b.makeGroup('fanRotor', L.filter.x - 3.0, 1.35, L.filter.z);
  if (c.drive === 'central') {
    const C = L.central, m2 = 0.0165, m1 = 0.0112;
    b.makeGroup('planetHousing', 0, L.axisY, 0); b.makeGroup('carrier1', C.gearX + 0.62, L.axisY, 0); b.makeGroup('sun1', C.gearX + 0.62, L.axisY, 0);
    for (const [n, st, m, parent, x] of [['p2', PLANETARY.stage2, m2, b.groups.mill, C.gearX - 0.5], ['p1', PLANETARY.stage1, m1, b.groups.carrier1, 0]] as const) for (let i = 0; i < 3; i++) {
      const r = (m * (st.sun + st.planet)) / 2, a = (i * 2 * Math.PI) / 3, g = b.makeGroup(`${n}${i}`, x, r * Math.cos(a), r * Math.sin(a)); parent.add(g);
    }
  }

  buildMill(b, L, c); buildEnds(b, L); buildSupport(b, L, c, dual); buildCircuit(b, L); buildSwitchgear(b, L, c);
  if (geared) {
    buildGirthGear(b, L, c); buildPinion(b, L, c, 1); buildDriveTrain(b, L, c, 1); buildPinionDamage(b, L, c);
    if (dual) { buildPinion(b, L, c, -1); buildDriveTrain(b, L, c, -1); }
    buildGuardAndSpray(b, L, dual);
  } else if (c.drive === 'central') buildCentral(b, L, c);
  else buildRingMotor(b, L);
  const root = b.finish();

  let buckets: THREE.InstancedMesh | null = null;
  if (!L.wet) {
    buckets = new THREE.InstancedMesh(bucketGeometry(), materials.get('elevator', 'steel'), 56);
    buckets.userData = { part: 'elevator', move: null }; buckets.frustumCulled = false; root.add(buckets);
  }
  root.updateMatrixWorld(true);
  const bounds = new Map<PartId, THREE.Box3>(); let triangles = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const n = (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; triangles += n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
    const p = m.userData.part as PartId | null; if (!p) return;
    const box = new THREE.Box3(); if ((m as THREE.InstancedMesh).isInstancedMesh) { (m as THREE.InstancedMesh).computeBoundingBox(); box.copy((m as THREE.InstancedMesh).boundingBox!).applyMatrix4(m.matrixWorld); } else box.setFromObject(m);
    bounds.set(p, (bounds.get(p) ?? new THREE.Box3()).union(box));
  });
  const speeds = shaftSpeeds(c), features = shaftFeatures(c), shafts = new Map<string, Shaft>();
  root.traverse((o) => {
    const name = o.userData.shaft as string | undefined; if (!name) return;
    if (!shafts.has(name)) shafts.set(name, { speed: speeds[name] ?? 0, features: features[name] ?? [1], blurred: false, sharp: [], swept: [] });
    shafts.get(name)![o.userData.swept ? 'swept' : 'sharp'].push(o);
  });
  return { root, shafts, groups: b.groups, layout: L, design, config: c, materials, bounds, buckets, triangles, dispose: () => { disposeTree(root); materials.dispose(); } };
}

const M = new THREE.Matrix4();
/** Puts every moving part in the position that belongs to the present state of the simulation. frame = time between two pictures, s */
export function poseMachine(m: Machine, e: Engine, frame = 1 / 60) {
  const { groups: g, layout: L, config: c } = m, angle = e.shown.angle;
  for (const [name, s] of m.shafts) {
    const speed = name === 'separator' || name === 'fan' ? s.speed * e.nominalOmega * e.shown.plantSpeed
      : name === 'auxMotor' ? (e.auxClutch ? (m.shafts.get('motor')?.speed ?? 0) * (m.design.aux?.ratio ?? 1) * e.omega : 0) : s.speed * e.omega;
    s.blurred = blurred(s.blurred, speed * e.shown.rate * frame, s.features);
    for (const o of s.sharp) o.visible = !s.blurred; for (const o of s.swept) o.visible = s.blurred;
  }
  const film = e.film, lift = 0.016 * film; // oil film drawn about 100 times too thick
  g.mill.rotation.x = -angle; g.mill.position.y = L.axisY - 0.012 + lift;
  // girth gear runout: the axis of the gear moves with the rotation (exaggerated)
  if (c.drive === 'single' || c.drive === 'dual') {
    for (const [id, s] of [['1', 1], ['2', -1]] as const) {
      if (id === '2' && c.drive !== 'dual') continue;
      const a = trainAngles(angle, c, s);
      g[`pinion${id}`].rotation.x = a.pinion; g[`cage${id}`].rotation.x = g[`slowCage${id}`].rotation.x = a.pinion * CAGE; g[`midCage${id}`].rotation.x = a.inter * CAGE; g[`fastCage${id}`].rotation.x = a.motor * CAGE; g[`inter${id}`].rotation.x = a.inter; g[`motor${id}`].rotation.x = a.motor;
      g[`pinion${id}`].rotation.z = 0.006 * e.fx.misalign;
      if (id === '1') { // auxiliary clutch moves in when engaged
        const x = auxPositions(L).clutch - (e.auxClutch ? 0.055 : 0.16); g.auxClutch.position.x += (x - g.auxClutch.position.x) * 0.15;
        g.auxClutch.rotation.x = e.auxClutch ? a.motor : 0; g.auxMotor.rotation.x = e.auxClutch ? a.motor * (m.design.aux?.ratio ?? 1) : 0;
      }
    }
  } else if (c.drive === 'central') {
    const p = planetaryAngles(angle);
    g.carrier1.rotation.x = p.carrier1; g.sun1.rotation.x = p.sun1; g.motor1.rotation.x = p.motor;
    for (let i = 0; i < 3; i++) { g[`p2${i}`].rotation.x = p.planet2 - p.carrier2; g[`p1${i}`].rotation.x = p.planet1 - p.carrier1; }
  }
  g.oilFilm.visible = film > 0.15;
  g.separatorRotor.rotation.y = (e.shown.plant * SEPARATOR_RPM * 2 * Math.PI) / 60; g.fanRotor.rotation.x = (e.shown.plant * FAN_RPM * 2 * Math.PI) / 60;
  if (g.broken) { g.broken.visible = e.faultId === 'brokenTooth'; g.teeth1.visible = !g.broken.visible; g.pits.visible = e.faultId === 'pitting'; }
  if (m.buckets) {
    const E = L.elevator, n = m.buckets.count, h = E.h - 0.5, r = 0.4, loop = 2 * h + 2 * Math.PI * r, s0 = e.shown.belt * 1.5; // belt speed 1.5 m/s
    for (let i = 0; i < n; i++) {
      const s = (((s0 + (i * loop) / n) % loop) + loop) % loop;
      let y: number, z: number, a: number;
      if (s < h) { y = 0.85 + s; z = r; a = 0; }
      else if (s < h + Math.PI * r) { a = (s - h) / r; y = 0.85 + h + r * Math.sin(a); z = r * Math.cos(a); }
      else if (s < 2 * h + Math.PI * r) { y = 0.85 + h - (s - h - Math.PI * r); z = -r; a = Math.PI; }
      else { a = Math.PI + (s - 2 * h - Math.PI * r) / r; y = 0.85 + r * Math.sin(a); z = r * Math.cos(a); }
      const out = 0.17; M.makeRotationX(-a).setPosition(E.x, y + Math.sin(a) * out, E.z + z + Math.cos(a) * out); m.buckets.setMatrixAt(i, M);
    }
    m.buckets.instanceMatrix.needsUpdate = true;
  }
}
