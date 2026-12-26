/** Input checks shared by all calculators: a wrong input must fail loudly, never become NaN on screen. */
export class InputError extends Error {}

export function num(name: string, v: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new InputError(`${name} must be a finite number`);
  return v;
}
export function positive(name: string, v: number): number {
  if (num(name, v) <= 0) throw new InputError(`${name} must be greater than zero`);
  return v;
}
export function inRange(name: string, v: number, min: number, max: number): number {
  if (num(name, v) < min || v > max) throw new InputError(`${name} must be between ${min} and ${max}`);
  return v;
}
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const G = 9.81;
export const rad = (deg: number) => (deg * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;
