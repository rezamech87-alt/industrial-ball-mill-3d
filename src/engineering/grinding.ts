import { InputError, inRange, num, positive } from './guard';

/** Bond energy and closed circuit (section 26). Sizes in µm. */
export function bondEnergy(Wi: number, F80: number, P80: number): number {
  positive('Wi', Wi); positive('F80', F80); positive('P80', P80);
  if (P80 >= F80) throw new InputError('P80 must be finer than F80');
  return 10 * Wi * (1 / Math.sqrt(P80) - 1 / Math.sqrt(F80));
}
export const millOutput = (pinionShaftkW: number, energy: number) => num('power', pinionShaftkW) / positive('energy', energy);

/** a = separator feed, f = fines, g = returns, all in % passing */
export function circulationFactor(a: number, f: number, g: number): number {
  inRange('a', a, 0, 100); inRange('f', f, 0, 100); inRange('g', g, 0, 100);
  if (!(g < a && a < f)) throw new InputError('The sieve values must follow g < a < f');
  return (f - g) / (a - g);
}
export const separatorEfficiency = (a: number, f: number, circulation: number) => positive('f', f) / (positive('a', a) * positive('circulation', circulation));

/** Ventilation, cooling, wear and bearings (section 27). */
export const freeArea = (D: number, J: number) => (Math.PI / 4) * positive('D', D) ** 2 * (1 - inRange('J', J, 0, 1));
/** m³/h */
export const airFlow = (area: number, velocity: number) => num('area', area) * num('velocity', velocity) * 3600;
/** kg/h */
export const waterInjection = (heatkW: number, evaporationHeat: number) => (num('heat', heatkW) / positive('evaporation heat', evaporationHeat)) * 3600;
/** kg/h */
export const ballConsumption = (gPerT: number, output: number) => (num('wear', gPerT) * num('output', output)) / 1000;
/** kN per bearing for equal bearings */
export const bearingLoad = (totalTonnes: number, bearings: number) => (num('mass', totalTonnes) * 9.81) / positive('bearings', bearings);
/** MPa from kN and m */
export const bearingPressure = (loadkN: number, d: number, width: number) => num('load', loadkN) / (positive('d', d) * positive('width', width)) / 1000;

/** Auxiliary drive: ratio to the main gearbox input and motor power at full running torque. */
export function auxiliaryDrive(p: { millRpm: number; torque: number; motorRpm: number; totalRatio: number; efficiencies: number[] }) {
  const inputRpm = positive('mill rpm', p.millRpm) * positive('ratio', p.totalRatio);
  const eta = p.efficiencies.reduce((s, e) => s * inRange('efficiency', e, 0.01, 1), 1);
  return {
    inputRpm,
    ratio: positive('motor rpm', p.motorRpm) / inputRpm,
    motorPower: (num('torque', p.torque) * p.millRpm * 2 * Math.PI) / 60 / eta,
  };
}
