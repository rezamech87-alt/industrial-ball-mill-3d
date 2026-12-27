import type { Config } from '../config/types';
import { deriveDesign } from '../config/design';
import { PLANETARY } from '../engineering/drive';
import { planetaryAngles, trainAngles } from './kinematics';

/**
 * What the eye sees on the screen.
 * A screen shows single pictures. If a part with n equal teeth, holes or blades turns too far between two pictures,
 * the eye connects each tooth with the wrong neighbour. The part then seems to turn slower, faster or backwards.
 * Parts with different n on ONE shaft then seem to have different speeds, although their angle is the same.
 * So every shaft is drawn sharp only while its true movement can be seen. If not, its teeth, holes and blades are drawn blurred.
 */
const TAU = 2 * Math.PI;
/** Slow motion of the picture on a normal screen */
export const SLOW_VIEW = 40;
export const SEPARATOR_RPM = 160, FAN_RPM = 720, CAGE = 0.42;
/** Rotor bars and fan blades of the main motor, coupling holes, bolts and clutch claws */
export const ROTOR_BARS = 20, MOTOR_FAN = 9, HS_BUFFERS = 10, LS_BOLTS = 16, CLAWS = 8, SEPARATOR_BLADES = 40, FAN_BLADES = 10, POLES = 60;
/** Part of one pitch that a part may move between two pictures. 0.5 is the limit of the eye. */
const SHARP_AGAIN = 0.3, BLUR_FROM = 0.4;

/** Barrel rollers in one row of a bearing with inner radius ri and outer radius ro */
export const rollerCount = (ri: number, ro: number) => { const rr = (ro - ri) / 2 - (ro - ri) * 0.22 * 0.92; return Math.floor((Math.PI * (ri + ro)) / (rr * 2.25)); };
/** Inner and outer radius of the gearbox bearings (slow, middle, fast shaft) for size factor 1, and of the pinion bearing for pinion radius 1 */
export const BEARINGS = { pinionCage: [0.44, 0.95], slowCage: [0.14, 0.25], midCage: [0.092, 0.185], fastCage: [0.066, 0.135] } as const;

/** Movement that the eye sees when a part with n equal features turns by "step" (rad) between two pictures. */
export function apparentStep(step: number, n: number) {
  const pitch = TAU / n;
  return step - pitch * Math.round(step / pitch);
}
/** Must this shaft be drawn blurred? The two limits differ, so that the picture does not flicker between both. */
export const blurred = (now: boolean, step: number, features: readonly number[]) => (Math.abs(step) * Math.max(...features)) / TAU > (now ? SHARP_AGAIN : BLUR_FROM);

/** Speed of every shaft divided by the nominal mill speed. All come from the same functions that move the 3D model. */
export function shaftSpeeds(c: Config): Record<string, number> {
  const nominal = deriveDesign(c).millRpm, s: Record<string, number> = { mill: 1 };
  if (c.drive === 'single' || c.drive === 'dual') {
    const a = trainAngles(0, c), b = trainAngles(1, c), d = (k: 'girth' | 'pinion' | 'inter' | 'motor') => b[k] - a[k];
    Object.assign(s, { girth: d('girth'), pinion: d('pinion'), inter: d('inter'), motor: d('motor'), pinionCage: d('pinion') * CAGE, slowCage: d('pinion') * CAGE, midCage: d('inter') * CAGE, fastCage: d('motor') * CAGE });
  } else if (c.drive === 'central') {
    const p = planetaryAngles(1); Object.assign(s, { carrier1: p.carrier1, planet1: p.planet1, planet2: p.planet2, motor: p.motor });
  } else s.poles = 1;
  if (c.millType === 'A') s.separator = SEPARATOR_RPM / nominal;
  if (c.millType === 'A' || c.millType === 'B') s.fan = FAN_RPM / nominal;
  return s;
}
/** Number of equal teeth, holes, bolts or blades on every shaft */
export function shaftFeatures(c: Config): Record<string, number[]> {
  const f: Record<string, number[]> = { mill: [48], separator: [SEPARATOR_BLADES], fan: [FAN_BLADES] };
  if (c.drive === 'single' || c.drive === 'dual') {
    Object.assign(f, { girth: [c.girthTeeth], pinion: [c.pinionTeeth, LS_BOLTS, c.z4], inter: [c.z2, c.z3], motor: [c.z1, HS_BUFFERS, MOTOR_FAN, CLAWS, ROTOR_BARS] });
    for (const [k, [ri, ro]] of Object.entries(BEARINGS)) f[k] = [rollerCount(ri, ro)];
  } else if (c.drive === 'central') Object.assign(f, { carrier1: [PLANETARY.stage2.sun], planet1: [PLANETARY.stage1.planet], planet2: [PLANETARY.stage2.planet], motor: [PLANETARY.stage1.sun, HS_BUFFERS, MOTOR_FAN, ROTOR_BARS] });
  else f.poles = [POLES];
  const s = shaftSpeeds(c); for (const k of Object.keys(f)) if (!(k in s)) delete f[k];
  return f;
}
/**
 * Slow motion factor for the picture. All shafts, the mill and the balls get the same factor, so every gear ratio stays correct.
 * 1/40 on a normal screen, 1/80 or less when the computer shows fewer pictures per second. Nothing is ever blurred.
 */
export function slowScale(c: Config, omega: number, frame: number, speeds = shaftSpeeds(c), features = shaftFeatures(c)) {
  let worst = 0; for (const [k, list] of Object.entries(features)) worst = Math.max(worst, (Math.abs(speeds[k] * omega) * frame * Math.max(...list)) / TAU);
  let k = SLOW_VIEW; while (worst / k > SHARP_AGAIN && k < 5000) k *= 2;
  return 1 / k;
}
