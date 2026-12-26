import { inRange, num, positive, rad } from './guard';

/** Drive train and girth gear (section 25). */
export interface GearboxTeeth { z1: number; z2: number; z3: number; z4: number }
export const gearboxRatio = (t: GearboxTeeth) =>
  (positive('z2', t.z2) / positive('z1', t.z1)) * (positive('z4', t.z4) / positive('z3', t.z3));
export const girthRatio = (girth: number, pinion: number) => positive('girth gear teeth', girth) / positive('pinion teeth', pinion);
/** mm */
export const pitchDiameter = (module: number, teeth: number) => positive('module', module) * positive('teeth', teeth);
/** mm */
export const centerDistance = (module: number, a: number, b: number) => (positive('module', module) * (positive('Z1', a) + positive('Z2', b))) / 2;
/** m/s from mm and rpm */
export const pitchLineSpeed = (d: number, rpm: number) => (Math.PI * positive('d', d) * num('rpm', rpm)) / 60000;
/** kN from kNm and mm */
export const tangentialForce = (torque: number, d: number) => num('torque', torque) / (positive('d', d) / 2000);
export const radialForce = (ft: number, pressureAngle: number) => num('Ft', ft) * Math.tan(rad(inRange('pressure angle', pressureAngle, 10, 30)));
/** N/mm */
export const specificToothLoad = (ft: number, faceWidth: number) => (num('Ft', ft) * 1000) / positive('face width', faceWidth);
export const meshFrequency = (rpm: number, teeth: number) => (num('rpm', rpm) / 60) * positive('teeth', teeth);
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Pinion turns until the same pair of teeth meets again */
export const pinionTurnsToRepeat = (girth: number, pinion: number) => girth / gcd(girth, pinion);
export const isHunting = (girth: number, pinion: number) => gcd(girth, pinion) === 1;

/** Two planetary stages for the central drive: sun drives, ring stands still, carrier is the output. */
export const PLANETARY = {
  stage1: { sun: 17, planet: 61, ring: 139, planets: 3 },
  stage2: { sun: 19, planet: 50, ring: 119, planets: 3 },
} as const;
export const planetaryRatio = (s: { sun: number; ring: number }) => 1 + s.ring / s.sun;
export const centralRatio = () => planetaryRatio(PLANETARY.stage1) * planetaryRatio(PLANETARY.stage2);
