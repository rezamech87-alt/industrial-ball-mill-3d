import * as charge from '../engineering/charge';
import * as power from '../engineering/power';
import * as drive from '../engineering/drive';
import * as grind from '../engineering/grinding';
import { deg } from '../engineering/guard';
import type { Config } from './types';
import { isClosed, isWet } from './defaults';

/** Ratio between motor and mill for each drive type. */
export function totalRatio(c: Config): number {
  if (c.drive === 'central') return drive.centralRatio();
  // the ring motor turns with the mill; its nominal speed is the same as with the default gear train
  if (c.drive === 'gearless') return c.motorRpm / gearlessRpm(c);
  return drive.gearboxRatio(c) * drive.girthRatio(c.girthTeeth, c.pinionTeeth);
}
/** A gearless drive has a free nominal speed: 74 % of the critical speed. */
export const gearlessRpm = (c: Config) => 0.74 * charge.criticalSpeed(c.D);

/** Every calculated value of a configuration. This is the one source for 3D model, simulation and calculators. */
export function deriveDesign(c: Config) {
  const L = c.L1 + c.L2;
  const ratio = totalRatio(c);
  const millRpm = c.motorRpm / ratio;
  const nc = charge.criticalSpeed(c.D);
  const relSpeed = millRpm / nc;
  const volume = charge.internalVolume(c.D, L);
  const balls = charge.ballCharge(volume, c.J, c.bulkDensity);
  const theta = charge.chargeAngle(c.J);
  const netkW = power.netPower(c.D, c.J, balls, millRpm);
  const torque = power.torqueFromPower(netkW, millRpm);
  const geared = c.drive === 'single' || c.drive === 'dual';
  const etaGirth = geared ? c.etaGirth : 1;
  const etaGearbox = c.drive === 'gearless' ? 1 : c.etaGearbox;
  const pinionkW = power.throughEfficiency(netkW, etaGirth);
  const motorkW = power.throughEfficiency(pinionkW, etaGearbox);
  const pinions = c.drive === 'dual' ? 2 : 1;

  const gearboxRatio = drive.gearboxRatio(c);
  const girthRatio = drive.girthRatio(c.girthTeeth, c.pinionTeeth);
  const pinionRpm = c.motorRpm / gearboxRatio;
  const interRpm = (c.motorRpm * c.z1) / c.z2;
  const girthD = drive.pitchDiameter(c.module, c.girthTeeth);
  const pinionD = drive.pitchDiameter(c.module, c.pinionTeeth);
  const ft = drive.tangentialForce(torque, girthD) / pinions;

  const bond = grind.bondEnergy(c.Wi, c.F80, c.P80);
  const corrected = bond * c.correction;
  const output = grind.millOutput(pinionkW, corrected);
  const closed = isClosed(c.millType);
  const circulation = closed ? grind.circulationFactor(c.sieveA, c.sieveF, c.sieveG) : 1;
  const sepEff = closed ? grind.separatorEfficiency(c.sieveA, c.sieveF, circulation) : 1;
  const sepFeed = output * circulation;
  const area = grind.freeArea(c.D, c.J);
  const air = isWet(c.millType) ? 0 : grind.airFlow(area, c.airVelocity);
  const totalMass = c.emptyMass + balls + c.materialMass;
  const brgLoad = grind.bearingLoad(totalMass, 2);
  const aux = c.drive === 'gearless' ? null : grind.auxiliaryDrive({
    millRpm: 0.15, torque, motorRpm: 1470, totalRatio: ratio, efficiencies: [etaGirth, etaGearbox, 0.94],
  });

  // Illustrative consumers around the mill, kW
  const fankW = ((air / 3600) * 2.5) / 0.7;
  const separatorkW = closed ? 120 * (sepFeed / 376) : 0;
  const separatorFankW = closed ? (((sepFeed / 2.5) * 1000) / 3600) * 4 / 0.72 : 0;
  const elevatorkW = ((sepFeed / 3.6) * 9.81 * 25) / 0.75 / 1000;

  return {
    L, ratio, gearboxRatio, girthRatio, millRpm, criticalRpm: nc, relSpeed, detachDeg: deg(charge.detachmentAngle(relSpeed)),
    volume, balls, balls1: (balls * c.L1) / L, balls2: (balls * c.L2) / L, thetaDeg: deg(theta), freeHeight: charge.freeHeight(c.D, theta),
    netkW, torque, arm: power.torqueArm(torque, balls), centroid: charge.segmentCentroid(c.D, c.J),
    pinionkW, motorkW, motorLoad: motorkW / c.motorKW, motorTorque: power.motorTorque(motorkW, c.motorRpm), ratedMotorTorque: power.motorTorque(c.motorKW, c.motorRpm),
    pinions, geared, pinionRpm, interRpm, pinionTorque: power.torqueFromPower(pinionkW, pinionRpm) / pinions,
    girthD, pinionD, centerDistance: drive.centerDistance(c.module, c.girthTeeth, c.pinionTeeth), pitchSpeed: drive.pitchLineSpeed(girthD, millRpm),
    ft, fr: drive.radialForce(ft, c.pressureAngle), toothLoad: drive.specificToothLoad(ft, c.faceWidth),
    girthMeshHz: drive.meshFrequency(pinionRpm, c.pinionTeeth), mesh1Hz: drive.meshFrequency(c.motorRpm, c.z1), mesh2Hz: drive.meshFrequency(interRpm, c.z3),
    bond, corrected, output, motorEnergy: motorkW / output,
    ballTop: charge.ballTopSize({ F80: c.F80, K: c.K, density: c.density, Wi: c.Wi, percentCritical: relSpeed * 100, D: c.D }),
    closed, circulation, sepEff, sepFeed, returns: sepFeed - output,
    freeArea: area, airFlow: air, water: grind.waterInjection(c.waterHeat, c.evaporationHeat),
    ballUse: grind.ballConsumption(c.ballWear, output), totalMass, bearingLoad: brgLoad, bearingPressure: grind.bearingPressure(brgLoad, c.bearingD, c.bearingW),
    aux, fankW, separatorkW, separatorFankW, elevatorkW,
    plantEnergy: (motorkW + fankW + separatorkW + separatorFankW + elevatorkW) / output,
  };
}
export type Design = ReturnType<typeof deriveDesign>;
