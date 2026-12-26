import type { Design } from '../config/design';
import type { Config } from '../config/types';
import { G } from '../engineering/guard';
import type { FaultFx } from './faults';

/** Fictional vibration signals for the condition monitoring page. Not a real diagnosis. */
export type LineKind = 'shaft' | 'girth' | 'gearbox' | 'sideband' | 'bearing' | 'impact';
export interface Line { f: number; a: number; kind: LineKind; phase?: number }
export const FS = 1024;
export const N = 2048;

/** Outer ring defect frequency of an illustrative bearing (18 rollers, d/D = 0.17). */
export const bpfo = (hz: number) => (18 / 2) * hz * (1 - 0.17);

export interface Marks { pinion: number; girth: number; mesh1: number; mesh2: number; motor: number; mill: number }
export function marks(c: Config, d: Design, speed: number): Marks {
  const g = c.drive === 'gearless' ? 0 : speed;
  const k = d.geared ? g : 0;
  return {
    mill: (d.millRpm / 60) * speed, pinion: (d.pinionRpm / 60) * k, girth: d.girthMeshHz * k,
    // central drive: two planetary meshes = carrier speed x ring teeth
    mesh1: d.geared ? d.mesh1Hz * g : (d.millRpm / 60) * (1 + 119 / 19) * 139 * g, mesh2: d.geared ? d.mesh2Hz * g : (d.millRpm / 60) * 119 * g,
    motor: (c.motorRpm / 60) * g,
  };
}

/** Lines in mm/s (peak) for the present speed (0..1.4 of nominal), load (0..1.5) and fault. */
export function vibrationLines(c: Config, d: Design, fx: FaultFx, speed: number, load: number): Line[] {
  if (speed < 0.02) return [];
  const m = marks(c, d, speed), out: Line[] = [];
  const add = (f: number, a: number, kind: LineKind, phase?: number) => { if (a > 1e-3 && f > 0.05 && f < FS / 2) out.push({ f, a, kind, phase }); };
  const k = 0.3 + 0.7 * load;
  if (d.geared) {
    add(m.pinion, 0.35 * k + 1.1 * fx.misalign + 0.8 * fx.pinionShaft + 0.9 * fx.looseness, 'shaft');
    add(2 * m.pinion, 0.12 * k + 1.7 * fx.misalign + 0.4 * fx.looseness, 'shaft');
    const g = 1.15 * k * (1 + fx.mesh);
    [1, 0.45, 0.2].forEach((h, i) => add((i + 1) * m.girth, g * h, 'girth'));
    for (const s of [-1, 1]) {
      for (let i = 1; i <= 3; i++) add(m.girth + s * i * m.pinion, (0.06 + 1.1 * fx.sideband) / i * k, 'sideband');
      // runout and a loose joint modulate the mesh with the mill rotation
      for (let i = 1; i <= 2; i++) add(m.girth + s * i * m.mill * (fx.looseness ? 2 : 1), (0.9 * (fx.runout + fx.looseness)) / i * k, 'sideband');
    }
    if (fx.runout) add(m.mill, 1.9 * fx.runout, 'shaft');
    // a broken tooth hits once per pinion turn: many equal harmonics in phase
    if (fx.toothImpact) for (let i = 1; i <= 40; i++) add(i * m.pinion, 0.62 * fx.toothImpact * k * (1 - i / 60), 'impact', Math.PI / 2);
    if (fx.pinionBearing) for (let i = 1; i <= 5; i++) {
      const b = bpfo(m.pinion) * i;
      add(b, (2.4 * fx.pinionBearing) / Math.sqrt(i), 'bearing'); add(b - m.pinion, 0.5 * fx.pinionBearing, 'sideband'); add(b + m.pinion, 0.5 * fx.pinionBearing, 'sideband');
    }
  } else add(m.mill, 0.12 * k, 'shaft');
  if (c.drive !== 'gearless') {
    const q = 1 + 4 * fx.gearboxMesh;
    add(m.mesh1, 0.32 * k * q, 'gearbox'); add(m.mesh2, 0.42 * k * (1 + 1.5 * fx.gearboxMesh), 'gearbox');
    add(m.motor, 0.28, 'shaft');
    if (fx.gearboxMesh) for (const s of [-1, 1]) for (let i = 1; i <= 3; i++) add(m.mesh1 + s * i * m.motor, (1.1 * fx.gearboxMesh) / i, 'sideband');
    if (fx.gearboxBearing) for (let i = 1; i <= 3; i++) add(bpfo(m.motor) * i, (2.6 * fx.gearboxBearing) / i, 'bearing');
  }
  return out;
}
export const noiseLevel = (fx: FaultFx, load: number) => 0.18 * (0.3 + load) + 1.1 * fx.noise;
/** Overall value in mm/s RMS. */
export const overallRms = (lines: Line[], noise: number) => (lines.length ? Math.sqrt(lines.reduce((s, x) => s + (x.a * x.a) / 2, 0) + noise * noise) : 0);

/** Small repeatable random generator (0..1). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function synthesise(lines: Line[], noise: number, seed = 7): Float64Array {
  const x = new Float64Array(N), r = rng(seed);
  for (const ln of lines) {
    const w = (2 * Math.PI * ln.f) / FS, p = ln.phase ?? r() * 6.283;
    for (let i = 0; i < N; i++) x[i] += ln.a * Math.sin(w * i + p);
  }
  if (lines.length) for (let i = 0; i < N; i++) x[i] += noise * 1.73 * (2 * r() - 1);
  return x;
}
/** Radix-2 FFT with Hann window. Returns peak amplitudes for 0..FS/2. */
export function spectrum(x: Float64Array): Float64Array {
  const n = x.length, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    re[j] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    let m = n >> 1; while (m >= 1 && j & m) { j ^= m; m >>= 1; } j |= m;
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2;
      const tr = re[q] * c - im[q] * s, ti = re[q] * s + im[q] * c;
      re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
    }
  }
  const out = new Float64Array(n / 2);
  for (let i = 1; i < n / 2; i++) out[i] = (4 * Math.hypot(re[i], im[i])) / n;
  return out;
}
export { G };
