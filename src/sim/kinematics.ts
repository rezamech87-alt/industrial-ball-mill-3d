import { meshAngle } from '../engineering/involute';
import { PLANETARY } from '../engineering/drive';

/**
 * Rotation of every shaft from ONE mill angle.
 * Axes: x along the mill (inlet to outlet), y up, z towards the drive.
 * An angle here is a rotation about +x. In normal running the mill turns in the negative direction,
 * so the charge rises on the drive side (+z) and the pinion pushes the girth gear upwards.
 */
export interface GearTeeth { girthTeeth: number; pinionTeeth: number; z1: number; z2: number; z3: number; z4: number }

/** Angle in the gear plane of a direction in the model (gear plane x = -z, gear plane y = y). */
export const planeAngle = (y: number, z: number) => Math.atan2(y, -z);
/** The pinion sits this far below the mill axis (degrees), measured from the horizontal. */
export const PINION_BELOW_DEG = 25;

export function pinionDirection(side: 1 | -1) {
  const a = (PINION_BELOW_DEG * Math.PI) / 180;
  return planeAngle(-Math.sin(a), side * Math.cos(a));
}
/** Gearbox shafts lie in one horizontal plane, going away from the mill. */
export const outwards = (side: 1 | -1) => planeAngle(0, side);

export function trainAngles(millAngle: number, t: GearTeeth, side: 1 | -1 = 1) {
  const girth = -millAngle;
  const pinion = meshAngle(girth, pinionDirection(side), t.girthTeeth, t.pinionTeeth);
  const inter = meshAngle(pinion, outwards(side), t.z4, t.z3);
  const motor = meshAngle(inter, outwards(side), t.z2, t.z1);
  return { girth, pinion, inter, motor };
}

/** Central drive: ring gears stand still, the carrier of stage 2 turns with the mill. */
export function planetaryAngles(millAngle: number) {
  const { stage1: a, stage2: b } = PLANETARY;
  const carrier2 = -millAngle;
  const sun2 = carrier2 * (1 + b.ring / b.sun);
  const carrier1 = sun2;
  const sun1 = carrier1 * (1 + a.ring / a.sun);
  return {
    carrier2, sun2, carrier1, sun1, motor: sun1,
    planet2: carrier2 * (1 - b.ring / b.planet),
    planet1: carrier1 * (1 - a.ring / a.planet),
  };
}
