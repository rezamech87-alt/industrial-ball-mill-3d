import type { Config } from '../../config/types';
import type { Layout } from '../layout';
import { rad } from '../../engineering/guard';
import { arcX, bar, beam, boltAt, boltGeo, box, Builder, cylX, cylY, cylZ, pipe, prismX, sphere, tubeX, type V3 } from '../geo';

/** Foundations, main bearings (trunnion or slide shoe), lubrication units, platforms, people. */
export function buildSupport(b: Builder, L: Layout, c: Config, dual: boolean) {
  const y = L.axisY, H = L.jr;
  // floor
  b.on(null).add('floor', box(64, 0.3, 44, 8, -0.15, -3));
  for (const [x, fixed] of [[L.xOut, true], [L.xIn, false]] as const) {
    const s = x === L.xIn ? -1 : 1, out: V3 = [s * 1.2, 0, 0];
    if (!L.slide) {
      const base = y - H - 0.62, w = L.jw + 0.7;
      b.on('foundation').add('concrete', prismX([[-2.1, 0], [-1.75, base], [1.75, base], [2.1, 0]].reverse() as [number, number][], w + 0.5, x));
      b.on('mainBearings', b.root, out);
      // cast lower housing with the bearing shell, sole plate
      b.add('painted', box(w, 0.1, 3.2, x, base + 0.05, 0), arcX(H + 0.16, H + 0.4, rad(-88), rad(88), L.jw + 0.16, x, y));
      for (const z of [-1, 1]) b.add('painted', prismX([[z * (H + 0.05), base + 0.08], [z * (H + 0.42), base + 0.08], [z * (H + 0.42), y], [z * (H + 0.18), y]], L.jw + 0.1, x));
      b.add('painted', ...[-0.6, 0, 0.6].map((z) => prismX([[z - 0.07, base + 0.08], [z + 0.07, base + 0.08], [z + 0.07, y - Math.sqrt((H + 0.36) ** 2 - z * z) + 0.05], [z - 0.07, y - Math.sqrt((H + 0.36) ** 2 - z * z) + 0.05]], L.jw, x)));
      b.add('bronze', arcX(H + 0.022, H + 0.16, rad(-62), rad(62), L.jw, x, y));
      if (!fixed) for (const z of [-0.9, 0, 0.9]) b.add('steel', cylZ(0.05, 0.5, x - 0.3, base - 0.02, z), cylZ(0.05, 0.5, x + 0.3, base - 0.02, z));
      else for (const q of [-1, 1]) b.add('painted', box(0.1, 0.18, 2.8, x + q * (w / 2 + 0.03), base + 0.08, 0));
      b.on('mainBearings', b.root, [s * 1.2, 1.7, 0]);
      b.add('painted', arcX(H + 0.2, H + 0.27, rad(92), rad(268), L.jw + 0.14, x, y), box(L.jw + 0.14, 0.08, 0.22, x, y + 0.02, H + 0.32), box(L.jw + 0.14, 0.08, 0.22, x, y + 0.02, -H - 0.32));
      for (const q of [-1, 1]) b.add('dark', tubeX(H + 0.01, H + 0.27, 0.05, x + q * (L.jw / 2 + 0.1), y, 0, 72));
      b.add('sheet', cylY(0.2, 0.12, x, y + H + 0.3, 0));
      const bolts = [-1, 1].flatMap((q) => [-0.3, 0, 0.3].map((dx) => boltAt([x + dx, y + 0.06, q * (H + 0.35)], [0, 1, 0])));
      b.inst('bolt', boltGeo(0.035), bolts);
      // oil film and pressure pockets
      b.on('mainBearings', b.groups.oilFilm, out);
      b.add('oil', arcX(H + 0.004, H + 0.022, rad(-58), rad(58), L.jw - 0.02, x, y));
      b.on('mainBearings', b.root, out);
      b.add('oil', box(0.25, 0.03, 0.3, x - 0.2, y - H - 0.03, 0), box(0.25, 0.03, 0.3, x + 0.2, y - H - 0.03, 0));
      b.add('pipe', pipe([[x, base + 0.3, 1.0], [x, base + 0.3, 1.85], [x, 0.4, 2.15], [x + s * 0.3, 0.25, 2.6]], 0.035));
    } else {
      const R = L.ringR, base = y - R - 0.75;
      b.on('foundation').add('concrete', prismX([[-2.9, 0], [-2.6, base], [2.6, base], [2.9, 0]].reverse() as [number, number][], 1.5, x));
      b.on('slideShoes', b.root, [0, -0.9, 0]);
      for (const a of [-1, 1]) {
        const q = rad(30) * a, cz = Math.sin(q), cy = -Math.cos(q);
        b.add('bronze', arcX(R + 0.022, R + 0.07, q - rad(11), q + rad(11), 0.52, x, y));
        b.add('steel', arcX(R + 0.07, R + 0.2, q - rad(10.5), q + rad(10.5), 0.5, x, y));
        b.add('painted', sphere(0.2, x, y + cy * (R + 0.27), cz * (R + 0.27)), beam([x, y + cy * (R + 0.3), cz * (R + 0.3)], [x, y + cy * (R + 0.72), cz * (R + 0.72)], 0.6, 0.5));
        b.add('painted', prismX([[cz * (R + 0.35) - 0.55, base], [cz * (R + 0.35) + 0.55, base], [cz * (R + 0.35) + 0.45, base + 0.42], [cz * (R + 0.35) - 0.45, base + 0.42]], fixed ? 0.75 : 0.6, x));
        b.add('pipe', pipe([[x + 0.3, base + 0.2, cz * (R + 0.3)], [x + 0.6, base + 0.1, cz * (R + 0.3) + a * 0.5], [x + 0.6, 0.3, a * 3]], 0.03));
        b.on('slideShoes', b.groups.oilFilm, [0, -0.9, 0]).add('oil', arcX(R + 0.003, R + 0.022, q - rad(10.5), q + rad(10.5), 0.5, x, y)); b.on('slideShoes', b.root, [0, -0.9, 0]);
      }
      // housing around the running ring
      b.on('slideShoes', b.root, [0, 2.6, 0]);
      b.add('sheet', arcX(R + 0.26, R + 0.29, rad(64), rad(296), 0.8, x, y), tubeX(L.shellOut + 0.06, R + 0.29, 0.02, x - 0.4, y, 0, 72), tubeX(L.shellOut + 0.06, R + 0.29, 0.02, x + 0.4, y, 0, 72));
    }
  }
  // drive foundation
  const sides = dual ? [1, -1] : [1];
  if (c.drive === 'single' || c.drive === 'dual') for (const s of sides) {
    b.on('foundation');
    const x0 = L.gb.x - L.gb.w / 2 - 0.35, x1 = L.motorX + L.motorLen / 2 + 0.45, top = L.py - 0.95 * L.k;
    b.add('concrete', box(x1 - x0, top, 2.75 * L.k + 0.3, (x0 + x1) / 2, top / 2, s * (L.pz + L.gb.a2 + L.gb.a1 * 0.55 + 0.1)));
    const pw = L.face + 1.75, pt = L.py - 0.5;
    b.add('concrete', box(pw, pt, 1.0, L.gearX, pt / 2, s * (L.pz + 0.12)));
  }

  // lubrication units with tank, pumps, cooler, filters
  b.on('lube');
  const unit = (x: number, z: number, label: number) => {
    b.add('housing', box(1.7, 0.75, 1.0, x, 0.5, z)); b.add('frame', box(1.9, 0.12, 1.2, x, 0.06, z));
    for (const q of [-0.45, 0.1]) b.add('aux', cylY(0.13, 0.45, x + q, 1.12, z + 0.2), cylY(0.15, 0.08, x + q, 0.9, z + 0.2));
    b.add('pipe', cylX(0.12, 0.95, x, 1.0, z - 0.32), cylY(0.09, 0.4, x + 0.62, 1.08, z + 0.2), pipe([[x - 0.45, 0.95, z + 0.05], [x - 0.5, 1.35, z - 0.1], [x + 0.62, 1.35, z], [x + 0.62, 1.2, z + 0.2]], 0.028));
    b.add('steel', cylZ(0.07, 0.03, x + 0.3, 0.75, z + 0.51)); b.add('dark', box(0.3, 0.4, 0.04, x - 0.5 + label * 0.1, 0.55, z + 0.52));
  };
  unit(L.xIn, 3.2, 0); unit(L.xOut - (L.slide ? 1.2 : 0), -3.1, 1);
  if (c.drive === 'single' || c.drive === 'dual') for (const s of sides) unit(L.gb.x + 0.1, s * (L.gb.zMotor + 2.1 * L.k), 2);

  // platforms, ladders, handrails, people
  b.on('platforms');
  const px = (L.slide ? -0.6 : L.xIn - L.jw / 2 - 0.2) - 1.1, py = y + 1.25;
  b.add('sheet', box(1.8, 0.05, 1.1, px, py, 1.7)); rail(b, [[px - 0.9, py, 1.15], [px - 0.9, py, 2.25], [px + 0.9, py, 2.25], [px + 0.9, py, 1.15]]); ladder(b, px + 0.65, 0, py, 2.35);
  for (const dx of [-0.85, 0.85]) b.add('frame', beam([px + dx, 0, 2.15], [px + dx, py, 2.15], 0.1));
  // walkway beside the mill on the side without drive, only for the single drive
  if (!dual) {
    const z = -L.shellOut - 1.15, wy = y - 1.35, x0 = 1.6, x1 = L.gearX - 1.5;
    b.add('sheet', box(x1 - x0, 0.05, 0.95, (x0 + x1) / 2, wy, z)); rail(b, [[x0, wy, z - 0.45], [x1, wy, z - 0.45]]);
    for (let i = 0; i < 5; i++) b.add('frame', beam([x0 + ((x1 - x0) * i) / 4, 0, z - 0.4], [x0 + ((x1 - x0) * i) / 4, wy, z - 0.4], 0.1), beam([x0 + ((x1 - x0) * i) / 4, 0, z + 0.4], [x0 + ((x1 - x0) * i) / 4, wy, z + 0.4], 0.1));
    ladder(b, x0 - 0.05, 0, wy, z - 0.52);
  }
  person(b, L.xEnd * 0.45, 0, 4.6, 0.4);
  if (c.drive === 'single' || c.drive === 'dual') person(b, L.motorX + 0.4, 0, L.gb.zMotor + 2.3 * L.k, 2.6); else person(b, L.xEnd + 1, 0, 4.2, 2.2);

  // local control cabinet
  b.on('cabinet');
  const cx = L.xEnd * 0.62, cz = 5.0;
  b.add('cabinet', box(0.8, 1.7, 0.4, cx, 0.95, cz)); b.add('frame', box(0.85, 0.1, 0.45, cx, 0.05, cz)); b.add('dark', box(0.4, 0.3, 0.02, cx, 1.45, cz + 0.21));
  b.add('lamp', cylZ(0.03, 0.02, cx - 0.2, 1.1, cz + 0.21, 14), cylZ(0.03, 0.02, cx, 1.1, cz + 0.21, 14)); b.add('hiVis', cylZ(0.045, 0.05, cx + 0.2, 1.1, cz + 0.22, 14));
}

export function rail(b: Builder, pts: V3[]) {
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]];
    for (const h of [0.55, 1.1]) b.add('yellow', bar([p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.02));
    const len = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(1, Math.round(len / 1.3));
    for (let k = 0; k <= n; k++) { const t = k / n, x = p[0] + (q[0] - p[0]) * t, z = p[2] + (q[2] - p[2]) * t; b.add('yellow', bar([x, p[1], z], [x, p[1] + 1.1, z], 0.02)); }
  }
}
export function ladder(b: Builder, x: number, y0: number, y1: number, z: number) {
  for (const s of [-0.22, 0.22]) b.add('yellow', bar([x + s, y0, z], [x + s, y1 + 1, z], 0.022));
  for (let y = y0 + 0.3; y < y1; y += 0.3) b.add('yellow', bar([x - 0.22, y, z], [x + 0.22, y, z], 0.013));
}
/** 1.78 m person for scale */
export function person(b: Builder, x: number, y: number, z: number, turn: number) {
  const g = [
    ['trousers', cylY(0.085, 0.82, -0.1, 0.45, 0, 14, 0.1)], ['trousers', cylY(0.085, 0.82, 0.1, 0.45, 0, 14, 0.1)], ['dark', box(0.13, 0.09, 0.28, -0.1, 0.045, 0.05)], ['dark', box(0.13, 0.09, 0.28, 0.1, 0.045, 0.05)],
    ['hiVis', cylY(0.19, 0.6, 0, 1.15, 0, 18, 0.22).scale(1, 1, 0.7)], ['hiVis', bar([-0.25, 1.38, 0], [-0.33, 0.85, 0.06], 0.055, 12)], ['hiVis', bar([0.25, 1.38, 0], [0.33, 0.85, 0.06], 0.055, 12)],
    ['skin', sphere(0.105, 0, 1.6, 0)], ['skin', cylY(0.05, 0.12, 0, 1.48, 0)], ['helmet', sphere(0.125, 0, 1.655, -0.005).scale(1, 1, 1.1)], ['helmet', cylY(0.15, 0.015, 0, 1.64, 0.03)],
  ] as const;
  for (const [k, q] of g) b.add(k, q.rotateY(turn).translate(x, y, z));
}
