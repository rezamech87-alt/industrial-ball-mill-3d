import type { Config } from '../config/types';
import type { Design } from '../config/design';
import { isTwoChamber } from '../config/defaults';
import { PINION_BELOW_DEG } from '../sim/kinematics';

/** Main dimensions of the 3D model in metres. x = 0 is the inlet end of the grinding chamber. */
export function makeLayout(c: Config, d: Design) {
  const R = c.D / 2, liner = 0.08, shellT = 0.055;
  const shellIn = R + liner, shellOut = shellIn + shellT;
  const two = isTwoChamber(c.millType);
  const diaT = two ? 0.45 : 0;
  const outT = c.millType === 'C' ? 0 : 0.35;
  const x1 = c.L1, x2 = c.L1 + diaT, x3 = x2 + c.L2;
  const xEnd = x3 + outT;
  const girthR = d.girthD / 2000, pinionR = d.pinionD / 2000, cd = d.centerDistance / 1000, face = c.faceWidth / 1000, m = c.module / 1000;
  const axisY = Math.max(4.3, (d.geared ? girthR : shellOut + 1) + 1);
  const a = (PINION_BELOW_DEG * Math.PI) / 180;
  const pz = cd * Math.cos(a), py = axisY - cd * Math.sin(a);
  const gearX = xEnd - 1.6;
  const jr = c.bearingD / 2, jw = c.bearingW;
  const slide = c.support === 'slideshoe';
  const ringR = shellOut + 0.17;
  const xIn = slide ? 0.75 : -1.75, xOut = slide ? xEnd - 0.55 : xEnd + 1.75;
  // gearbox and motor grow with the cube root of the power
  const k = Math.min(1.5, Math.max(0.55, Math.cbrt(c.motorKW / d.pinions / 4500)));
  const m2 = 0.01625 * k, m1 = 0.01219 * k;
  const a2 = (m2 * (c.z3 + c.z4)) / 2, a1 = (m1 * (c.z1 + c.z2)) / 2;
  const gb = { x: gearX + face / 2 + 1.75 + 0.65 * k, w: 1.45 * k, m1, m2, a1, a2, zInter: pz + a2, zMotor: pz + a2 + a1 };
  const hsX = gb.x + gb.w / 2 + 0.62 * k;
  const motorLen = 3.1 * k, motorX = hsX + 0.55 * k + motorLen / 2;
  // discharge end behind the outlet bearing
  const dischargeX = slide ? xEnd + 0.95 : xEnd + 3.35;
  const central = { torsionX: dischargeX + 1.35, gearX: dischargeX + 4.1, motorX: dischargeX + 8.6 };
  return { R, liner, shellT, shellIn, shellOut, two, diaT, outT, x1, x2, x3, xEnd, girthR, pinionR, cd, face, m, axisY, py, pz, gearX, jr, jw, slide, ringR, xIn, xOut, k, gb, hsX, motorLen, motorX, dischargeX, central, wet: c.millType === 'C' || c.millType === 'D', closed: c.millType === 'A',
    elevator: { x: dischargeX, z: -5.4, h: 17 }, separator: { x: xEnd * 0.5, y: 13.2, z: -6.4 }, filter: { x: xEnd * 0.5 - 6.2, y: 0, z: -8.4 } };
}
export type Layout = ReturnType<typeof makeLayout>;
