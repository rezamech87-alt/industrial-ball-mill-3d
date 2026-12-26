import type { Config, MaterialId, MillType } from './types';
import { l, type L } from '../i18n';

export const DEFAULT_CONFIG: Config = {
  millType: 'A', drive: 'single', motor: 'slipring', support: 'trunnion', material: 'opc',
  D: 4.4, L1: 4.0, L2: 9.5, J: 0.28, bulkDensity: 4.5,
  motorRpm: 990, motorKW: 4500,
  z1: 20, z2: 47, z3: 25, z4: 64, girthTeeth: 265, pinionTeeth: 24, module: 25, faceWidth: 750, pressureAngle: 20,
  etaGirth: 0.985, etaGearbox: 0.985, girthDesign: 'two', girthMake: 'cast',
  Wi: 15, F80: 10000, P80: 35, correction: 1.3, K: 350, density: 3.15,
  sieveA: 55, sieveF: 95, sieveG: 35,
  airVelocity: 1.2, waterHeat: 800, evaporationHeat: 2600, ballWear: 40,
  emptyMass: 290, materialMass: 30, bearingD: 2.2, bearingW: 0.9, linerWear: 0,
  grading1: { 90: 25, 80: 35, 70: 25, 60: 15 },
  grading2: { 50: 10, 40: 15, 30: 30, 25: 25, 20: 20 },
};

/** Illustrative material values. Real values need a laboratory test. */
export const MATERIALS: Record<MaterialId, { name: L; Wi: number; density: number; F80: number; P80: number; color: string; wear: number; wet: boolean }> = {
  opc: { name: l('Portland cement (clinker + gypsum)', 'Portlandzement (Klinker + Gips)'), Wi: 15, density: 3.15, F80: 10000, P80: 35, color: '#a79f92', wear: 40, wet: false },
  slag: { name: l('Blast furnace slag cement', 'Hüttensandzement'), Wi: 19, density: 2.95, F80: 6000, P80: 32, color: '#c4bda6', wear: 60, wet: false },
  limestone: { name: l('Limestone cement', 'Kalksteinzement'), Wi: 13, density: 3.0, F80: 10000, P80: 30, color: '#bdb6aa', wear: 35, wet: false },
  copper: { name: l('Copper ore (wet)', 'Kupfererz (nass)'), Wi: 13.5, density: 2.8, F80: 2500, P80: 120, color: '#7c6f60', wear: 600, wet: true },
  iron: { name: l('Iron ore (wet)', 'Eisenerz (nass)'), Wi: 11, density: 4.2, F80: 2500, P80: 90, color: '#6d4a40', wear: 700, wet: true },
};

export const isWet = (t: MillType) => t === 'C' || t === 'D';
export const isTwoChamber = (t: MillType) => t === 'A' || t === 'B';
export const isClosed = (t: MillType) => t === 'A';

/** Values that change with the mill type. Everything else stays as the user has set it. */
export function presetForMill(type: MillType, c: Config): Config {
  const base = { ...c, millType: type };
  if (isTwoChamber(type)) {
    const dry = isWet(c.millType);
    return {
      ...base,
      ...(dry ? { material: 'opc' as const, Wi: 15, density: 3.15, F80: 10000, P80: 35, L1: 4, L2: 9.5, J: 0.28, ballWear: 40, K: 350, materialMass: 30, emptyMass: 290, waterHeat: 800, grading1: DEFAULT_CONFIG.grading1 } : {}),
      correction: type === 'B' ? 1.56 : 1.3,
      // less material passes in open circuit, so each tonne takes more heat and needs more cooling water
      waterHeat: type === 'B' ? 1200 : 800,
      grading2: Object.keys(c.grading2).length ? c.grading2 : DEFAULT_CONFIG.grading2,
    };
  }
  const total = isTwoChamber(c.millType) ? 7.2 : c.L1;
  return {
    ...base,
    drive: c.drive === 'central' ? 'single' : c.drive,
    ...(isTwoChamber(c.millType) ? { material: 'copper' as const, Wi: 13.5, density: 2.8, F80: 2500, P80: 120, ballWear: 600, waterHeat: 0, grading1: { 80: 40, 65: 35, 50: 25 } } : {}),
    correction: 1, L1: total, L2: 0, J: isTwoChamber(c.millType) ? 0.33 : c.J, materialMass: isTwoChamber(c.millType) ? 40 : c.materialMass,
    emptyMass: isTwoChamber(c.millType) ? 210 : c.emptyMass, K: 350,
  };
}
