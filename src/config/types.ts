export type MillType = 'A' | 'B' | 'C' | 'D';
export type DriveType = 'single' | 'dual' | 'central' | 'gearless';
export type MotorType = 'slipring' | 'vfd';
export type SupportType = 'trunnion' | 'slideshoe';
export type GearDesign = 'one' | 'two' | 'four';
export type GearMake = 'cast' | 'fabricated';
export type MaterialId = 'opc' | 'slag' | 'limestone' | 'copper' | 'iron';

export interface Config {
  millType: MillType;
  drive: DriveType;
  motor: MotorType;
  support: SupportType;
  material: MaterialId;
  /** internal diameter inside the liners, m */
  D: number;
  /** effective length of chamber 1 and 2, m (chamber 2 = 0 for single-chamber mills) */
  L1: number;
  L2: number;
  /** filling degree 0..1 */
  J: number;
  /** ball bulk density t/m³ */
  bulkDensity: number;
  motorRpm: number;
  motorKW: number;
  z1: number; z2: number; z3: number; z4: number;
  girthTeeth: number; pinionTeeth: number;
  /** mm */
  module: number; faceWidth: number;
  pressureAngle: number;
  etaGirth: number; etaGearbox: number;
  girthDesign: GearDesign; girthMake: GearMake;
  /** kWh/t, µm, µm, - */
  Wi: number; F80: number; P80: number; correction: number;
  /** Bond ball size: K factor and density in g/cm³ */
  K: number; density: number;
  /** sieve values in % passing */
  sieveA: number; sieveF: number; sieveG: number;
  airVelocity: number;
  waterHeat: number; evaporationHeat: number;
  ballWear: number;
  emptyMass: number; materialMass: number;
  bearingD: number; bearingW: number;
  /** 0 = new, 1 = worn out */
  linerWear: number;
  /** ball grading in mass % per chamber, by ball diameter in mm */
  grading1: Record<string, number>;
  grading2: Record<string, number>;
}
