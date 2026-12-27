import * as THREE from 'three';
import type { Config } from '../../config/types';
import type { Layout } from '../layout';
import { PLANETARY } from '../../engineering/drive';
import { BEARINGS, CLAWS, HS_BUFFERS, LS_BOLTS, MOTOR_FAN, POLES, ROTOR_BARS } from '../../sim/display';
import { arcX, around, bar, blurredGear, boltAt, boltCircle, boltGeo, box, Builder, circlePts, cylX, cylY, cylZ, gear, latheX, prismX, rollerBearing, shaftMark, tubeX, type Geo, type V3 } from '../geo';

const TAU = Math.PI * 2;
const HELIX = (10 * Math.PI) / 180;

/** Gearbox, couplings, motor and auxiliary drive on one side of the mill. */
export function buildDriveTrain(b: Builder, L: Layout, c: Config, side: 1 | -1) {
  const id = side > 0 ? '1' : '2';
  const lo = b.groups[`pinion${id}`], mid = b.groups[`inter${id}`], hi = b.groups[`motor${id}`];
  const { gb, k } = L, y = L.py, Z = (v: number) => side * v;
  const dx = gb.x - L.gearX; // low-speed group is centred on the girth gear
  const zl = Z(L.pz), zi = Z(gb.zInter), zm = Z(gb.zMotor);

  // ---- low-speed coupling: gear coupling with flanged sleeves
  const xc = L.face / 2 + 1.28;
  b.on('lsCoupling', lo, [-0.0, 0, side * 0.9]);
  for (const s of [-1, 1]) {
    b.add('steel', latheX([[xc + s * 0.05 - 0.05, 0.36 * k], [xc + s * 0.05 + 0.05, 0.36 * k], [xc + s * 0.05 + 0.05, 0.14 * k], [xc + s * 0.05 - 0.05, 0.14 * k]], 48));
    b.add('housing', tubeX(0.2 * k, 0.29 * k, 0.2, xc + s * 0.19, 0, 0, 48), tubeX(0.13, 0.21 * k, 0.12, xc + s * 0.31, 0, 0, 40));
  }
  b.turning('pinion', () => b.inst('bolt', boltGeo(0.02), boltCircle(LS_BOLTS, 0.32 * k, xc + 0.1, 1)), () => b.ring('bolt', 0.4, tubeX(0.32 * k - 0.02, 0.32 * k + 0.02, 0.026, xc + 0.113)));
  b.add('hiVis', shaftMark(0.22 * k, 0.29 * k, 0.012, xc + 0.104, 0.03), box(0.2, 0.012, 0.03, xc, 0.361 * k, 0));

  // ---- gears: the two stages sit side by side. Both gears of a pair have opposite helix hand.
  const b2 = 0.42 * k, b1 = 0.24 * k, o2 = -0.2 * k, o1 = 0.32 * k;
  const g = (z: number, m: number, w: number, hand: 1 | -1, bore: number) => gear({ teeth: z, module: m, backlash: m * 0.03, flankPoints: 5 }, w, bore, { twist: (hand * w * Math.tan(HELIX)) / ((m * z) / 2) });
  const x4 = dx + o2;
  b.on('gears', lo, [0, 0.9, side * 0.0]);
  const r4 = (gb.m2 * c.z4) / 2, r3 = (gb.m2 * c.z3) / 2, r2 = (gb.m1 * c.z2) / 2, r1 = (gb.m1 * c.z1) / 2;
  b.turning('pinion', () => b.add('gear', g(c.z4, gb.m2, b2, 1, r4 * 0.86).translate(x4, 0, 0)), () => blurredGear(b, r4, gb.m2, b2, r4 * 0.86, x4));
  for (const s of [-1, 1]) b.add('hiVis', shaftMark(r4 * 0.3, r4 * 0.86, 0.012, x4 + s * (b2 * 0.15 + 0.005), 0.03));
  b.add('gearBody', tubeX(0.16 * k, r4 * 0.87, b2 * 0.3, x4, 0, 0, 64), tubeX(0.13 * k, 0.24 * k, b2 * 1.1, x4, 0, 0, 40));
  b.add('steel', cylX(0.14 * k, gb.w + 0.75, dx - 0.3, 0, 0, 40));
  b.on('gears', mid, [0, 0.9, 0]);
  b.turning('inter', () => b.add('gear', g(c.z3, gb.m2, b2 * 1.04, -1, 0.06).translate(o2, 0, 0), g(c.z2, gb.m1, b1, 1, r2 * 0.8).translate(o1, 0, 0)), () => { blurredGear(b, r3, gb.m2, b2 * 1.04, 0.06, o2); blurredGear(b, r2, gb.m1, b1, r2 * 0.8, o1); });
  for (const s of [-1, 1]) b.add('hiVis', shaftMark(r2 * 0.35, r2 * 0.8, 0.012, o1 + s * (b1 * 0.175 + 0.005), 0.024));
  b.add('hiVis', shaftMark(r3 * 0.64, r3 - 1.4 * gb.m2, 0.01, o2 - b2 * 0.52 - 0.003, 0.02));
  b.add('gearBody', tubeX(0.1 * k, r2 * 0.81, b1 * 0.35, o1, 0, 0, 56)); b.add('steel', cylX(r3 * 0.62, gb.w * 0.94, 0, 0, 0, 36));
  b.on('gears', hi, [0, 0.9, 0]);
  b.turning('motor', () => { b.add('gear', g(c.z1, gb.m1, b1 * 1.05, -1, 0.03).translate(o1, 0, 0)); b.add('hiVis', shaftMark(r1 * 0.76, r1 - 1.3 * gb.m1, 0.008, o1 + b1 * 0.525 + 0.003, 0.012), shaftMark(r1 * 0.76, r1 - 1.3 * gb.m1, 0.008, o1 - b1 * 0.525 - 0.003, 0.012)); }, () => blurredGear(b, r1, gb.m1, b1 * 1.05, 0.03, o1));
  b.add('steel', latheX([[-gb.w / 2 - 0.45 * k, r1 * 0.55], [-gb.w / 2, r1 * 0.55], [-gb.w / 2, r1 * 0.74], [gb.w / 2, r1 * 0.74], [gb.w / 2, r1 * 0.6], [L.hsX - gb.x - 0.05, r1 * 0.6], [L.hsX - gb.x - 0.05, 0.001], [-gb.w / 2 - 0.45 * k, 0.001]], 36));
  b.turning('motor', () => b.add('slot', box(0.2, 0.01, 0.03, gb.w / 2 + 0.2, r1 * 0.6, 0)), () => undefined);
  // bearings inside the housing
  b.on('gears', b.root, [0, 0.9, 0]);
  const wall = gb.w / 2 - 0.05 * k;
  for (const [name, z, w] of [['slowCage', zl, 0.14], ['midCage', zi, 0.11], ['fastCage', zm, 0.09]] as const) for (const s of [-1, 1]) {
    const [ri, ro] = BEARINGS[name], B = rollerBearing(ri * k, ro * k, w * k), t = (ro - ri) * 0.22;
    b.on('gears', b.root, [0, 0.9, 0]).add('steel', B.outer.translate(gb.x + s * wall, y, z), B.inner.translate(gb.x + s * wall, y, z));
    // the rollers turn with the cage, slower than the shaft
    b.on('gears', b.groups[`${name}${id}`], [0, 0.9, 0]).turning(name, () => b.add('bronze', ...B.rollers.map((q) => q.translate(s * wall, 0, 0))), () => b.ring('bronze', 0.6, tubeX((ri + t) * k, (ro - t) * k, w * 0.85 * k, s * wall)));
  }
  b.on('gears', b.root, [0, 0.9, 0]);

  // ---- housing: lower and upper half, split at the shaft plane
  const z0 = L.pz - r4 - 0.13 * k, z1 = gb.zMotor + r1 + 0.22 * k, h = r4 + 0.12 * k, hr = r2 + 0.16 * k, t = 0.035 * k, bottom = y - Math.max(h, 0.83 * k);
  const upper: [number, number][] = [[z0, y], [z0, y + h * 0.62], [z0 + h * 0.42, y + h], [L.pz + r4 * 0.55, y + h], [gb.zInter + r2 * 0.4, y + hr], [z1 - 0.1 * k, y + hr * 0.62], [z1, y + hr * 0.4], [z1, y]];
  const lower: [number, number][] = [[z0, y], [z1, y], [z1, bottom + 0.12 * k], [z1 - 0.05 * k, bottom], [z0 + 0.05 * k, bottom], [z0, bottom + 0.12 * k]];
  const shrink = (pts: [number, number][], up: boolean) => { const cz = (z0 + z1) / 2; return pts.map(([z, q]) => [z + Math.sign(cz - z) * t, Math.abs(q - y) < 1e-6 ? q + (up ? 0.0005 : -0.0005) : q + (up ? -t : t)] as [number, number]); };
  const map = (pts: [number, number][]) => { const p = pts.map(([z, q]) => [Z(z), q] as [number, number]); return side < 0 ? p.reverse() : p; };
  const outUp: V3 = [0, 1.9, 0], outLow: V3 = [0, 0, 0];
  // plates with half bores
  const plate = (half: 'u' | 'l') => {
    const src = half === 'u' ? upper : lower, holes = [[L.pz, 0.25], [gb.zInter, 0.185], [gb.zMotor, 0.135]] as const, pts: [number, number][] = [];
    // walk along the split line and cut the half circles
    const cuts = half === 'u' ? [...holes].reverse() : [...holes];
    if (half === 'u') { for (const p of src) pts.push(p); for (const [z, q] of cuts) for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; pts.push([z + q * k * Math.cos(a), y + q * k * Math.sin(a)]); } }
    else { pts.push(src[0]); for (const [z, q] of cuts) for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI; pts.push([z + q * k * Math.cos(a), y + q * k * Math.sin(a)]); } pts.push(...src.slice(1)); }
    return map(pts);
  };
  for (const [half, src, move] of [['u', upper, outUp], ['l', lower, outLow]] as const) {
    b.on('gearbox', b.root, move);
    const inner = shrink(src, half === 'u');
    b.add('housing', prismX(map([...src]), gb.w - 2 * t, gb.x, [map(inner)]));
    for (const s of [-1, 1]) b.add('housing', prismX(plate(half), t, gb.x + s * (gb.w / 2 - t / 2)));
    // split flange
    const f = half === 'u' ? 0.022 : -0.022;
    for (const s of [-1, 1]) b.add('housing', box(gb.w + 0.1, 0.04 * k, 0.07, gb.x, y + f, s > 0 ? Z(z1 + 0.03) : Z(z0 - 0.03)));
    // ribs at the bearings
    for (const s of [-1, 1]) for (const z of [L.pz, gb.zInter, gb.zMotor]) {
      const rib = half === 'u' ? [y + 0.27 * k, y + (z === L.pz ? h * 0.93 : hr * 0.6)] : [bottom + 0.02, y - 0.27 * k];
      if (rib[1] > rib[0]) b.add('housing', box(0.06, rib[1] - rib[0], 0.04, gb.x + s * (gb.w / 2 + 0.03), (rib[0] + rib[1]) / 2, Z(z)));
    }
  }
  b.on('gearbox', b.root, outLow);
  b.add('housing', box(gb.w + 0.24, 0.06, z1 - z0 + 0.1, gb.x, bottom + 0.03, Z((z0 + z1) / 2)));
  for (const s of [-1, 1]) {
    for (const [z, q, shaft] of [[L.pz, 0.25, 0.15], [gb.zInter, 0.185, 0], [gb.zMotor, 0.135, 0.075]] as const) {
      const open = (z === L.pz && s < 0) || z === gb.zMotor;
      b.add('housing', open ? tubeX(shaft * k, (q + 0.05) * k, 0.05, gb.x + s * (gb.w / 2 + 0.025), y, Z(z), 40) : cylX((q + 0.05) * k, 0.05, gb.x + s * (gb.w / 2 + 0.025), y, Z(z), 40));
      b.inst('bolt', boltGeo(0.013), boltCircle(10, (q + 0.03) * k, gb.x + s * (gb.w / 2 + 0.05), s as 1 | -1, y, Z(z)));
      if (open) b.add('rubber', tubeX(shaft * k, (shaft + 0.03) * k, 0.03, gb.x + s * (gb.w / 2 + 0.06), y, Z(z), 32));
    }
  }
  // oil bath, level glass, drain
  b.on('gears', b.root, [0, 0, 0]).add('oil', box(gb.w - 2.4 * t, 0.012, z1 - z0 - 2.4 * t, gb.x, bottom + 0.32 * k, Z((z0 + z1) / 2)));
  b.on('gearbox', b.root, outLow).add('steel', cylZ(0.045, 0.03, gb.x + 0.35, bottom + 0.32 * k, Z(z1 + 0.012), 20), cylZ(0.03, 0.05, gb.x - 0.4, bottom + 0.1, Z(z1 + 0.02), 12));
  // inspection cover, breather, lifting lugs
  b.on('gearbox', b.root, outUp);
  b.add('steel', box(0.6 * k, 0.03, 0.5 * k, gb.x, y + h + 0.015, Z(L.pz - r4 * 0.02))); b.inst('bolt', boltGeo(0.012), [-1, 1].flatMap((p) => [-1, 0, 1].map((q) => boltAt([gb.x + p * 0.26 * k, y + h + 0.03, Z(L.pz) + q * 0.2 * k], [0, 1, 0]))));
  b.add('dark', cylY(0.045, 0.14, gb.x + 0.42 * k, y + h + 0.07, Z(L.pz + 0.2)));
  for (const s of [-1, 1]) for (const z of [z0 + 0.25, L.pz + r4 * 0.4]) b.add('housing', tubeX(0.035, 0.075, 0.04, gb.x + s * 0.5 * k, y + h + (z < L.pz - 0.3 ? -0.05 : 0.07), Z(z), 20));

  // ---- high-speed coupling: two hubs with elastic buffers
  b.on('hsCoupling', hi, [0.0, 0.55, 0]);
  const xh = L.hsX - gb.x;
  for (const s of [-1, 1]) b.add('steel', latheX([[xh + s * 0.05 - 0.045, 0.25 * k], [xh + s * 0.05 + 0.045, 0.25 * k], [xh + s * 0.05 + 0.045, 0.05 * k], [xh + s * 0.05 - 0.045, 0.05 * k]], 48), tubeX(0.05 * k, 0.12 * k, 0.13, xh + s * 0.15, 0, 0, 32));
  hsRing(b, k, xh);
  b.on('platforms'); // yellow coupling guard
  b.add('yellow', arcX(0.31 * k, 0.325 * k, -Math.PI * 0.99 + 0.9, Math.PI * 0.99 - 0.9 + 0, 0.42, L.hsX, y, zm).rotateX(0));

  buildMotor(b, L, k, hi, zm, side, c, gb.x);
  if (side > 0) buildAux(b, L, k, zm);
}

/** Elastic buffers of the high-speed coupling with an orange mark across the rim */
function hsRing(b: Builder, k: number, x: number) {
  const mark = 0.034 * k;
  b.turning('motor', () => {
    b.add('rubber', ...around(HS_BUFFERS, () => cylX(0.026 * k, 0.206, x, 0.2 * k, 0, 16), Math.PI / HS_BUFFERS));
    b.add('hiVis', box(0.19, 0.01, mark, x, 0.252 * k, 0), ...[-1, 1].map((d) => shaftMark(0.13 * k, 0.255 * k, 0.012, x + d * 0.098, mark)));
  }, () => b.ring('rubber', 0.55, tubeX(0.174 * k, 0.226 * k, 0.206, x)));
}
/** Large motor: frame, stator with copper windings, rotor, slip rings, cooler. */
export function buildMotor(b: Builder, L: Layout, k: number, rotor: THREE.Object3D, z: number, side: 1 | -1, c: Config, rotorX: number, cx = L.motorX, y = L.py) {
  const len = L.motorLen, W = 1.02 * k, H = 0.95 * k, t = 0.04 * k;
  const rel = cx - rotorX; // rotor group is centred on the gearbox
  const up: V3 = [0, 2.5, 0];
  // frame: closed box with round inside
  b.on('motor', b.root, up);
  const frame: [number, number][] = [[z - W, y - H], [z + W, y - H], [z + W, y + H * 0.72], [z + W * 0.72, y + H], [z - W * 0.72, y + H], [z - W, y + H * 0.72]];
  b.add('motorPaint', prismX(frame, len * 0.8, cx, [circlePts(0.9 * k, z, y, 56)]));
  for (const s of [-1, 1]) {
    b.add('motorPaint', prismX(frame.map(([a, q]) => [z + (a - z) * 0.97, y + (q - y) * 0.97]), t, cx + s * (len * 0.4 + t / 2), [circlePts(0.2 * k, z, y, 32)]));
    b.add('motorPaint', latheX(s > 0 ? [[0.0, 0.34 * k], [0.16 * k, 0.28 * k], [0.16 * k, 0.095 * k], [0, 0.095 * k]] : [[-0.16 * k, 0.28 * k], [0, 0.34 * k], [0, 0.095 * k], [-0.16 * k, 0.095 * k]], 40, cx + s * (len * 0.4 + t), y, z));
    b.inst('bolt', boltGeo(0.016), boltCircle(20, 0.85 * k, cx + s * (len * 0.4 + t), s as 1 | -1, y, z));
    b.add('motorPaint', box(len * 0.76, 0.07, 0.24, cx, y - H + 0.035, z + s * (W + 0.08)));
  }
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.add('motorPaint', box(0.025, H * 1.4, 0.05, cx - len * 0.36 + (len * 0.72 * i) / 8, y - 0.08, z + s * (W + 0.02)));
  // cooler on top
  b.on('motor', b.root, [0, 3.9, 0]);
  b.add('motorPaint', box(len * 0.72, 0.72 * k, W * 1.55, cx, y + H + 0.36 * k, z)); b.add('sheet', box(len * 0.74, 0.05, W * 1.6, cx, y + H + 0.74 * k, z));
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) b.add('dark', box(len * 0.6, 0.03, 0.02, cx, y + H + (0.13 + 0.075 * i) * k, z + s * (W * 0.775 + 0.005)));
  b.on('motor', b.root, up);
  b.add('motorPaint', box(0.75 * k, 0.55 * k, 0.32 * k, cx - 0.35 * k, y + 0.1 * k, z + side * (W + 0.2 * k))); b.add('dark', cylY(0.06, 0.35, cx - 0.5 * k, y - 0.35 * k, z + side * (W + 0.2 * k)), cylY(0.06, 0.35, cx - 0.2 * k, y - 0.35 * k, z + side * (W + 0.2 * k)));

  // stator
  const sl = 1.3 * k;
  b.on('stator', b.root, [0, 1.25, 0]);
  b.add('lamination', tubeX(0.56 * k, 0.84 * k, sl, cx, y, z, 72));
  for (const s of [-1, 1]) {
    b.add('copper', ...around(48, () => box(0.26 * k, 0.045 * k, 0.034 * k, 0, 0.655 * k, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(s * 0.0)), 0).map((g) => g.translate(cx + s * (sl / 2 + 0.12 * k), y, z)));
    b.add('copper', tubeX(0.6 * k, 0.72 * k, 0.09 * k, cx + s * (sl / 2 + 0.27 * k), y, z, 64)); b.add('rubber', tubeX(0.595 * k, 0.725 * k, 0.02, cx + s * (sl / 2 + 0.12 * k), y, z, 64));
  }
  // rotor
  b.on('rotor', rotor, [0, 0, 0]);
  b.add('lamination', tubeX(0.2 * k, 0.545 * k, sl * 0.98, rel, 0, 0, 72));
  b.add('steel', latheX([[-(cx - L.hsX) + rel + 0.05, 0.075 * k], [rel - len * 0.36, 0.075 * k], [rel - len * 0.36, 0.11 * k], [rel - sl / 2 - 0.1, 0.13 * k], [rel - sl / 2 - 0.1, 0.2 * k], [rel + sl / 2 + 0.1, 0.2 * k], [rel + sl / 2 + 0.1, 0.13 * k], [rel + len * 0.36, 0.11 * k], [rel + len * 0.36, 0.075 * k], [rel + len / 2 + 0.28 * k, 0.075 * k], [rel + len / 2 + 0.28 * k, 0.001], [-(cx - L.hsX) + rel + 0.05, 0.001]], 40));
  for (const s of [-1, 1]) b.add('copper', tubeX(0.4 * k, 0.53 * k, 0.16 * k, rel + s * (sl / 2 + 0.09 * k), 0, 0, 56));
  b.turning('motor', () => { for (const s of [-1, 1]) b.add('copper', ...around(ROTOR_BARS, () => box(0.17 * k, 0.03 * k, 0.03 * k, rel + s * (sl / 2 + 0.09 * k), 0.535 * k, 0))); }, () => { for (const s of [-1, 1]) b.ring('copper', 0.4, tubeX(0.53 * k, 0.55 * k, 0.17 * k, rel + s * (sl / 2 + 0.09 * k))); });
  // fan on the same shaft as the coupling: the blade at 12 o'clock is orange, like the marks on coupling and gears
  const xf = rel - sl / 2 - 0.36 * k, blade = () => box(0.12 * k, 0.24 * k, 0.012, xf, 0.3 * k, 0);
  b.turning('motor', () => { b.add('sheet', ...around(MOTOR_FAN, blade).slice(1)); b.add('hiVis', blade()); }, () => b.ring('sheet', 0.3, tubeX(0.18 * k, 0.42 * k, 0.12 * k, xf)));
  if (c.motor === 'slipring') {
    b.on('slipRings', rotor, [1.0, 0, 0]);
    for (let i = 0; i < 3; i++) b.add('copper', tubeX(0.075 * k, 0.2 * k, 0.05 * k, rel + len * 0.4 + (0.24 + i * 0.1) * k, 0, 0, 40)); b.add('rubber', tubeX(0.074 * k, 0.12 * k, 0.36 * k, rel + len * 0.4 + 0.34 * k, 0, 0, 32));
    b.on('slipRings', b.root, [1.0, 0, 0]);
    for (let i = 0; i < 3; i++) for (const a of [-0.5, 0.5]) { const x = cx + len * 0.4 + (0.24 + i * 0.1) * k; b.add('bronze', box(0.035 * k, 0.12 * k, 0.05 * k, x, y + Math.cos(a) * 0.265 * k, z + Math.sin(a) * 0.265 * k)); }
    b.add('steel', bar([cx + len * 0.4 + 0.15 * k, y + 0.3 * k, z - 0.16 * k], [cx + len * 0.4 + 0.55 * k, y + 0.3 * k, z - 0.16 * k], 0.012), bar([cx + len * 0.4 + 0.15 * k, y + 0.3 * k, z + 0.16 * k], [cx + len * 0.4 + 0.55 * k, y + 0.3 * k, z + 0.16 * k], 0.012));
    b.on('motor', b.root, up); b.add('motorPaint', tubeX(0.4 * k, 0.42 * k, 0.5 * k, cx + len * 0.4 + 0.4 * k, y, z, 40), cylX(0.42 * k, 0.03, cx + len * 0.4 + 0.66 * k, y, z, 40));
  }
}

/** Auxiliary drive on the free end of the gearbox input shaft. */
function buildAux(b: Builder, L: Layout, k: number, z: number) {
  const x0 = L.gb.x - L.gb.w / 2 - 0.45 * k, y = L.py, hi = b.groups.motor1;
  const move: V3 = [0, 0, 1.6];
  // clutch halves
  b.on('auxDrive', hi, move); b.add('steel', tubeX(0.04 * k, 0.17 * k, 0.07, x0 - L.gb.x + 0.02, 0, 0, 36));
  b.turning('motor', () => b.add('steel', ...around(CLAWS, () => box(0.05, 0.035 * k, 0.05 * k, x0 - L.gb.x - 0.035, 0.13 * k, 0))), () => b.ring('steel', 0.5, tubeX(0.112 * k, 0.148 * k, 0.05, x0 - L.gb.x - 0.035)));
  b.on('auxDrive', b.groups.auxClutch, move);
  b.add('aux', tubeX(0.03 * k, 0.17 * k, 0.07, 0, 0, 0, 36), ...around(CLAWS, () => box(0.05, 0.035 * k, 0.05 * k, 0.05, 0.13 * k, 0).rotateX(Math.PI / CLAWS)));
  b.add('steel', cylX(0.05 * k, 0.4, -0.2, 0, 0, 24));
  b.on('auxDrive', b.root, move);
  const xg = x0 - 0.75 * k;
  b.add('aux', box(0.62 * k, 0.56 * k, 0.6 * k, xg, y - 0.02, z), cylX(0.15 * k, 0.08, xg + 0.34 * k, y, z, 32), box(0.72 * k, 0.05, 0.72 * k, xg, y - 0.32 * k, z));
  for (const s of [-1, 1]) b.add('aux', box(0.03, 0.44 * k, 0.64 * k, xg + s * 0.18 * k, y, z));
  // motor with fins, brake drum, thruster
  b.on('auxDrive', b.groups.auxMotor, move).add('steel', tubeX(0.03, 0.15 * k, 0.09, 0, 0, 0, 32)).turning('auxMotor', () => b.add('steel', box(0.095, 0.01, 0.03, 0, 0.152 * k, 0)), () => undefined);
  b.on('auxDrive', b.root, move);
  const xm = xg - 0.95 * k;
  b.add('aux', cylX(0.17 * k, 0.52 * k, xm, y, z, 32), ...around(24, () => box(0.46 * k, 0.03, 0.008, 0, 0.18 * k, 0)).map((g) => g.translate(xm, y, z)), cylX(0.18 * k, 0.1, xm - 0.3 * k, y, z, 32), box(0.2 * k, 0.13 * k, 0.17 * k, xm, y + 0.22 * k, z));
  for (const s of [-1, 1]) b.add('hiVis', arcX(0.155 * k, 0.185 * k, s * 1.57 - 0.6, s * 1.57 + 0.6, 0.08, b.groups.auxMotor.position.x, y, z));
  b.add('frame', box(0.09, 0.3 * k, 0.05, b.groups.auxMotor.position.x, y - 0.05, z + 0.24 * k), box(1.9 * k, 0.1, 0.7 * k, xg - 0.4 * k, y - 0.38 * k, z));
  const h = y - 0.43 * k; b.on('foundation').add('concrete', box(2.1 * k, h, 0.9 * k, xg - 0.4 * k, h / 2, z));
}
export const auxPositions = (L: Layout) => { const x0 = L.gb.x - L.gb.w / 2 - 0.45 * L.k; return { clutch: x0, motor: x0 - 1.27 * L.k }; };

/** Starter tank or converter cabinets on the floor. */
export function buildSwitchgear(b: Builder, L: Layout, c: Config) {
  b.on('starter');
  const geared = c.drive === 'single' || c.drive === 'dual';
  const x = geared ? L.motorX + L.motorLen / 2 + 2.2 : L.central.motorX, z = geared ? L.gb.zMotor + 0.6 : 4.6;
  if (c.motor === 'slipring') {
    b.add('cabinet', box(1.5, 1.5, 1.2, x, 0.85, z)); b.add('frame', box(1.6, 0.1, 1.3, x, 0.05, z));
    for (const i of [-1, 0, 1]) { b.add('steel', cylY(0.17, 0.5, x + i * 0.46, 1.8, z), cylY(0.03, 0.5, x + i * 0.46, 2.25, z)); b.add('bronze', cylY(0.2, 0.05, x + i * 0.46, 1.6, z)); }
    b.add('aux', box(1.3, 0.1, 0.14, x, 2.5, z), cylY(0.06, 0.8, x + 0.65, 2.1, z - 0.35));
  } else {
    const n = c.drive === 'gearless' ? 6 : 4;
    for (let i = 0; i < n; i++) { b.add('cabinet', box(0.88, 2.2, 0.9, x + i * 0.9, 1.2, z)); b.add('dark', box(0.5, 0.35, 0.02, x + i * 0.9, 1.95, z + 0.455), box(0.6, 0.02, 0.02, x + i * 0.9, 0.5, z + 0.455)); b.add('frame', box(0.88, 0.12, 0.92, x + i * 0.9, 0.06, z), box(0.6, 0.2, 0.6, x + i * 0.9, 2.4, z)); }
  }
}

/** Central drive: torsion shaft, two-stage planetary gearbox and motor on the mill axis. */
export function buildCentral(b: Builder, L: Layout, c: Config) {
  const y = L.axisY, C = L.central, mill = b.groups.mill;
  b.on('torsionShaft', mill, [1.6, 0, 0]);
  const x0 = L.slide ? L.xEnd + 0.7 : L.xOut + L.jw / 2 + 0.12, x1 = C.gearX - 1.35;
  b.add('steel', tubeX(0.27, 0.34, x1 - x0, (x0 + x1) / 2, 0, 0, 56));
  b.add('housing', tubeX(0.3, 0.62, 0.12, x0 + 0.02, 0, 0, 56), tubeX(0.3, 0.66, 0.13, x1 - 0.12, 0, 0, 56), tubeX(0.2, 0.66, 0.13, x1 + 0.02, 0, 0, 56));
  b.inst('bolt', boltGeo(0.026), [...boltCircle(20, 0.55, x0 + 0.08, 1), ...boltCircle(24, 0.57, x1 - 0.19, -1)]);

  const s2 = PLANETARY.stage2, s1 = PLANETARY.stage1, m2 = 0.0165, m1 = 0.0112, w2 = 0.48, w1 = 0.26, x2 = C.gearX - 0.5, xs1 = C.gearX + 0.62;
  const mk = (z: number, m: number, w: number, bore: number) => gear({ teeth: z, module: m, backlash: m * 0.03, flankPoints: 4 }, w, bore);
  // internal ring gear: outer tube minus teeth, drawn as tube with tooth bars
  const ring = (z: number, m: number, w: number, x: number): Geo[] => { const r = (m * z) / 2; return [tubeX(r + m * 1.25, r + m * 1.25 + 0.13, w, x, 0, 0, 96), ...around(z, () => { const a = m * 0.42, q = m * 0.95; return prismX([[-q, r + m * 1.3], [q, r + m * 1.3], [a, r - m * 0.92], [-a, r - m * 0.92]].reverse() as [number, number][], w, x); }, Math.PI / z)]; };
  b.on('planetary', b.groups.planetHousing, [0, 0, 0]);
  b.add('gearBody', ...ring(s2.ring, m2, w2, x2), ...ring(s1.ring, m1, w1, xs1));
  for (const [st, m, w, x, car, name] of [[s2, m2, w2, x2, mill, 'p2'], [s1, m1, w1, xs1, b.groups.carrier1, 'p1']] as const) {
    const r = (m * (st.sun + st.planet)) / 2, gx = car === mill ? x : 0;
    b.on('gears', car, [car === mill ? -0.5 : 0.4, 0, 0]);
    for (const s of [-1, 1]) b.add('housing', tubeX(m * st.sun * 0.6, r + m * st.planet * 0.32, 0.07, gx + s * (w / 2 + 0.06), 0, 0, 56));
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; b.on('gears', car, [car === mill ? -0.5 : 0.4, 0, 0]).add('steel', cylX(m * st.planet * 0.2, w + 0.2, gx, r * Math.cos(a), r * Math.sin(a), 24)); const pg = b.groups[`${name}${i}`]; b.on('gears', pg, [car === mill ? -0.5 : 0.4, 0, 0]).turning(name === 'p2' ? 'planet2' : 'planet1', () => { b.add('gear', mk(st.planet, m, w * 0.96, m * st.planet * 0.21)); b.add('hiVis', shaftMark(m * st.planet * 0.24, m * st.planet * 0.46, 0.01, w * 0.48 + 0.003, 0.02)); }, () => blurredGear(b, (m * st.planet) / 2, m, w * 0.96, m * st.planet * 0.21)); }
    b.on('gears', b.groups[name === 'p2' ? 'carrier1' : 'sun1'], [car === mill ? -0.5 : 0.4, 0, 0]);
    const xs = name === 'p2' ? x2 - xs1 : 0; b.turning(name === 'p2' ? 'carrier1' : 'motor', () => b.add('gear', mk(st.sun, m, w * 1.05, 0.02).translate(xs, 0, 0)), () => blurredGear(b, (m * st.sun) / 2, m, w * 1.05, 0.02, xs));
    if (name === 'p2') b.add('steel', cylX(m * st.sun * 0.36, xs1 - x2, (x2 - xs1) / 2, 0, 0, 24));
  }
  b.on('gears', mill, [-0.5, 0, 0]).add('steel', cylX(0.2, 0.9, C.gearX - 1.15, 0, 0, 40));
  b.on('gears', b.groups.sun1, [0.4, 0, 0]).add('steel', cylX(0.085, 1.5, 0.75, 0, 0, 28));

  // housing with feet
  b.on('planetary', b.root, [0, 2.2, 0]);
  b.add('housing', latheX([[C.gearX - 1.05, 0.95], [C.gearX - 0.95, 1.28], [C.gearX + 0.05, 1.28], [C.gearX + 0.18, 1.06], [C.gearX + 0.95, 1.06], [C.gearX + 1.1, 0.62], [C.gearX + 1.1, 0.12], [C.gearX + 1.03, 0.12], [C.gearX + 1.03, 0.58], [C.gearX + 0.9, 1.0], [C.gearX + 0.15, 1.0], [C.gearX + 0.0, 1.23], [C.gearX - 0.9, 1.23], [C.gearX - 0.98, 0.93], [C.gearX - 0.98, 0.24], [C.gearX - 1.05, 0.24]], 96, 0, y));
  for (const x of [C.gearX - 0.95, C.gearX + 0.05, C.gearX + 0.92]) b.add('housing', tubeX(1.0, x > C.gearX + 0.5 ? 1.13 : 1.35, 0.06, x, y, 0, 96));
  for (const s of [-1, 1]) { b.add('housing', box(1.5, 0.5, 0.25, C.gearX - 0.3, y - 0.75, s * 1.22), box(1.7, 0.08, 0.5, C.gearX - 0.3, y - 1.0, s * 1.35)); b.inst('bolt', boltGeo(0.03), [-0.7, 0, 0.7].map((d) => boltAt([C.gearX - 0.3 + d, y - 0.96, s * 1.45], [0, 1, 0]))); }
  b.on('foundation'); const h = y - 1.04; for (const s of [-1, 1]) b.add('concrete', box(2.1, h, 0.8, C.gearX - 0.3, h / 2, s * 1.4)); const mh = y - 0.95; b.add('concrete', box(3.6, mh, 2.6, C.motorX, mh / 2, 0));
  // coupling and motor
  const xh = (C.gearX + 1.1 + C.motorX - 1.55) / 2;
  b.on('hsCoupling', b.groups.motor1, [0, 0.6, 0]);
  for (const s of [-1, 1]) b.add('steel', tubeX(0.08, 0.25, 0.09, xh - L.gb.x + s * 0.05, 0, 0, 48), tubeX(0.08, 0.13, 0.12, xh - L.gb.x + s * 0.14, 0, 0, 32));
  hsRing(b, 1, xh - L.gb.x); b.add('steel', cylX(0.075, C.motorX - 1.5 - xh, (C.motorX - 1.5 + xh) / 2 - L.gb.x, 0, 0, 24));
  const k = L.k; buildMotor(b, { ...L, hsX: xh, motorX: C.motorX }, k, b.groups.motor1, 0, 1, c, L.gb.x, C.motorX, y);
  // auxiliary drive beside the gearbox, acting on the input shaft
  b.on('auxDrive', b.root, [0, 0, 1.6]);
  b.add('aux', box(0.7, 0.6, 0.7, C.gearX + 1.35, y, 0.95), cylZ(0.18, 0.6, C.gearX + 1.35, y, 1.65, 28), cylZ(0.2, 0.08, C.gearX + 1.35, y, 1.98, 28), box(0.3, 0.3, 0.5, C.gearX + 1.35, y, 0.45));
  b.on('foundation').add('concrete', box(0.9, y - 0.32, 1.1, C.gearX + 1.35, (y - 0.32) / 2, 1.1));
}

/** Gearless ring motor: rotor poles bolted to the mill, stator ring on the foundation. */
export function buildRingMotor(b: Builder, L: Layout) {
  const mill = b.groups.mill, x = L.gearX, y = L.axisY, r0 = L.shellOut + 0.42, w = 0.95, poles = POLES;
  b.on('ringMotor', mill, [0, 0, 0]);
  b.add('painted', tubeX(L.shellOut - 0.005, L.shellOut + 0.3, 0.1, x - 0.2, 0, 0, 96), tubeX(L.shellOut - 0.005, L.shellOut + 0.3, 0.1, x + 0.2, 0, 0, 96), tubeX(L.shellOut + 0.28, r0, w * 0.9, x, 0, 0, 96));
  const pw = (TAU * r0) / poles;
  b.turning('poles', () => {
    b.inst('lamination', new THREE.BoxGeometry(w * 0.86, 0.15, pw * 0.5), Array.from({ length: poles }, (_, i) => new THREE.Matrix4().makeRotationX((i * TAU) / poles).multiply(new THREE.Matrix4().makeTranslation(x, r0 + 0.075, 0))));
    b.inst('copper', new THREE.BoxGeometry(w * 0.98, 0.09, pw * 0.76), Array.from({ length: poles }, (_, i) => new THREE.Matrix4().makeRotationX((i * TAU) / poles).multiply(new THREE.Matrix4().makeTranslation(x, r0 + 0.06, 0))));
  }, () => { b.ring('lamination', 0.5, tubeX(r0, r0 + 0.15, w * 0.86, x, 0, 0, 128)); b.ring('copper', 0.75, tubeX(r0 + 0.015, r0 + 0.105, w * 0.98, x, 0, 0, 128)); });
  const ri = r0 + 0.168, ro = ri + 0.32;
  for (const [a0, a1, m] of [[-Math.PI / 2, Math.PI / 2, [0, 0, 0]], [Math.PI / 2, Math.PI * 1.5, [0, 2.4, 0]]] as [number, number, V3][]) {
    b.on('ringMotor', b.root, m);
    b.add('lamination', arcX(ri, ro, a0, a1, w * 0.86, x, y, 0, 96));
    for (const s of [-1, 1]) b.add('copper', arcX(ri + 0.03, ri + 0.17, a0, a1, 0.16, x + s * (w * 0.43 + 0.09), y, 0, 96));
    b.add('motorPaint', arcX(ro + 0.02, ro + 0.08, a0, a1, w + 0.85, x, y, 0, 96));
    for (const s of [-1, 1]) b.add('motorPaint', arcX(L.shellOut + 0.35, ro + 0.08, a0, a1, 0.04, x + s * (w / 2 + 0.41), y, 0, 96));
    b.add('motorPaint', ...Array.from({ length: 9 }, (_, i) => { const a = a0 + ((a1 - a0) * (i + 0.5)) / 9; return arcX(ro + 0.07, ro + 0.2, a - 0.012, a + 0.012, w + 0.7, x, y, 0, 2); }));
  }
  b.on('foundation'); const h = y - (ro + 0.1) * 0.55;
  for (const s of [-1, 1]) b.add('concrete', box(2.2, h, 1.1, x, h / 2, s * (ro * 0.9 + 0.35)));
}
