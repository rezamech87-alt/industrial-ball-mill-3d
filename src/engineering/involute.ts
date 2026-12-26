/**
 * Real involute tooth shape and tooth meshing (reused from the rotary kiln drive simulator).
 * Angles are counter-clockwise in the plane of the gear. Tooth 0 is centred on angle 0.
 */
export interface ToothSpec {
  teeth: number;
  module: number;
  pressureAngleDeg?: number;
  /** circumferential play taken from this gear, same unit as module */
  backlash?: number;
  flankPoints?: number;
}
export const inv = (a: number) => Math.tan(a) - a;

export function gearRadii(module: number, teeth: number, pressureAngleDeg = 20) {
  const pitch = (module * teeth) / 2;
  return { pitch, base: pitch * Math.cos((pressureAngleDeg * Math.PI) / 180), tip: pitch + module, root: pitch - 1.25 * module };
}

/** Outline points of the teeth from..to (exclusive). A full gear is from 0 to z. */
export function gearOutline(spec: ToothSpec, from = 0, to = spec.teeth): [number, number][] {
  const { teeth: z, module: m, pressureAngleDeg = 20, backlash = 0, flankPoints = 5 } = spec;
  const alpha = (pressureAngleDeg * Math.PI) / 180;
  const r = gearRadii(m, z, pressureAngleDeg);
  const half = Math.PI / (2 * z) - backlash / (2 * r.pitch);
  const halfAt = (radius: number) => half + inv(alpha) - inv(Math.acos(Math.min(1, r.base / Math.max(radius, r.base))));
  const start = Math.max(r.base, r.root);
  const flank: [number, number][] = [];
  if (r.root < r.base) flank.push([r.root, halfAt(r.base)]);
  for (let i = 0; i < flankPoints; i++) {
    const radius = start + ((r.tip - start) * i) / (flankPoints - 1);
    flank.push([radius, halfAt(radius)]);
  }
  const pts: [number, number][] = [];
  for (let t = from; t < to; t++) {
    const c = (2 * Math.PI * t) / z;
    for (const [q, h] of flank) pts.push([q * Math.cos(c - h), q * Math.sin(c - h)]);
    for (const [q, h] of [...flank].reverse()) pts.push([q * Math.cos(c + h), q * Math.sin(c + h)]);
  }
  return pts;
}
/** Half tooth angle at a radius: used to test that teeth never overlap. */
export function halfToothAngle(spec: ToothSpec, radius: number): number {
  const { teeth: z, module: m, pressureAngleDeg = 20, backlash = 0 } = spec;
  const alpha = (pressureAngleDeg * Math.PI) / 180, r = gearRadii(m, z, pressureAngleDeg);
  return Math.PI / (2 * z) - backlash / (2 * r.pitch) + inv(alpha) - inv(Math.acos(Math.min(1, r.base / Math.max(radius, r.base))));
}

/**
 * Rotation angle of gear 2 so that its teeth sit in the gaps of gear 1 (external mesh).
 * phi1: rotation of gear 1. direction: angle of the line from centre 1 to centre 2.
 */
export const meshAngle = (phi1: number, direction: number, z1: number, z2: number) =>
  direction + Math.PI + Math.PI / z2 + (z1 / z2) * (direction - phi1);
