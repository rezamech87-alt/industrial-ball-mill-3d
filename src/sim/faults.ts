import type { Config } from '../config/types';
import { isClosed, isTwoChamber, isWet } from '../config/defaults';
import { l, type L } from '../i18n';

export const FAULT_IDS = [
  'overfilled', 'underfilled', 'lowBalls', 'wrongGrading', 'diaphragmBlocked', 'diaphragmBroken', 'wornLiners', 'looseLiner',
  'misalignment', 'runout', 'pitting', 'scuffing', 'brokenTooth', 'blockedNozzle', 'looseJoint', 'pinionBearing', 'gearboxTooth', 'gearboxBearing',
  'hotBearing', 'lostOilFilm', 'frozenCharge', 'unequalLoad', 'cementHot', 'highCirculation',
] as const;
export type FaultId = (typeof FAULT_IDS)[number];

/** Everything a fault can change in the simulation. Neutral values = healthy machine. */
export interface FaultFx {
  feed: number; ballMass: number; grind: number; torque: number; lift: number;
  flow1: number; flow2: number; dp: number; ballLeak: number;
  soundAdd: number; soundBang: number;
  runout: number; misalign: number; mesh: number; sideband: number; toothImpact: number; pinionShaft: number; looseness: number;
  pinionBearing: number; gearboxMesh: number; gearboxBearing: number; noise: number;
  spray: number; pinionHeat: number; pinionTilt: number; nozzleBlocked: number;
  oilPressure: number; bearingHeat: number; gearboxHeat: number; pinionBearingHeat: number;
  frozen: boolean; loadShare: number; ventilation: number; water: number; separator: number;
}
export const NEUTRAL: FaultFx = {
  feed: 1, ballMass: 1, grind: 1, torque: 1, lift: 1, flow1: 1, flow2: 1, dp: 1, ballLeak: 0, soundAdd: 0, soundBang: 0,
  runout: 0, misalign: 0, mesh: 0, sideband: 0, toothImpact: 0, pinionShaft: 0, looseness: 0, pinionBearing: 0, gearboxMesh: 0, gearboxBearing: 0, noise: 0,
  spray: 1, pinionHeat: 0, pinionTilt: 0, nozzleBlocked: 0, oilPressure: 1, bearingHeat: 0, gearboxHeat: 0, pinionBearingHeat: 0,
  frozen: false, loadShare: 0.5, ventilation: 1, water: 1, separator: 1,
};

/** Effect of a fault at a severity 0..1 (all numbers are illustrative). */
export function faultEffects(id: FaultId | null, x: number): FaultFx {
  const f = { ...NEUTRAL };
  if (!id || x <= 0) return f;
  switch (id) {
    case 'overfilled': f.feed = 1 + 0.6 * x; f.flow1 = 1 - 0.3 * x; f.flow2 = 1 - 0.35 * x; break;
    case 'underfilled': f.feed = 1 - 0.75 * x; f.soundAdd = 8 * x; f.soundBang = 0.4 * x; break;
    case 'lowBalls': f.ballMass = 1 - 0.35 * x; f.grind = 1 - 0.05 * x; break;
    case 'wrongGrading': f.grind = 1 - 0.3 * x; f.soundAdd = -6 * x; break;
    case 'diaphragmBlocked': f.flow1 = 1 - 0.72 * x; f.dp = 1 + 2.2 * x; f.ventilation = 1 - 0.45 * x; f.grind = 1 - 0.1 * x; break;
    case 'diaphragmBroken': f.ballLeak = x; f.grind = 1 - 0.25 * x; f.flow1 = 1 + 0.5 * x; f.soundBang = 0.3 * x; f.soundAdd = 5 * x; break;
    case 'wornLiners': f.lift = 1 - 0.75 * x; f.torque = 1 - 0.09 * x; f.grind = 1 - 0.12 * x; f.soundAdd = -7 * x; break;
    case 'looseLiner': f.soundBang = x; f.soundAdd = 6 * x; f.noise = 0.5 * x; break;
    case 'misalignment': f.misalign = x; f.pinionTilt = 26 * x; f.mesh = 1.6 * x; f.sideband = 0.5 * x; f.pinionHeat = 5 * x; break;
    case 'runout': f.runout = x; f.mesh = 0.8 * x; f.sideband = 0.6 * x; break;
    case 'pitting': f.mesh = 1.4 * x; f.sideband = 1.1 * x; f.noise = 0.5 * x; f.pinionHeat = 4 * x; break;
    case 'scuffing': f.mesh = 1.8 * x; f.noise = 1 * x; f.pinionHeat = 24 * x; break;
    case 'brokenTooth': f.toothImpact = x; f.sideband = 1.4 * x; f.mesh = 0.7 * x; f.noise = 0.4 * x; break;
    case 'blockedNozzle': f.nozzleBlocked = x; f.pinionHeat = 3 * x; f.mesh = 0.4 * x; f.spray = 1 - 0.25 * x; break;
    case 'looseJoint': f.looseness = x; f.mesh = 0.7 * x; f.soundBang = 0.25 * x; break;
    case 'pinionBearing': f.pinionBearing = x; f.pinionBearingHeat = 34 * x; f.noise = 0.4 * x; break;
    case 'gearboxTooth': f.gearboxMesh = x; f.gearboxHeat = 9 * x; break;
    case 'gearboxBearing': f.gearboxBearing = x; f.gearboxHeat = 17 * x; f.noise = 0.3 * x; break;
    case 'hotBearing': f.bearingHeat = 42 * x; break;
    case 'lostOilFilm': f.oilPressure = 1 - 0.8 * x; f.bearingHeat = 26 * x; break;
    case 'frozenCharge': f.frozen = x > 0.2; break;
    case 'unequalLoad': f.loadShare = 0.5 + 0.2 * x; f.mesh = 0.6 * x; f.pinionHeat = 4 * x; break;
    case 'cementHot': f.water = 1 - x; f.ventilation = 1 - 0.55 * x; break;
    case 'highCirculation': f.separator = 1 - 0.5 * x; break;
  }
  return f;
}

/** A fault can only be shown if the machine has the part. */
export function faultUnavailable(id: FaultId, c: Config): L | null {
  const geared = c.drive === 'single' || c.drive === 'dual';
  if (['misalignment', 'runout', 'pitting', 'scuffing', 'brokenTooth', 'blockedNozzle', 'looseJoint', 'pinionBearing'].includes(id) && !geared)
    return l('This drive has no girth gear.', 'Dieser Antrieb hat keinen Zahnkranz.');
  if ((id === 'gearboxTooth' || id === 'gearboxBearing') && c.drive === 'gearless') return l('A gearless drive has no gearbox.', 'Ein getriebeloser Antrieb hat kein Getriebe.');
  if (id === 'unequalLoad' && c.drive !== 'dual') return l('Only for the dual pinion drive.', 'Nur beim Doppelritzelantrieb.');
  if ((id === 'diaphragmBlocked' || id === 'diaphragmBroken') && c.millType === 'C') return l('An overflow mill has no diaphragm.', 'Eine Überlaufmühle hat keine Trennwand.');
  if (id === 'highCirculation' && !isClosed(c.millType)) return l('Only for closed circuit.', 'Nur beim geschlossenen Kreislauf.');
  if (id === 'cementHot' && isWet(c.millType)) return l('Only for dry cement mills.', 'Nur bei trockenen Zementmühlen.');
  if (id === 'wrongGrading' && !isTwoChamber(c.millType)) return null;
  return null;
}
