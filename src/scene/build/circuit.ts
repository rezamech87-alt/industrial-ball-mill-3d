import * as THREE from 'three';
import type { Layout } from '../layout';
import { FAN_BLADES, SEPARATOR_BLADES } from '../../sim/display';
import { around, beam, box, Builder, cylX, cylY, latheX, pipe, prismZ, tubeX, type V3 } from '../geo';
import { ladder, rail } from './support';

/** Bucket elevator, separator, return line, bag filter, fan (simplified) or slurry sump for wet mills. */
export function buildCircuit(b: Builder, L: Layout) {
  if (L.wet) { buildSump(b, L); return; }
  const E = L.elevator, S = L.separator, F = L.filter, y = L.axisY;
  // ---- bucket elevator
  b.on('elevator');
  const w = 0.62, d = 1.5;
  const wall = (x: number, z: number, wx: number, wz: number) => box(wx, E.h, wz, x, E.h / 2 + 0.1, z);
  b.add('sheet', wall(E.x - w, E.z, 0.02, d), wall(E.x + w, E.z, 0.02, d), wall(E.x, E.z - d / 2, 2 * w, 0.02), wall(E.x, E.z + d / 2, 2 * w, 0.02));
  b.add('painted', box(2 * w + 0.3, 1.0, d + 0.4, E.x, E.h + 0.6, E.z), box(2 * w + 0.25, 0.3, d + 0.3, E.x, 0.15, E.z));
  for (let i = 1; i < 7; i++) b.add('painted', box(2 * w + 0.09, 0.07, d + 0.09, E.x, (E.h * i) / 7, E.z));
  b.add('aux', box(0.6, 0.5, 0.5, E.x + w + 0.65, E.h + 0.6, E.z), cylX(0.17, 0.6, E.x + w + 1.2, E.h + 0.6, E.z, 24));
  b.add('steel', cylX(0.4, 2 * w - 0.1, E.x, E.h + 0.35, E.z, 32), cylX(0.4, 2 * w - 0.1, E.x, 0.85, E.z, 32));
  b.add('rubber', box(2 * w - 0.25, E.h - 0.6, 0.02, E.x, E.h / 2 + 0.6, E.z - 0.4), box(2 * w - 0.25, E.h - 0.6, 0.02, E.x, E.h / 2 + 0.6, E.z + 0.4));
  b.on('platforms');
  b.add('sheet', box(2.4, 0.05, 2.6, E.x + 1.6, E.h - 0.1, E.z)); rail(b, [[E.x + 0.8, E.h - 0.1, E.z + 1.3], [E.x + 2.8, E.h - 0.1, E.z + 1.3], [E.x + 2.8, E.h - 0.1, E.z - 1.3]]); ladder(b, E.x + 1.4, 0, E.h, E.z + 1.35);

  if (L.closed) {
    // ---- separator on a steel tower
    const zz = S.z, sy = S.y;
    b.on('separator');
    b.add('sheet', latheX([[-1.5, 0.45], [0.2, 1.75], [1.9, 1.75], [2.0, 1.2], [2.0, 1.17], [1.9, 1.71], [0.22, 1.71], [-1.5, 0.41]], 72).rotateZ(Math.PI / 2).scale(1, 1, 1).translate(S.x, sy, zz));
    b.add('painted', tubeX(1.7, 1.86, 0.1).rotateZ(Math.PI / 2).translate(S.x, sy + 0.2, zz), tubeX(1.7, 1.86, 0.1).rotateZ(Math.PI / 2).translate(S.x, sy + 1.9, zz), cylY(1.25, 0.12, S.x, sy + 2.05, zz, 48));
    b.add('aux', box(0.9, 0.7, 0.9, S.x, sy + 2.5, zz), cylY(0.28, 0.8, S.x, sy + 3.2, zz));
    b.on('separator', b.groups.separatorRotor);
    b.add('steel', cylY(1.05, 0.05, 0, 0.62, 0, 48), cylY(1.05, 0.05, 0, -0.62, 0, 48), cylY(0.09, 1.9, 0, 0.35, 0, 24));
    b.turning('separator', () => b.add('steel', ...Array.from({ length: SEPARATOR_BLADES }, (_, i) => box(0.16, 1.24, 0.014, 0.98, 0, 0).rotateY((i / SEPARATOR_BLADES) * Math.PI * 2))), () => b.ring('steel', 0.35, tubeX(0.9, 1.06, 1.24).rotateZ(Math.PI / 2)));
    b.on('separator');
    b.add('steel', ...Array.from({ length: 28 }, (_, i) => box(0.24, 1.25, 0.014, 0, 0, 0).rotateY(0.7).translate(1.42, 0, 0).rotateY((i / 28) * Math.PI * 2).translate(S.x, sy + 1.0, zz)));
    b.on('platforms');
    for (const dx of [-2.2, 2.2]) for (const dz of [-2.2, 2.2]) b.add('frame', beam([S.x + dx, 0, zz + dz], [S.x + dx, sy + 0.3, zz + dz], 0.26));
    for (const h of [4.5, 9, sy + 0.2]) { for (const q of [-2.2, 2.2]) b.add('frame', beam([S.x - 2.2, h, zz + q], [S.x + 2.2, h, zz + q], 0.2), beam([S.x + q, h, zz - 2.2], [S.x + q, h, zz + 2.2], 0.2)); }
    for (const [h0, h1] of [[0.2, 4.5], [4.5, 9]]) for (const q of [-2.2, 2.2]) b.add('frame', beam([S.x - 2.2, h0, zz + q], [S.x + 2.2, h1, zz + q], 0.1), beam([S.x + q, h0, zz + 2.2], [S.x + q, h1, zz - 2.2], 0.1));
    rail(b, [[S.x - 2.3, sy + 0.3, zz + 2.3], [S.x + 2.3, sy + 0.3, zz + 2.3], [S.x + 2.3, sy + 0.3, zz - 2.3]]);
    // ---- air slides: elevator to separator, separator to mill inlet
    b.on('returnLine');
    const slide = (p: V3, q: V3) => { b.add('sheet', beam(p, q, 0.5, 0.26)); b.add('frame', beam([p[0], p[1] - 0.2, p[2]], [q[0], q[1] - 0.2, q[2]], 0.42, 0.12)); };
    slide([E.x - w, E.h + 0.3, E.z], [S.x + 0.5, sy + 2.0, zz]);
    const inlet: V3 = [(L.slide ? -0.6 : L.xIn - L.jw / 2 - 0.2) - 0.55, y + 2.95, -0.55];
    b.add('sheet', cylY(0.3, 1.3, S.x, sy - 2.0, zz, 24)); slide([S.x, sy - 2.6, zz], inlet);
    // fines to the filter
    b.on('filter');
    b.add('sheet', pipe([[S.x - 1.5, sy + 1.4, zz], [S.x - 2.8, sy + 1.5, zz], [F.x + 1.6, 11.5, F.z], [F.x + 1.4, 8.2, F.z]], 0.5, 48, 20));
  } else {
    b.on('returnLine');
    b.add('sheet', beam([E.x - w, E.h + 0.3, E.z], [S.x, 11.5, F.z], 0.5, 0.26), latheX([[0, 1.7], [6.5, 1.7], [8.2, 0.4], [8.2, 0.001], [0, 0.001]], 56).rotateZ(Math.PI / 2).translate(S.x, 2.4, F.z));
    b.on('platforms'); for (const dx of [-1.3, 1.3]) for (const dz of [-1.3, 1.3]) b.add('frame', beam([S.x + dx, 0, F.z + dz], [S.x + dx, 3, F.z + dz], 0.22));
  }
  // ---- mill ventilation: duct, bag filter, fan, stack
  b.on('filter');
  b.add('sheet', pipe([[L.dischargeX, y + 2.2, 0], [L.dischargeX, y + 3.6, -0.4], [L.dischargeX - 2.2, y + 4.2, -3.6], [L.xEnd * 0.5 + 3, y + 4.3, -3.75], [F.x + 3.2, y + 4.3, -3.9], [F.x + 1.4, 7.6, F.z + 1.2]], 0.36, 90, 18));
  b.add('painted', box(3.2, 3.6, 2.4, F.x, 7.0, F.z)); b.add('sheet', box(3.35, 0.12, 2.55, F.x, 8.85, F.z));
  for (const i of [-1, 0, 1]) b.add('painted', box(0.08, 3.5, 2.5, F.x + i * 1.05, 7.0, F.z));
  for (const s of [-1, 1]) b.add('painted', prismZ([[F.x + s * 0.8 - 0.8, 5.2], [F.x + s * 0.8 + 0.8, 5.2], [F.x + s * 0.8 + 0.16, 3.4], [F.x + s * 0.8 - 0.16, 3.4]].reverse() as [number, number][], 2.4, F.z));
  b.add('sheet', cylX(0.2, 3.0, F.x, 3.25, F.z, 20)); b.add('frame', ...[-1.5, 1.5].flatMap((q) => [-1.1, 1.1].map((p) => beam([F.x + q, 0, F.z + p], [F.x + q, 5.3, F.z + p], 0.18))));
  b.on('platforms'); ladder(b, F.x + 1.9, 0, 8.9, F.z + 0.9); rail(b, [[F.x - 1.6, 8.9, F.z + 1.2], [F.x + 1.6, 8.9, F.z + 1.2]]);
  b.on('fan');
  const fx = F.x - 3.0;
  b.add('housing', latheX([[-0.35, 1.0], [0.35, 1.0], [0.35, 0.3], [0.33, 0.3], [0.33, 0.97], [-0.33, 0.97], [-0.33, 0.12], [-0.35, 0.12]], 56, fx, 1.35, F.z), box(0.7, 1.4, 0.85, fx, 2.0, F.z - 0.72));
  b.add('sheet', pipe([[F.x - 1.6, 7.9, F.z], [fx + 1.0, 7.4, F.z], [fx + 1.1, 1.8, F.z], [fx + 0.4, 1.35, F.z]], 0.34, 60, 18), cylY(0.42, 10, fx, 7.6, F.z - 0.75, 28));
  b.add('aux', cylX(0.25, 0.8, fx - 1.2, 1.35, F.z, 28)); b.add('steel', cylX(0.05, 0.9, fx - 0.55, 1.35, F.z)); b.on('foundation').add('concrete', box(2.2, 1.05, 1.2, fx - 0.7, 0.52, F.z), box(1.1, 0.3, 2.4, fx, 0.15, F.z));
  b.on('fan', b.groups.fanRotor); b.add('steel', cylX(0.12, 0.55, 0, 0, 0)); b.turning('fan', () => b.add('steel', ...around(FAN_BLADES, () => box(0.5, 0.55, 0.02, 0, 0.6, 0))), () => b.ring('steel', 0.3, tubeX(0.325, 0.875, 0.5)));
}

function buildSump(b: Builder, L: Layout) {
  const x = L.dischargeX, y = L.axisY;
  b.on('sump');
  b.add('painted', box(2.4, 1.5, 0.06, x, 0.85, 1.2), box(2.4, 1.5, 0.06, x, 0.85, -1.2), box(0.06, 1.5, 2.4, x - 1.2, 0.85, 0), box(0.06, 1.5, 2.4, x + 1.2, 0.85, 0), box(2.5, 0.1, 2.5, x, 0.08, 0));
  b.add('water', box(2.3, 0.05, 2.3, x, 1.25, 0));
  b.add('housing', latheX([[-0.22, 0.42], [0.22, 0.42], [0.22, 0.001], [-0.22, 0.001]], 40, x + 1.9, 0.75, 0.7)); b.add('motorPaint', cylX(0.25, 0.75, x + 2.9, 0.75, 0.7)); b.add('steel', cylX(0.06, 0.7, x + 2.4, 0.75, 0.7)); b.add('frame', box(2.2, 0.3, 0.7, x + 2.5, 0.15, 0.7));
  b.add('pipe', pipe([[x + 1.2, 0.6, 0.7], [x + 1.7, 0.7, 0.7]], 0.14), pipe([[x + 1.9, 1.15, 0.7], [x + 1.9, y + 2.5, 0.7], [x + 1.9, y + 3, -1.5], [x + 1.9, y + 3, -7]], 0.13));
}
export const bucketGeometry = () => new THREE.BoxGeometry(0.95, 0.26, 0.28);

