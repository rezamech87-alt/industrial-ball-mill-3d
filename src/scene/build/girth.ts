import * as THREE from 'three';
import type { Config } from '../../config/types';
import type { Layout } from '../layout';
import { rad } from '../../engineering/guard';
import { PROFILE_POINTS } from '../../sim/engine';
import { bar, beam, boltAt, boltCircle, boltGeo, box, Builder, circlePts, cylX, cylY, cylZ, blurredGear, gear, hullOfCircles, latheX, pipe, prismX, rollerBearing, shaftMark, tubeX, type V3 } from '../geo';

const TAU = Math.PI * 2;
export const BACKLASH = 0.0008;
/** Spray nozzles sit this far (deg) below the pinion, on the side where the teeth run into the mesh. */
export const SPRAY_ANGLE = 47;
export const NOZZLES = 5;

/** Split girth gear, bolted to the shell flange. */
export function buildGirthGear(b: Builder, L: Layout, c: Config) {
  const mill = b.groups.mill, x = L.gearX, z = c.girthTeeth, m = L.m, W = L.face;
  const root = L.girthR - 1.25 * m, rimIn = root - 0.17, rf = L.shellOut;
  const parts = c.girthDesign === 'one' ? 1 : c.girthDesign === 'two' ? 2 : 4;
  // shell flange
  b.on('shell', mill).add('painted', tubeX(rf - 0.005, rf + 0.3, 0.09, x - 0.1, 0, 0, 96));
  const cuts = Array.from({ length: parts + 1 }, (_, i) => Math.round((z * i) / parts));
  const spec = { teeth: z, module: m, backlash: BACKLASH, flankPoints: 4 };
  for (let i = 0; i < parts; i++) {
    // gear plane angle to model: plane x = -z, plane y = y
    const mid = ((cuts[i] + cuts[i + 1]) / 2 - 0.5) * (TAU / z), move: V3 = parts === 1 ? [0, 0, 0] : [0, Math.sin(mid) * 1.1, -Math.cos(mid) * 1.1];
    b.on('girthGear', mill, move);
    const o = parts === 1 ? {} : { from: cuts[i], to: cuts[i + 1] };
    b.turning('girth', () => b.add('gear', gear(spec, W, rimIn, o)), () => { if (i === 0) { b.on('girthGear', mill); blurredGear(b, L.girthR, m, W, rimIn); b.on('girthGear', mill, move); } });
    const a0 = (cuts[i] - 0.5) * (TAU / z), a1 = (cuts[i + 1] - 0.5) * (TAU / z), gap = parts === 1 ? 0 : 0.0006;
    const sector = (ri: number, ro: number, w: number, px: number) => {
      if (parts === 1) return tubeX(ri, ro, w, px, 0, 0, 128);
      const n = Math.round(96 / parts), pts: [number, number][] = [];
      for (let k = 0; k <= n; k++) { const a = a0 + gap + ((a1 - a0 - 2 * gap) * k) / n; pts.push([-ro * Math.cos(a), ro * Math.sin(a)]); }
      for (let k = n; k >= 0; k--) { const a = a0 + gap + ((a1 - a0 - 2 * gap) * k) / n; pts.push([-ri * Math.cos(a), ri * Math.sin(a)]); }
      return prismX(pts, w, px);
    };
    const cast = c.girthMake === 'cast';
    // body: web and inner flange; cast gears have thick ribs, fabricated ones have two thin webs
    b.add('gearBody', sector(rf + 0.03, rf + 0.3, 0.1, 0));
    if (cast) b.add('gearBody', sector(rf + 0.28, rimIn + 0.01, 0.11, 0)); else b.add('gearBody', sector(rf + 0.28, rimIn + 0.01, 0.045, -0.14), sector(rf + 0.28, rimIn + 0.01, 0.045, 0.14), sector(rf + 0.2, rf + 0.3, 0.32, 0));
    const ribs = Math.round((cast ? 24 : 32) / parts), depth = cast ? W * 0.36 : W * 0.3;
    for (let k = 0; k < ribs; k++) {
      const a = a0 + ((a1 - a0) * (k + 0.5)) / ribs, r0 = rf + 0.27, r1 = rimIn + 0.01;
      for (const s of [-1, 1]) b.add('gearBody', prismZ2(r0, r1, cast ? 0.05 : 0.16, depth, s, cast ? 0.05 : 0.022).rotateX(planeToModel(a)));
    }
    // joint blocks with fitted bolts
    if (parts > 1) for (const [a, s] of [[a0, 1], [a1, -1]] as const) {
      const t = 0.075, q = a + (s * (t / 2 + 0.0008)) / rimIn;
      const block = box(W * 0.94, rimIn - rf - 0.32, t, 0, (rimIn + rf + 0.3) / 2, 0);
      b.add('gearBody', block.rotateX(planeToModel(q)));
      const rows: THREE.Matrix4[] = [], rot = new THREE.Matrix4().makeRotationX(planeToModel(q));
      for (const dx of [-0.36, -0.12, 0.12, 0.36]) for (const f of [0.2, 0.5, 0.8]) rows.push(rot.clone().multiply(boltAt([dx * W, rf + 0.3 + (rimIn - rf - 0.32) * f, s > 0 ? t / 2 : -t / 2], [0, 0, s])));
      b.inst('bolt', boltGeo(0.027), rows);
    }
  }
  // shift: gear geometry was built around x = 0
  b.shiftPart('girthGear', x);
  b.on('girthGear', mill).inst('bolt', boltGeo(0.03), boltCircle(40, rf + 0.2, x + 0.05, 1));
}
/** gear plane angle (x = -z, y = y) to a rotation about x of something that sits at 12 o'clock */
export const planeToModel = (a: number) => a - Math.PI / 2;
/** rib: triangle-like plate between web and rim */
const prismZ2 = (r0: number, r1: number, x0: number, depth: number, s: number, t: number) => {
  const p: [number, number][] = s > 0 ? [[x0, r0], [x0 + depth * 0.25, r0], [x0 + depth, r1], [x0, r1]] : [[-x0, r0], [-x0, r1], [-x0 - depth, r1], [-x0 - depth * 0.25, r0]];
  return new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([a, q]) => new THREE.Vector2(a, q))), { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2);
};
/** Pinion with shaft and bearings on one side of the mill. */
export function buildPinion(b: Builder, L: Layout, c: Config, side: 1 | -1) {
  const id = side > 0 ? '1' : '2', g = b.groups[`pinion${id}`], cage = b.groups[`cage${id}`];
  const W = L.face * 1.05, m = L.m, spec = { teeth: c.pinionTeeth, module: m, backlash: BACKLASH, flankPoints: 9 };
  const out: V3 = [0, -0.35, side * 1.7];
  b.on('pinion', g, out);
  // six slices along the face: each one shows its own temperature. Own group, so that a broken gear can replace it.
  const teeth = new THREE.Group(); teeth.name = `teeth${id}`; g.add(teeth); b.groups[`teeth${id}`] = teeth; b.on('pinion', teeth, out);
  for (let i = 0; i < PROFILE_POINTS; i++) {
    const w = W / PROFILE_POINTS, x = -W / 2 + (i + 0.5) * w;
    b.turning('pinion', () => b.band('gear', i, gear(spec, w, L.pinionR * 0.45).translate(x, 0, 0)), () => { b.on('pinion', g, out); blurredGear(b, L.pinionR, m, w, L.pinionR * 0.45, x, i); b.on('pinion', teeth, out); });
  }
  b.on('pinion', g, out);
  for (const s of [-1, 1]) b.add('hiVis', shaftMark(L.pinionR * 0.62, L.pinionR - 1.3 * m, 0.012, s * (W / 2 + 0.004), 0.022));
  const r = L.pinionR, xb = L.face / 2 + 0.52;
  b.add('steel', latheX([[-xb - 0.22, r * 0.44], [-xb + 0.18, r * 0.44], [-xb + 0.18, r * 0.52], [-W / 2, r * 0.6], [W / 2, r * 0.6], [xb - 0.18, r * 0.52], [xb - 0.18, r * 0.44], [xb + 0.62, r * 0.44], [xb + 0.62, 0.001], [-xb - 0.22, 0.001]], 48));
  // keyway mark shows the rotation
  b.add('slot', box(0.24, 0.012, 0.05, xb + 0.42, r * 0.44, 0));

  const px = L.gearX, py = L.py, pz = side * L.pz, base = L.py - 0.5;
  for (const s of [-1, 1]) {
    const x = px + s * xb, B = rollerBearing(r * 0.44, r * 0.95, 0.24);
    b.on('pinionBearings', g, out).add('steel', B.inner.translate(s * xb, 0, 0));
    b.on('pinionBearings', cage, out).turning('pinionCage', () => b.add('bronze', ...B.rollers.map((q) => q.translate(s * xb, 0, 0))), () => b.ring('bronze', 0.6, tubeX(r * 0.56, r * 0.83, 0.2, s * xb)));
    b.on('pinionBearings', b.root, out);
    b.add('steel', B.outer.translate(x, py, pz));
    // split plummer block
    const h: [number, number][] = [[pz - 0.52, base], [pz + 0.52, base], [pz + 0.52, base + 0.12], [pz + 0.4, py - 0.05], [pz + 0.38, py]];
    const top = Array.from({ length: 17 }, (_, i) => [pz + 0.38 * Math.cos((i / 16) * Math.PI), py + 0.36 * Math.sin((i / 16) * Math.PI)] as [number, number]);
    b.add('housing', prismX([...h, ...top.slice(1), [pz - 0.4, py - 0.05], [pz - 0.52, base + 0.12]], 0.34, x, [circlePts(r * 0.95, pz, py).reverse()]));
    b.add('housing', tubeX(r * 0.5, 0.33, 0.04, x - 0.19, py, pz, 40), tubeX(r * 0.5, 0.33, 0.04, x + 0.19, py, pz, 40), box(0.36, 0.05, 0.98, x, py, pz));
    b.inst('bolt', boltGeo(0.022), [...boltCircle(8, 0.29, x + 0.21, 1, py, pz), ...boltCircle(8, 0.29, x - 0.21, -1, py, pz), ...[-1, 1].flatMap((q) => [-0.1, 0.1].map((dx) => boltAt([x + dx, base + 0.12, pz + q * 0.46], [0, 1, 0])))]);
    // sensors
    b.add('dark', cylY(0.02, 0.1, x, py + 0.4, pz)); b.add('hiVis', cylY(0.025, 0.03, x, py + 0.46, pz));
  }
}

/** Damaged pinion teeth: visible only with the matching fault. */
export function buildPinionDamage(b: Builder, L: Layout, c: Config) {
  const g = b.groups.pinion1, W = L.face * 1.05, m = L.m;
  const broken = new THREE.Group(); broken.name = 'broken'; broken.visible = false; g.add(broken); b.groups.broken = broken;
  b.on('pinion', broken).turning('pinion', () => b.add('gear', gear({ teeth: c.pinionTeeth, module: m, backlash: BACKLASH, flankPoints: 9 }, W, L.pinionR * 0.45, { broken: 0 })), () => undefined);
  const pits = new THREE.Group(); pits.name = 'pits'; pits.visible = false; g.add(pits); b.groups.pits = pits;
  const list: THREE.Matrix4[] = []; let s = 5; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const pitch = TAU / c.pinionTeeth, half = pitch / 4;
  for (let t = 0; t < c.pinionTeeth; t++) for (let k = 0; k < 26; k++) {
    const q = L.pinionR + (r() - 0.62) * m * 0.7, a = t * pitch + half * (1 - ((q - L.pinionR) / m) * 0.45);
    for (const sd of [a, 2 * t * pitch - a]) list.push(new THREE.Matrix4().makeRotationX(planeToModel(sd)).multiply(new THREE.Matrix4().makeTranslation((r() - 0.5) * W * 0.92, q, 0)).scale(new THREE.Vector3(1, 1, 1).multiplyScalar(0.5 + r())));
  }
  b.on('pinion', pits).turning('pinion', () => b.inst('slot', new THREE.SphereGeometry(0.0052, 6, 5), list), () => undefined);
}

/** Guard, spray system, collection tray. */
export function buildGuardAndSpray(b: Builder, L: Layout, dual: boolean) {
  const x = L.gearX, y = L.axisY, W = L.face + 0.34, tip = L.girthR + L.m;
  const cs = (g: number): [number, number, number][] => [[0, y, tip + 0.2 - g], [L.pz, L.py, L.pinionR + 0.24 - g], ...(dual ? [[-L.pz, L.py, L.pinionR + 0.24 - g] as [number, number, number]] : [])];
  b.on('gearGuard', b.root, [0, 4.6, 0]);
  const outer = hullOfCircles(cs(0)), inner = hullOfCircles(cs(0.02));
  const holes = (r: number) => [circlePts(L.shellOut + 0.34, 0, y, 72).reverse(), circlePts(r, L.pz, L.py, 40).reverse(), ...(dual ? [circlePts(r, -L.pz, L.py, 40).reverse()] : [])];
  b.add('guard', prismX(outer, W, x, [[...inner].reverse()]), prismX(outer, 0.016, x - W / 2, holes(0.17)), prismX(outer, 0.016, x + W / 2, holes(0.17)));
  for (const s of [-1, 1]) b.add('rubber', tubeX(L.shellOut + 0.32, L.shellOut + 0.38, 0.03, x + s * (W / 2 + 0.02), y, 0, 72));
  // stiffening ribs and inspection doors
  for (const dx of [-0.32, 0, 0.32]) b.add('guard', prismX(hullOfCircles(cs(-0.05)), 0.02, x + dx * W, [[...hullOfCircles(cs(0.005))].reverse()]));
  b.add('frame', box(W * 0.5, 0.5, 0.03, x, L.py + 0.05, L.pz + L.pinionR + 0.26), cylX(0.015, 0.2, x, L.py + 0.1, L.pz + L.pinionR + 0.3));
  b.on('gearGuard');
  for (const s of [-1, 1]) for (const dx of [-W / 2, W / 2]) b.add('frame', beam([x + dx, 0, s * tip * 0.72], [x + dx, y - tip * 0.72, s * tip * 0.72], 0.12));

  b.on('spray', b.root, [0, -1.2, 1.4]);
  const a = rad(SPRAY_ANGLE), rs = tip + 0.17, sy = y - rs * Math.sin(a), sz = rs * Math.cos(a);
  const n = NOZZLES, xs = Array.from({ length: n }, (_, i) => x + L.face * ((i + 0.5) / n - 0.5));
  b.add('steel', bar([x - W / 2 + 0.03, sy - 0.05, sz + 0.06], [x + W / 2 - 0.03, sy - 0.05, sz + 0.06], 0.032, 14));
  for (const q of xs) b.add('bronze', cylY(0.022, 0.1, 0, 0, 0, 14, 0.036).rotateX(-(Math.PI / 2 - a)).translate(q, sy, sz));
  b.on('spray', b.root, [0, 0, 1.8]);
  const fx = x - 2.4, fz = L.pz + 1.1;
  b.add('pipe', pipe([[x - W / 2, sy - 0.05, sz + 0.06], [x - W / 2 - 0.4, sy - 0.2, sz + 0.2], [fx, 1.35, fz], [fx, 1.2, fz]], 0.022), pipe([[x - W / 2, sy - 0.02, sz + 0.12], [x - W / 2 - 0.5, sy, sz + 0.4], [fx - 0.9, 1.5, fz], [fx - 0.9, 1.35, fz]], 0.016));
  // lubricant drum with pump, air receiver, control box
  b.add('housing', cylY(0.29, 0.88, fx, 0.5, fz)); b.add('steel', tubeX(0.27, 0.3, 0.03).rotateZ(Math.PI / 2).translate(fx, 0.35, fz), tubeX(0.27, 0.3, 0.03).rotateZ(Math.PI / 2).translate(fx, 0.68, fz));
  b.add('aux', cylY(0.09, 0.36, fx, 1.14, fz), cylY(0.05, 0.12, fx, 1.36, fz)); b.add('pipe', cylY(0.2, 0.9, fx - 0.9, 0.75, fz, 24)); b.add('frame', box(1.9, 0.08, 0.85, fx - 0.45, 0.04, fz));
  b.add('cabinet', box(0.45, 0.6, 0.2, fx - 0.45, 1.05, fz - 0.3)); b.add('frame', box(0.06, 0.75, 0.06, fx - 0.45, 0.4, fz - 0.3));
  // used lubricant tray
  b.on('spray', b.root, [0, -0.3, 0]);
  const ty = y - tip - 0.32;
  b.add('sheet', prismX([[-1.0, ty + 0.1], [-0.55, ty - 0.18], [0.55, ty - 0.18], [1.0, ty + 0.1], [0.97, ty + 0.1], [0.53, ty - 0.15], [-0.53, ty - 0.15], [-0.97, ty + 0.1]].reverse() as [number, number][], W, x));
  b.add('lubricant', box(W * 0.9, 0.02, 0.95, x, ty - 0.13, 0)); b.add('dark', cylY(0.24, 0.5, x - 1.0, 0.25, 0.5)); b.add('pipe', pipe([[x - W / 2, ty - 0.15, 0.3], [x - 1.0, ty - 0.2, 0.5], [x - 1.0, 0.5, 0.5]], 0.03));
  // infrared temperature sensors facing the pinion
  for (let i = 0; i < 6; i++) b.add('dark', cylZ(0.016, 0.07, x + (L.face * 1.05) * ((i + 0.5) / 6 - 0.5), L.py + 0.02, L.pz + L.pinionR + 0.17, 10));
}
