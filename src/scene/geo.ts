import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gearOutline, type ToothSpec } from '../engineering/involute';
import { COVERS, type PartId } from '../content/parts';
import { rollerCount } from '../sim/display';
import type { MaterialLibrary, MatKind } from './materials';

/** Geometry helpers. x runs along the mill, y is up, z points to the drive. All shapes are closed solids. */
export type Geo = THREE.BufferGeometry;
export type V3 = [number, number, number];
const at = (g: Geo, x: number, y: number, z: number) => g.translate(x, y, z);

export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0): Geo => at(new THREE.BoxGeometry(w, h, d), x, y, z);
export const cylX = (r: number, len: number, x = 0, y = 0, z = 0, seg = 32, r2 = r): Geo => at(new THREE.CylinderGeometry(r2, r, len, seg).rotateZ(-Math.PI / 2), x, y, z);
export const cylY = (r: number, len: number, x = 0, y = 0, z = 0, seg = 32, r2 = r): Geo => at(new THREE.CylinderGeometry(r2, r, len, seg), x, y, z);
export const cylZ = (r: number, len: number, x = 0, y = 0, z = 0, seg = 32): Geo => at(new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2), x, y, z);
export const sphere = (r: number, x = 0, y = 0, z = 0): Geo => at(new THREE.SphereGeometry(r, 20, 14), x, y, z);

/** Solid of revolution around x. profile: closed list of [x, radius], outer line first, counter-clockwise in (x, r). */
export function latheX(profile: [number, number][], seg = 96, x = 0, y = 0, z = 0): Geo {
  const pts = [...profile, profile[0]].map(([px, r]) => new THREE.Vector2(r, px));
  return flatEdges(new THREE.LatheGeometry(pts, seg).rotateZ(-Math.PI / 2)).translate(x, y, z);
}
/** Lathe normals are smooth across sharp corners. Recalculate them per facet along the profile. */
function flatEdges(g: Geo): Geo {
  const n = g.toNonIndexed(); g.dispose(); n.computeVertexNormals();
  // keep the roundness: normal of each vertex = facet normal turned to the vertex position around x
  const p = n.attributes.position, q = n.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    let cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) { cy += p.getY(i + k); cz += p.getZ(i + k); }
    const mid = Math.atan2(cz, cy);
    for (let k = 0; k < 3; k++) {
      const y = p.getY(i + k), z = p.getZ(i + k); if (Math.hypot(y, z) < 1e-6) continue;
      const a = Math.atan2(z, y) - mid, c = Math.cos(a), s = Math.sin(a), ny = q.getY(i + k), nz = q.getZ(i + k);
      q.setXYZ(i + k, q.getX(i + k), ny * c - nz * s, ny * s + nz * c);
    }
  }
  return n;
}
/** Ring or tube along x */
export const tubeX = (ri: number, ro: number, len: number, x = 0, y = 0, z = 0, seg = 72): Geo =>
  latheX([[-len / 2, ro], [len / 2, ro], [len / 2, ri], [-len / 2, ri]], seg, x, y, z);

/** Prism from a closed outline in the (z, y) plane, along x. Holes in the same plane. */
export function prismX(outline: [number, number][], len: number, x = 0, holes: [number, number][][] = []): Geo {
  const s = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-z, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(-z, y))));
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(Math.PI / 2).translate(x, 0, 0);
}
/** Prism from an outline in the (x, y) plane, along z */
export function prismZ(outline: [number, number][], len: number, z = 0): Geo {
  return new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth: len, bevelEnabled: false }).translate(0, 0, z - len / 2);
}
export const circlePts = (r: number, z = 0, y = 0, n = 48): [number, number][] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [z + r * Math.cos(a), y + r * Math.sin(a)]; });
/** Arc segment (part of a ring) along x. Angles from the bottom, positive to +z. */
export function arcX(ri: number, ro: number, a0: number, a1: number, len: number, x = 0, y = 0, z = 0, n = 32): Geo {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push([ro * Math.sin(a), -ro * Math.cos(a)]); }
  for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; pts.push([ri * Math.sin(a), -ri * Math.cos(a)]); }
  return at(prismX(pts, len, 0), x, y, z);
}
/** Convex outline around several circles: used for the gear guard. */
export function hullOfCircles(circles: [number, number, number][], n = 72): [number, number][] {
  const p: [number, number][] = [];
  for (const [z, y, r] of circles) p.push(...circlePts(r, z, y, n));
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => { const h: [number, number][] = []; for (const q of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
export const pipe = (pts: V3[], r: number, seg = 48, radial = 10): Geo =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.08), seg, r, radial);
export function bar(a: V3, b: V3, r: number, seg = 8): Geo {
  const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va);
  const g = new THREE.CylinderGeometry(r, r, d.length(), seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  return at(g, ...va.addScaledVector(d, 0.5).toArray());
}
/** I-beam or duct between two points with a square section */
export function beam(a: V3, b: V3, w: number, h = w): Geo {
  const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), len = d.length();
  const g = new THREE.BoxGeometry(len, h, w);
  const m = new THREE.Matrix4(), x = d.clone().normalize(), up = Math.abs(x.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const z = x.clone().cross(up).normalize(), y = z.clone().cross(x);
  return at(g.applyMatrix4(m.makeBasis(x, y, z)), ...va.addScaledVector(d, 0.5).toArray());
}
/** Copies around the x axis. The input sits at 12 o'clock. */
export const around = (n: number, make: (i: number) => Geo, start = 0): Geo[] => Array.from({ length: n }, (_, i) => make(i).rotateX(start + (i * 2 * Math.PI) / n));

/** Involute gear (or a segment of it) around x, centred on x = 0. twist in rad over the width gives helical teeth. */
export function gear(spec: ToothSpec, width: number, bore: number, o: { twist?: number; from?: number; to?: number; broken?: number } = {}): Geo {
  const z = spec.teeth, from = o.from ?? 0, to = o.to ?? z, full = from === 0 && to === z;
  let pts = gearOutline(spec, from, to);
  if (o.broken !== undefined) {
    // a broken tooth ends just above the root
    const per = pts.length / (to - from), root = (spec.module * z) / 2 - spec.module * 0.75;
    pts = pts.map(([x, y], i) => { const r = Math.hypot(x, y); return Math.floor(i / per) === o.broken && r > root ? [(x * root) / r, (y * root) / r] : [x, y]; });
  }
  if (!full) {
    const a0 = (2 * Math.PI * (from - 0.5)) / z, a1 = (2 * Math.PI * (to - 0.5)) / z, n = 60, root = (spec.module * z) / 2 - 1.25 * spec.module;
    pts.unshift([root * Math.cos(a0), root * Math.sin(a0)]); pts.push([root * Math.cos(a1), root * Math.sin(a1)]);
    for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; pts.push([bore * Math.cos(a), bore * Math.sin(a)]); }
  }
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  if (full && bore > 0) s.holes.push(new THREE.Path().absarc(0, 0, bore, 0, Math.PI * 2, true));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, steps: o.twist ? 6 : 1, curveSegments: 40 }).translate(0, 0, -width / 2);
  if (o.twist) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = (o.twist * p.getZ(i)) / width, c = Math.cos(a), sn = Math.sin(a), x = p.getX(i), y = p.getY(i);
      p.setXY(i, x * c - y * sn, x * sn + y * c);
    }
    g.computeVertexNormals();
  }
  return g.rotateY(Math.PI / 2);
}

/** Blurred teeth of a gear with pitch radius r and module m: solid up to the root, half visible up to the tip. */
export function blurredGear(b: Builder, r: number, m: number, w: number, bore: number, x = 0, band?: number) {
  b.ring('gear', 1, tubeX(bore, r - 0.9 * m, w, x, 0, 0, 128), band); b.ring('gear', 0.5, tubeX(r - 0.9 * m, r + 0.9 * m, w, x, 0, 0, 128), band);
}
/** Orange mark at 12 o'clock on the end face of a gear, coupling or fan. All marks of one shaft point the same way, so everybody can see that they turn together. */
export const shaftMark = (r0: number, r1: number, t: number, x: number, w = 0.02): Geo => box(t, r1 - r0, w, x, (r0 + r1) / 2, 0);

/** Spherical roller bearing around x: rings and two rows of barrel rollers */
export function rollerBearing(ri: number, ro: number, w: number, x = 0, y = 0, z = 0) {
  const t = (ro - ri) * 0.22, rm = (ri + ro) / 2, rr = (ro - ri) / 2 - t * 0.92, n = rollerCount(ri, ro);
  const roller = () => latheX([[-w * 0.2, rr * 0.8], [-w * 0.1, rr], [w * 0.1, rr], [w * 0.2, rr * 0.8], [w * 0.2, 0.001], [-w * 0.2, 0.001]], 12);
  return {
    outer: tubeX(ro - t, ro, w, x, y, z, 48), inner: tubeX(ri, ri + t, w, x, y, z, 48),
    /** centred on the axis: put into the cage group */
    rollers: [-1, 1].flatMap((s) => around(n, () => roller().translate(x + s * w * 0.24, rm, 0), s > 0 ? Math.PI / n : 0)),
  };
}
export const boltGeo = (r: number) => new THREE.CylinderGeometry(r, r, r * 1.3, 6).translate(0, r * 0.65, 0);
const UP = new THREE.Vector3(0, 1, 0);
export function boltAt(p: V3, dir: V3): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...dir).normalize()), new THREE.Vector3(1, 1, 1));
}
/** Bolt circle around the x axis, heads pointing along sx */
export const boltCircle = (n: number, r: number, x: number, sx: 1 | -1, y = 0, z = 0, start = 0): THREE.Matrix4[] =>
  Array.from({ length: n }, (_, i) => { const a = start + (i / n) * 2 * Math.PI; return boltAt([x, y + r * Math.cos(a), z + r * Math.sin(a)], [sx, 0, 0]); });

type Turn = { shaft: string; swept: boolean; soft: number } | null;
/** Collects shapes and merges them per component, material and explode direction. */
export class Builder {
  private bags = new Map<string, { group: THREE.Object3D; part: PartId | null; kind: MatKind; band?: number; move: V3; geos: Geo[]; turn: Turn }>();
  private part: PartId | null = null; private group: THREE.Object3D; private move: V3 = [0, 0, 0]; private turn: Turn = null;
  readonly root = new THREE.Group();
  readonly groups: Record<string, THREE.Group> = {};
  constructor(readonly mats: MaterialLibrary) { this.group = this.root; }

  /** Rotating or moving sub-assembly */
  makeGroup(name: string, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.name = name; this.groups[name] = g; this.root.add(g); return g; }
  /**
   * Teeth, holes, bolts or blades of a fast shaft. They exist twice: sharp, and blurred as a smooth ring.
   * poseMachine() shows the right one, see sim/display.ts.
   */
  turning(shaft: string, sharp: () => void, swept: () => void) {
    this.turn = { shaft, swept: false, soft: 1 }; sharp(); this.turn = { shaft, swept: true, soft: 1 }; swept(); this.turn = null; return this;
  }
  /** Blurred ring. soft = how solid it looks: teeth fill about half of their ring, thin blades much less. */
  ring(kind: MatKind, soft: number, geo: Geo, band?: number) { this.turn!.soft = soft; this.band(kind, band, geo); this.turn!.soft = 1; return this; }
  /** All following shapes belong to this component. move = shift in the exploded view (m). */
  on(part: PartId | null, group: THREE.Object3D = this.root, move: V3 = [0, 0, 0]) { this.part = part; this.group = group; this.move = move; return this; }
  add(kind: MatKind, ...geos: Geo[]) { return this.band(kind, undefined, ...geos); }
  band(kind: MatKind, band: number | undefined, ...geos: Geo[]) {
    const key = `${this.group.uuid}|${this.part}|${kind}|${band ?? ''}|${this.move}|${this.turn ? `${this.turn.shaft},${this.turn.swept},${this.turn.soft}` : ''}`;
    let b = this.bags.get(key);
    if (!b) this.bags.set(key, (b = { group: this.group, part: this.part, kind, band, move: this.move, geos: [], turn: this.turn && { ...this.turn } }));
    b.geos.push(...geos); return this;
  }
  /** Moves all shapes and instances of a component that were built around x = 0. */
  shiftPart(part: string, x: number) {
    for (const b of this.bags.values()) if (b.part === part) for (const g of b.geos) g.translate(x, 0, 0);
    this.root.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh && o.userData.part === part) { const m = o as THREE.InstancedMesh, t = new THREE.Matrix4(); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, t); t.elements[12] += x; m.setMatrixAt(i, t); } m.computeBoundingSphere(); } });
  }
  /** Many equal small parts in one draw call */
  inst(kind: MatKind, geo: Geo, matrices: THREE.Matrix4[]) {
    const m = new THREE.InstancedMesh(geo, this.mats.get(this.part, kind), matrices.length);
    matrices.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere();
    this.tag(m, this.part, this.move, this.turn); this.group.add(m); return this;
  }
  private tag(m: THREE.Mesh, part: PartId | null, move: V3, turn: Turn) {
    m.castShadow = m.receiveShadow = true; m.userData = { part, move: move.some(Boolean) ? new THREE.Vector3(...move) : null };
    if (turn) { m.userData.shaft = turn.shaft; m.userData.swept = turn.swept; m.visible = !turn.swept; }
  }
  finish() {
    for (const b of this.bags.values()) {
      const clean = b.geos.map((g) => {
        const n = g.index ? g.toNonIndexed() : g;
        for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a);
        if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
        return n;
      });
      const geo = clean.length > 1 ? mergeGeometries(clean)! : clean[0];
      const mesh = new THREE.Mesh(geo, this.mats.get(b.part, b.kind, b.band, b.turn?.soft));
      this.tag(mesh, b.part, b.move, b.turn); b.group.add(mesh);
      // outlines that stay visible when a cover becomes transparent
      if (b.part && COVERS.has(b.part)) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), new THREE.LineBasicMaterial({ color: '#a9bcc6', transparent: true, opacity: 0.5, depthWrite: false }));
        e.visible = false; e.renderOrder = 5; e.userData = { edgeOf: b.part, move: mesh.userData.move }; e.raycast = () => {}; b.group.add(e);
      }
    }
    this.bags.clear();
    return this.root;
  }
}
export function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => { const m = c as THREE.Mesh; m.geometry?.dispose(); if ((c as THREE.LineSegments).isLineSegments) ((c as THREE.LineSegments).material as THREE.Material).dispose(); if ((c as THREE.InstancedMesh).isInstancedMesh) (c as THREE.InstancedMesh).dispose(); });
}
export function uvScale(g: Geo, u: number, v: number): Geo { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; }
