import { G } from '../engineering/charge';
import { chargeAngle } from '../engineering/charge';
import { clamp, smoothstep } from '../engineering/guard';

/**
 * Educational ball motion model. It is NOT a DEM simulation.
 *
 * The charge is a circular segment that is tilted by the charge angle delta. Balls circulate on closed
 * loops around a quiet core: up along the liner, down over the free surface. The loops keep the ball
 * density constant, so the speed on the surface follows from continuity. Part of the outer layer
 * leaves the liner at the detachment angle and flies on a real parabola (cataracting).
 * Above critical speed the outer layers stick to the liner (centrifuging).
 *
 * Coordinates in the cross-section: y up, z towards the rising side.
 */
export interface LoopTable {
  R: number; theta: number;
  /** core of the circulation, in the untilted segment frame */
  cy: number;
  /** outline points at equal swept area, (y, z) pairs */
  pts: Float32Array; n: number;
  /** loop turns per radian of slip between mill and charge */
  rate: number;
}

export function buildLoop(D: number, J: number, n = 256): LoopTable {
  const R = D / 2, theta = chargeAngle(J), h = R * Math.cos(theta / 2);
  // the core lies 40 % of the depth below the free surface
  const cy = -(h + 0.4 * (R - h));
  // outline: along the liner from the toe (-z) to the shoulder (+z), then back over the surface
  const raw: [number, number][] = [];
  const M = 400;
  for (let i = 0; i <= M; i++) {
    const a = -theta / 2 + (theta * i) / M;
    raw.push([-R * Math.cos(a), R * Math.sin(a)]);
  }
  const half = R * Math.sin(theta / 2);
  for (let i = 1; i < M / 2; i++) raw.push([-h, half - (2 * half * i) / (M / 2)]);
  raw.push(raw[0]);
  const area = [0];
  for (let i = 1; i < raw.length; i++) {
    const [y0, z0] = raw[i - 1], [y1, z1] = raw[i];
    area.push(area[i - 1] + 0.5 * Math.abs((y0 - cy) * z1 - (y1 - cy) * z0));
  }
  const total = area[area.length - 1];
  const pts = new Float32Array((n + 1) * 2);
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const target = (total * i) / n;
    while (k < area.length - 2 && area[k + 1] < target) k++;
    const t = clamp((target - area[k]) / Math.max(1e-12, area[k + 1] - area[k]), 0, 1);
    pts[i * 2] = raw[k][0] + (raw[k + 1][0] - raw[k][0]) * t;
    pts[i * 2 + 1] = raw[k][1] + (raw[k + 1][1] - raw[k][1]) * t;
  }
  // areal rate at the liner = 1/2 * (R * slip) * distance of the wall from the core
  const wall = R + cy;
  return { R, theta, cy, pts, n, rate: (0.5 * R * wall) / total };
}

export interface MotionState {
  /** tilt of the charge, rad */
  delta: number;
  /** mill speed, rad/s, and relative speed */
  omega: number; relSpeed: number;
  /** total loop turns since start */
  loops: number;
  /** cataract flight clock, s (runs only while the mill cascades) */
  flight: number;
  millAngle: number;
  /** 0..1: how well the liner lifts */
  lift: number;
  /** 0..1: charge is slipping, so it circulates */
  moving: number;
}
/** Share of the outer layer that cataracts. */
export const cataractShare = (relSpeed: number, lift: number) => 0.55 * smoothstep(0.6, 0.88, relSpeed) * clamp(lift, 0, 1.2);
/** Regime shown to the user. */
export type Regime = 'rest' | 'cascading' | 'cataracting' | 'centrifuging';
export function regime(relSpeed: number, moving: number, lift = 1): Regime {
  if (moving < 0.5 && relSpeed < 0.95) return 'rest';
  if (relSpeed >= 1) return 'centrifuging';
  return relSpeed * (0.9 + 0.1 * lift) >= 0.7 ? 'cataracting' : 'cascading';
}

/** Detach, fly and land for one layer radius: closed solution of the classic parabola model. */
export function flightOf(r: number, omega: number) {
  const c = (omega * omega * r) / G;
  if (c >= 1) return null;
  const alpha = Math.acos(c), v = omega * r;
  const time = (4 * v * Math.sin(alpha)) / G;
  const y0 = r * Math.cos(alpha), z0 = r * Math.sin(alpha), vy = v * Math.sin(alpha), vz = -v * Math.cos(alpha);
  const y1 = y0 + vy * time - 0.5 * G * time * time, z1 = z0 + vz * time;
  return { alpha, time, y0, z0, vy, vz, y1, z1 };
}

export interface BallSeed {
  /** loop scale 0..1 (1 = at the liner) */ s: number;
  /** start position on the loop 0..1 */ u: number;
  /** 0..1 random number that decides about cataracting */ c: number;
}

/** Position (y, z) of one ball. Writes to out to avoid garbage. */
export function ballPosition(b: BallSeed, loop: LoopTable, m: MotionState, ballR: number, out: { y: number; z: number }) {
  const cd = Math.cos(m.delta), sd = Math.sin(m.delta);
  const shrink = (loop.R - ballR) / loop.R;
  // centrifuging part: fixed to the liner
  const cen = smoothstep(0.98, 1.12, m.relSpeed * (0.9 + 0.1 * b.s));
  let y: number, z: number;
  const catart = b.s > 0.86 && m.moving > 0.5 && m.relSpeed < 1 && b.c < cataractShare(m.relSpeed, m.lift);
  const fl = catart ? flightOf(loop.R * shrink * (0.94 + 0.06 * b.c), m.omega) : null;
  if (fl) {
    const r = loop.R * shrink * (0.94 + 0.06 * b.c);
    // angle from the bottom towards the rising side
    const land = Math.atan2(fl.z1, -fl.y1), leave = Math.atan2(fl.z0, -fl.y0);
    const carry = (leave - land) / m.omega;
    const T = carry + fl.time;
    const t = (((m.flight / T + b.u) % 1) + 1) % 1 * T;
    if (t < carry) {
      const a = land + m.omega * t;
      y = -r * Math.cos(a); z = r * Math.sin(a);
    } else {
      const f = t - carry;
      y = fl.y0 + fl.vy * f - 0.5 * G * f * f; z = fl.z0 + fl.vz * f;
    }
  } else {
    const u = (((m.loops + b.u) % 1) + 1) % 1 * loop.n;
    const i = Math.floor(u), t = u - i;
    const py = loop.pts[i * 2] + (loop.pts[i * 2 + 2] - loop.pts[i * 2]) * t;
    const pz = loop.pts[i * 2 + 1] + (loop.pts[i * 2 + 3] - loop.pts[i * 2 + 1]) * t;
    const s = b.s;
    const ly = (loop.cy + s * (py - loop.cy)) * shrink, lz = s * pz * shrink;
    // tilt towards +z
    y = ly * cd + lz * sd;
    z = -ly * sd + lz * cd;
  }
  if (cen > 0) {
    const J = (loop.theta - Math.sin(loop.theta)) / (2 * Math.PI);
    const r = Math.sqrt(1 - J * (1 - b.s * b.s)) * (loop.R - ballR);
    const a = b.u * 2 * Math.PI + b.c * 1.7 + m.millAngle;
    y += (-r * Math.cos(a) - y) * cen; z += (r * Math.sin(a) - z) * cen;
  }
  out.y = y; out.z = z;
}

/** Toe, shoulder and centre of gravity of the tilted charge, angles from the bottom (rad). */
export function chargeMarks(loop: LoopTable, delta: number, centroid: number) {
  const toe = delta - loop.theta / 2, shoulder = delta + loop.theta / 2;
  const p = (a: number, r: number) => ({ y: -r * Math.cos(a), z: r * Math.sin(a) });
  return { toe: p(toe, loop.R), shoulder: p(shoulder, loop.R), cog: p(delta, centroid), toeAngle: toe, shoulderAngle: shoulder };
}
