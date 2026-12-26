import * as THREE from 'three';
import type { Config } from '../../config/types';
import type { Layout } from '../layout';
import { around, beam, boltAt, boltCircle, boltGeo, box, Builder, cylX, cylY, cylZ, latheX, pipe, prismX, prismZ, tubeX, uvScale, type Geo } from '../geo';

const TAU = Math.PI * 2;

/** Rotating mill body: shell, heads with trunnions, liners, diaphragms. */
export function buildMill(b: Builder, L: Layout, c: Config) {
  const mill = b.groups.mill;
  const { R, shellIn, shellOut, xEnd } = L;
  const flangeT = 0.09, headT = 0.14, jr = L.jr, bore = L.slide ? jr * 0.62 : jr - 0.28;

  // ---- shell: rolled plates with welds, end flanges, manholes
  b.on('shell', mill);
  b.add('shell', uvScale(tubeX(shellIn, shellOut, xEnd, xEnd / 2, 0, 0, 128), 7, 3));
  const courses = Math.round(xEnd / 2.4);
  for (let i = 1; i < courses; i++) b.add('shell', tubeX(shellOut - 0.004, shellOut + 0.009, 0.045, (xEnd * i) / courses));
  for (const x of [-flangeT / 2, xEnd + flangeT / 2]) b.add('painted', tubeX(shellIn, shellOut + 0.2, flangeT, x, 0, 0, 96));
  // one manhole per chamber, on opposite sides
  const manholes: [number, number][] = [[c.L1 * 0.5, 0.6], ...(L.two ? [[L.x2 + c.L2 * 0.35, 0.6 + Math.PI] as [number, number]] : [])];
  for (const [x, a] of manholes) {
    b.add('painted', cylY(0.34, 0.09, x, shellOut + 0.02, 0, 40).rotateX(a), box(0.42, 0.06, 0.52, x, shellOut + 0.09, 0).rotateX(a));
    b.add('steel', box(0.05, 0.09, 0.3, x, shellOut + 0.14, 0).rotateX(a));
    const m = new THREE.Matrix4().makeRotationX(a);
    b.inst('bolt', boltGeo(0.022), Array.from({ length: 12 }, (_, i) => m.clone().multiply(boltAt([x + 0.29 * Math.cos((i / 12) * TAU), shellOut + 0.06, 0.29 * Math.sin((i / 12) * TAU)], [0, 1, 0]))));
  }

  // ---- heads with trunnions (or short necks for slide shoe mills)
  for (const s of [-1, 1] as const) {
    const x0 = s < 0 ? 0 : xEnd, X = (d: number) => x0 + s * d;
    b.on('heads', mill, [s * 2.4, 0, 0]);
    const cone = L.slide ? 0.25 : 0.62, end = L.slide ? 0.75 : Math.abs((s < 0 ? L.xIn : L.xOut) - x0) + L.jw / 2 + 0.16;
    const prof: [number, number][] = s > 0
      ? [[X(flangeT), shellOut + 0.2], [X(flangeT + 0.08), shellOut + 0.2], [X(flangeT + 0.1), shellIn - 0.05], [X(cone + headT), jr + 0.12], [X(cone + headT + 0.08), jr], [X(end), jr], [X(end), bore], [X(cone - 0.02), bore], [X(flangeT), shellIn - 0.14]]
      : [[X(end), jr], [X(cone + headT + 0.08), jr], [X(cone + headT), jr + 0.12], [X(flangeT + 0.1), shellIn - 0.05], [X(flangeT + 0.08), shellOut + 0.2], [X(flangeT), shellOut + 0.2], [X(flangeT), shellIn - 0.14], [X(cone - 0.02), bore], [X(end), bore]];
    b.add('painted', latheX(prof, 96));
    // radial ribs
    b.add('painted', ...around(12, () => prismZ(s > 0
      ? [[X(flangeT + 0.09), shellIn - 0.1], [X(cone + headT + 0.02), jr + 0.1], [X(cone + headT + 0.2), jr + 0.02], [X(flangeT + 0.16), shellIn + 0.02]]
      : [[X(flangeT + 0.16), shellIn + 0.02], [X(cone + headT + 0.2), jr + 0.02], [X(cone + headT + 0.02), jr + 0.1], [X(flangeT + 0.09), shellIn - 0.1]], 0.045)));
    b.inst('bolt', boltGeo(0.032), boltCircle(48, shellOut + 0.12, X(flangeT + 0.08), s));
    // polished journal and collar
    if (!L.slide) {
      const xb = s < 0 ? L.xIn : L.xOut;
      b.add('steel', tubeX(jr - 0.02, jr + 0.004, L.jw + 0.1, xb, 0, 0, 96));
      b.add('painted', tubeX(jr - 0.02, jr + 0.09, 0.07, X(end - 0.03), 0, 0, 72));
    }
    // head liners
    b.on('liner1', mill, [s * 1.6, 0, 0]);
    b.add('liner', ...around(16, () => prismZ(s > 0
      ? [[X(cone - 0.06), bore + 0.04], [X(cone + 0.01), bore + 0.04], [X(flangeT + 0.03), shellIn - 0.16], [X(0), shellIn - 0.1]]
      : [[X(0), shellIn - 0.1], [X(flangeT + 0.03), shellIn - 0.16], [X(cone + 0.01), bore + 0.04], [X(cone - 0.06), bore + 0.04]], 0.34)));
  }
  if (L.slide) {
    // running rings welded into the shell
    b.on('shell', mill);
    for (const x of [L.xIn, L.xOut]) {
      b.add('steel', tubeX(L.ringR - 0.05, L.ringR, 0.55, x, 0, 0, 128));
      b.add('painted', tubeX(shellOut - 0.01, L.ringR - 0.05, 0.07, x - 0.2, 0, 0, 96), tubeX(shellOut - 0.01, L.ringR - 0.05, 0.07, x + 0.2, 0, 0, 96));
    }
  }

  // ---- lifting liners, chamber 1 (or the only chamber)
  const wear = c.linerWear, plateT = 0.045 * (1 - 0.35 * wear);
  b.on('liner1', mill, [0, 0, 0]);
  const nAround = Math.max(24, Math.round((TAU * R) / 0.34));
  const rows1 = Math.max(4, Math.round(c.L1 / 0.5)), pitch = c.L1 / rows1;
  const arc = (TAU * R) / nAround;
  const lifter = 0.075 * (1 - 0.72 * wear);
  // plate with a rising wave: the steep side carries the balls
  const liftProfile: [number, number][] = [[-arc / 2, shellIn], [arc / 2, shellIn], [arc / 2, shellIn - plateT], [arc * 0.18, shellIn - plateT - lifter * 0.35], [-arc * 0.12, shellIn - plateT - lifter], [-arc * 0.32, shellIn - plateT - lifter * 0.92], [-arc / 2, shellIn - plateT]];
  const plate1 = prismX(liftProfile.map(([z, y]) => [-z, y] as [number, number]).reverse(), pitch * 0.975);
  const place = (rows: number, x0: number, p: number, stagger: boolean) => {
    const out: THREE.Matrix4[] = [];
    for (let i = 0; i < rows; i++) for (let k = 0; k < nAround; k++) out.push(new THREE.Matrix4().makeRotationX(((k + (stagger && i % 2 ? 0.5 : 0)) * TAU) / nAround).setPosition(x0 + (i + 0.5) * p, 0, 0));
    return out;
  };
  b.inst('liner', plate1, place(rows1, 0, pitch, false));
  // ---- classifying liners, chamber 2: every ring is a ramp, the widest side faces the inlet
  let rows2 = 0, pitch2 = 1;
  if (L.two) {
    b.on('liner2', mill);
    rows2 = Math.round(c.L2 / 0.5); pitch2 = c.L2 / rows2;
    const w = pitch2 * 0.975, hi = 0.075 * (1 - 0.6 * wear);
    const ramp = prismZ([[-w / 2, shellIn], [-w / 2, shellIn - plateT * 0.75], [w * 0.36, shellIn - plateT * 0.75 - hi], [w / 2, shellIn - plateT * 0.75 - hi * 0.6], [w / 2, shellIn]], arc * 0.985);
    b.inst('liner2', ramp, place(rows2, L.x2, pitch2, true));
  }
  // ---- liner bolts on the outside of the shell
  b.on('shell', mill);
  const bolts: THREE.Matrix4[] = [];
  const row = (x: number, half: boolean) => { for (let k = 0; k < nAround; k++) { const a = ((k + (half ? 0.5 : 0)) * TAU) / nAround; bolts.push(boltAt([x, shellOut * Math.cos(a), shellOut * Math.sin(a)], [0, Math.cos(a), Math.sin(a)])); } };
  for (let i = 0; i < rows1; i++) row((i + 0.5) * pitch, false);
  for (let i = 0; i < rows2; i += 2) row(L.x2 + (i + 0.5) * pitch2, false);
  b.inst('bolt', boltGeo(0.026), bolts);

  if (L.two) buildDiaphragm(b, L, L.x1, L.diaT, 'diaphragm');
  if (L.outT) buildDiaphragm(b, L, L.x3, L.outT, 'dischargeDiaphragm');

  // ---- outlet: trommel turns with the mill
  if (!L.slide || L.wet) {
    b.on('dischargeHousing', mill, [3, 0, 0]);
    const x = L.slide ? xEnd + 0.95 : L.dischargeX, r = bore + 0.12, len = 1.5;
    b.add('steel', tubeX(r - 0.02, r, 0.06, x - len / 2, 0, 0, 48), tubeX(r - 0.02, r, 0.06, x + len / 2, 0, 0, 48), tubeX(r - 0.02, r, 0.06, x, 0, 0, 48), ...around(30, () => box(len, 0.012, 0.035, x, r, 0)));
    if (!L.slide) b.add('painted', tubeX(bore - 0.03, bore, x - len / 2 - (L.xOut + L.jw / 2), (x - len / 2 + L.xOut + L.jw / 2) / 2, 0, 0, 48));
  }
}

/** Double-wall diaphragm: slotted plates, lifting scoops between them, central ventilation screen. */
function buildDiaphragm(b: Builder, L: Layout, x: number, t: number, part: 'diaphragm' | 'dischargeDiaphragm') {
  const mill = b.groups.mill, r = L.shellIn - 0.005, rc = L.R * 0.3, out = part === 'dischargeDiaphragm';
  b.on(part, mill, [0, 0, 0]);
  const segs = 12, gap = 0.012;
  const seg = (thick: number, px: number): Geo[] => around(segs, () => {
    const a = Math.PI / segs - gap / r, pts: [number, number][] = [];
    for (let i = 0; i <= 10; i++) { const q = -a + (2 * a * i) / 10; pts.push([r * Math.sin(q), r * Math.cos(q)]); }
    for (let i = 10; i >= 0; i--) { const q = -a + (2 * a * i) / 10; pts.push([rc * Math.sin(q), rc * Math.cos(q)]); }
    return prismX(pts.reverse(), thick, px);
  });
  // inlet side: slotted wall. Outlet side of the intermediate diaphragm: closed wall with openings near the centre.
  b.add('liner', ...seg(0.07, x + 0.035));
  b.add(out ? 'painted' : 'liner', ...seg(0.05, x + t - 0.025));
  // scoops lift the material inside the double wall and guide it to the centre
  b.add('painted', ...around(8, () => prismX([[-0.02, L.R * 0.38], [0.3, L.R * 0.72], [0.42, r - 0.03], [0.46, r - 0.03], [0.34, L.R * 0.7], [0.02, L.R * 0.37]].reverse() as [number, number][], t - 0.13, x + t / 2)));
  b.add('painted', tubeX(rc - 0.03, rc + 0.03, t, x + t / 2, 0, 0, 48), tubeX(r - 0.05, r, t - 0.12, x + t / 2, 0, 0, 96));
  // central screen: air passes, balls do not
  b.add('steel', ...Array.from({ length: 9 }, (_, i) => { const z = (i - 4) * rc * 0.22, h = Math.sqrt(Math.max(0, rc * rc - z * z)); return box(0.03, 2 * h, 0.02, x + 0.05, 0, z); }),
    ...Array.from({ length: 9 }, (_, i) => { const y = (i - 4) * rc * 0.22, h = Math.sqrt(Math.max(0, rc * rc - y * y)); return box(0.03, 0.02, 2 * h, x + 0.05, y, 0); }));
  // slots in circles on both faces
  const slots: THREE.Matrix4[] = [], rings = 7;
  for (let i = 0; i < rings; i++) {
    const q = rc + 0.18 + ((r - rc - 0.42) * i) / (rings - 1), n = Math.floor((TAU * q) / 0.34);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      for (const px of out ? [x - 0.001] : [x - 0.001, ...(i < 3 ? [x + t + 0.001] : [])]) slots.push(new THREE.Matrix4().makeRotationX(a).multiply(new THREE.Matrix4().makeTranslation(px, q, 0)));
    }
  }
  b.inst('slot', new THREE.BoxGeometry(0.012, 0.022, 0.2), slots);
  b.inst('bolt', boltGeo(0.03), [...boltCircle(24, r - 0.09, x, -1), ...boltCircle(12, rc + 0.08, x, -1)]);
}

/** Standing parts at both ends: feed chute, weigh feeder, water lance, discharge housing. */
export function buildEnds(b: Builder, L: Layout) {
  const y = L.axisY, bore = L.slide ? L.jr * 0.62 : L.jr - 0.28;
  const x0 = L.slide ? -0.6 : L.xIn - L.jw / 2 - 0.2;
  b.on('feed', b.root, [-3.4, 0, 0]);
  // chute into the trunnion
  const r = bore * 0.62;
  b.add('sheet', prismZ([[x0 - 0.95, y + 2.5], [x0 - 0.15, y + 2.5], [x0 - 0.15, y + 0.25], [x0 + 0.95, y - r * 0.5], [x0 + 0.95, y - r * 0.5 - 0.1], [x0 - 0.35, y - r * 0.2], [x0 - 0.95, y + 0.5]], r * 1.5));
  b.add('painted', tubeX(0.12, bore - 0.03, 0.05, x0 - 0.0, y, 0, 48));
  b.add('sheet', latheX([[-0.55, 1.0], [0.0, 0.42], [0.0, 0.38], [-0.55, 0.96]], 4).rotateZ(Math.PI / 2).rotateY(Math.PI / 4).translate(x0 - 0.55, y + 2.55, 0));
  // weigh belt feeder
  b.add('frame', box(3.6, 0.16, 0.95, x0 - 2.05, y + 3.35, 0), box(0.12, 0.5, 0.95, x0 - 3.8, y + 3.1, 0));
  b.add('rubber', box(3.5, 0.05, 0.8, x0 - 2.05, y + 3.5, 0), cylZ(0.13, 0.82, x0 - 0.3, y + 3.42, 0), cylZ(0.13, 0.82, x0 - 3.8, y + 3.42, 0));
  b.add('aux', cylZ(0.16, 0.5, x0 - 0.3, y + 3.42, 0.75), box(0.3, 0.3, 0.2, x0 - 0.3, y + 3.42, 0.55));
  b.add('sheet', prismX([[-0.8, y + 6.1], [0.8, y + 6.1], [0.8, y + 5.0], [0.3, y + 3.75], [-0.3, y + 3.75], [-0.8, y + 5.0]].reverse() as [number, number][], 1.5, x0 - 3.0));
  for (const z of [-0.95, 0.95]) for (const x of [x0 - 3.95, x0 - 1.0]) b.add('frame', beam([x, 0, z], [x, y + (x < x0 - 2 ? 6.1 : 3.3), z], 0.18));
  for (const z of [-0.95, 0.95]) b.add('frame', beam([x0 - 3.95, y + 3.2, z], [x0 - 1, y + 3.2, z], 0.14), beam([x0 - 3.95, 0.2, z], [x0 - 1, y + 3.1, z], 0.08));

  if (!L.wet) {
    b.on('water', b.root, [2.6, 1.4, 0]);
    const xe = L.dischargeX + 1.05;
    b.add('water', pipe([[xe, y + 0.32, 0.25], [L.xEnd + 0.2, y + 0.32, 0.12], [L.x3 - 0.35, y + 0.32, 0]], 0.03), cylX(0.055, 0.16, L.x3 - 0.4, y + 0.32, 0));
    b.add('water', pipe([[xe, y + 0.32, 0.25], [xe + 0.25, y - 0.2, 1.4], [xe + 0.25, 0.5, 1.75]], 0.03));
    b.add('painted', box(1.3, 0.12, 0.8, xe + 0.3, 0.16, 2.0)); b.add('water', cylY(0.32, 1.0, xe + 0.7, 0.72, 2.0), cylX(0.13, 0.5, xe + 0.05, 0.42, 2.0), box(0.2, 0.25, 0.2, xe + 0.05, 0.3, 2.0));
  }

  // discharge housing around the trommel
  b.on('dischargeHousing', b.root, [3.6, 0, 0]);
  const xd = L.dischargeX, w = 1.8, h = Math.max(1.45, L.jr + 0.35);
  const outer: [number, number][] = [[-h, y - 0.4], [-0.45, y - 2.6], [0.45, y - 2.6], [h, y - 0.4], [h, y + 0.5], [h * 0.55, y + h], [-h * 0.55, y + h], [-h, y + 0.5]];
  const inner = outer.map(([z, q]) => [z * 0.965, y + (q - y) * 0.965] as [number, number]);
  const circle = (rad: number) => Array.from({ length: 40 }, (_, i) => [rad * Math.cos((i / 40) * TAU), y + rad * Math.sin((i / 40) * TAU)] as [number, number]);
  b.add('sheet', prismX(outer, w, xd, [inner]), prismX(outer, 0.04, xd - w / 2, [circle((L.slide ? bore : bore) + 0.18)]), prismX(outer, 0.04, xd + w / 2, [circle(0.55)]));
  b.add('frame', box(w, 0.12, 0.12, xd, y - 0.4, h), box(w, 0.12, 0.12, xd, y - 0.4, -h));
  for (const z of [-1, 1]) for (const x of [-1, 1]) b.add('frame', beam([xd + x * 0.8, 0, z * h], [xd + x * 0.8, y - 0.4, z * h], 0.16));
  if (!L.wet) {
    // vent duct and air slide to the elevator
    b.add('sheet', cylY(0.42, 0.9, xd, y + h + 0.4, 0, 28));
    b.add('sheet', beam([xd, y - 2.7, 0.2], [xd, 1.0, L.elevator.z + 0.6], 0.55, 0.35));
  }
}
