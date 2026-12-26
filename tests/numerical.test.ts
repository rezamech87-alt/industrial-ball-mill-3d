import { describe, expect, it } from 'vitest';
import { deriveDesign } from '../src/config/design';
import { DEFAULT_CONFIG } from '../src/config/defaults';
import * as ch from '../src/engineering/charge';
import * as dr from '../src/engineering/drive';
import * as gr from '../src/engineering/grinding';
import * as pw from '../src/engineering/power';
import { rad } from '../src/engineering/guard';

const d = deriveDesign(DEFAULT_CONFIG);
/** equal when rounded to the number of decimals printed in the specification */
const is = (v: number, expected: number, digits: number) => expect(Number(v.toFixed(digits))).toBe(expected);

describe('section 32: drive speeds', () => {
  it('ratios', () => { is(d.gearboxRatio, 6.016, 3); is(d.girthRatio, 11.042, 3); is(d.ratio, 66.43, 2); });
  it('shaft speeds', () => { is(d.interRpm, 421.3, 1); is(d.pinionRpm, 164.56, 2); is(d.millRpm, 14.9, 2); });
});
describe('section 32: charge', () => {
  it('speed', () => { is(d.criticalRpm, 20.17, 2); is(d.relSpeed * 100, 73.9, 1); is(d.detachDeg, 56.9, 1); });
  it('volume and charge', () => { is(d.volume, 205.3, 1); is(d.balls, 258.6, 0 + 1); is(d.balls1, 76.6, 1); is(d.balls2, 182.0, 1); });
  it('angle and free height', () => { is(d.thetaDeg, 138.7, 1); is(d.freeHeight, 2.977, 3); });
  it('free height gives the filling degree back', () => expect(ch.fillingFromFreeHeight(4.4, d.freeHeight)).toBeCloseTo(0.28, 6));
});
describe('section 32: power', () => {
  it('powers', () => { is(d.netkW, 3828, 0); is(d.pinionkW, 3886, 0); is(d.motorkW, 3945, 0); is(d.motorLoad * 100, 87.7, 1); });
  it('torques', () => {
    is(d.torque, 2453, 0); is(d.arm, 0.967, 3); is(d.pinionTorque, 225.5, 1);
    expect(Math.abs(d.motorTorque - 38058)).toBeLessThan(5); is(d.ratedMotorTorque, 43409, 0);
  });
});
describe('section 32: girth gear', () => {
  it('geometry', () => { is(d.girthD, 6625, 0); is(d.pinionD, 600, 0); is(d.centerDistance, 3612.5, 1); is(d.pitchSpeed, 5.17, 2); });
  it('forces', () => { is(d.ft, 740.4, 1); is(d.fr, 269.5, 1); is(d.toothLoad, 987, 0); });
  it('mesh frequencies', () => { is(d.girthMeshHz, 65.8, 1); is(d.mesh1Hz, 330, 0); is(d.mesh2Hz, 175.5, 1); });
});
describe('section 32: grinding and circuit', () => {
  it('Bond', () => { is(d.bond, 23.85, 2); is(d.corrected, 31.01, 2); is(d.output, 125.3, 1); is(d.motorEnergy, 31.48, 2); });
  it('ball size', () => is(d.ballTop, 70.2, 1));
  it('circuit', () => { is(d.circulation, 3, 1); is(d.sepEff * 100, 57.6, 1); is(d.sepFeed, 375.9, 1); is(d.returns, 250.6, 1); });
});
describe('section 32: other tests', () => {
  it('air', () => { is(d.freeArea, 10.95, 2); is(d.airFlow, 47295, 0); });
  it('water', () => is(d.water, 1108, 0));
  it('ball wear', () => is(d.ballUse, 5.01, 2));
  it('bearings', () => { is(d.totalMass, 578.6, 1); is(d.bearingLoad, 2838, 0); is(d.bearingPressure, 1.43, 2); });
  it('auxiliary drive', () => { is(d.aux!.ratio, 147.5, 1); is(d.aux!.motorPower, 42.2, 1); });
});
describe('invalid inputs are rejected', () => {
  it('zero, NaN and out of range', () => {
    expect(() => ch.criticalSpeed(0)).toThrow(); expect(() => ch.criticalSpeed(NaN)).toThrow();
    expect(() => ch.ballCharge(200, 0.7, 4.5)).toThrow(); expect(() => ch.ballCharge(200, 0.01, 4.5)).toThrow();
    expect(() => pw.torqueFromPower(100, 0)).toThrow(); expect(() => pw.motorTorque(100, 0)).toThrow();
    expect(() => gr.bondEnergy(15, 30, 35)).toThrow(); expect(() => gr.circulationFactor(30, 95, 35)).toThrow();
    expect(() => dr.gearboxRatio({ z1: 0, z2: 1, z3: 1, z4: 1 })).toThrow();
  });
  it('charge angle inverts the filling formula', () => {
    for (const J of [0.05, 0.2, 0.28, 0.45]) expect(ch.fillingFromAngle(ch.chargeAngle(J))).toBeCloseTo(J, 9);
    expect(ch.chargeAngle(0.5)).toBeCloseTo(rad(180), 6);
  });
});
