import { describe, expect, it } from 'vitest';
import { Engine, DT, type Phase } from '../src/sim/engine';
import { DEFAULT_CONFIG, presetForMill } from '../src/config/defaults';
import { FAULT_IDS, faultUnavailable } from '../src/sim/faults';
import type { Config, MillType } from '../src/config/types';
import { hasErrors, validate } from '../src/config/compatibility';

const run = (e: Engine, seconds: number, seen?: Phase[]) => {
  for (let i = 0; i < seconds / DT; i++) { e.step(); if (seen && seen.at(-1) !== e.phase) seen.push(e.phase); }
  e.sensors = e.measure();
};
const finite = (o: unknown): boolean => typeof o === 'number' ? Number.isFinite(o) : o && typeof o === 'object' ? Object.values(o).every(finite) : true;

describe('steady running', () => {
  const e = new Engine(DEFAULT_CONFIG);
  run(e, 900);
  it('agrees with the calculators', () => {
    expect(e.phase).toBe('stable');
    expect(e.rpm).toBeCloseTo(14.9, 1);
    expect(e.chargeTorque / e.design.torque).toBeCloseTo(1, 2);
    expect(e.netPower / 3828).toBeCloseTo(1, 1);
    expect(e.sensors.motorPower / 3945).toBeCloseTo(1, 1);
    expect(e.sensors.product / 125.3).toBeCloseTo(1, 1);
    expect(e.sensors.circulation).toBeCloseTo(3, 1);
    expect(e.material.level).toBeCloseTo(1, 1);
  });
  it('material balance closes', () => expect(Math.abs(e.material.balanceError)).toBeLessThan(1e-6));
});

describe('start, stop and rollback', () => {
  const e = new Engine(DEFAULT_CONFIG); e.reset(false);
  const seen: Phase[] = [e.phase];
  it('runs through the operating states in order', () => {
    expect(e.start()).toBeNull();
    run(e, 1500, seen);
    expect(seen).toEqual(['stopped', 'lubeReady', 'lifted', 'starting', 'lifting', 'cascading', 'feeding', 'stable']);
    expect(e.tripReason).toBeNull();
  });
  it('needs more torque to lift the charge than to run', () => expect(e.peakTorque).toBeGreaterThan(e.design.torque * 1.1));
  it('swings back and forth after a stop until the charge is level', () => {
    e.stop();
    let turns = 0, last = 1, min = 0;
    for (let i = 0; i < 240 / DT && e.phase !== 'stopped'; i++) {
      e.step(); const s = Math.sign(e.omega); if (s && s !== last) { turns++; last = s; } min = Math.min(min, e.omega);
    }
    expect(min).toBeLessThan(-0.1); expect(turns).toBeGreaterThanOrEqual(3);
    expect(e.phase).toBe('stopped'); expect(Math.abs(e.delta)).toBeLessThan(0.03);
  });
  it('balance stays closed through start and stop', () => expect(Math.abs(e.material.balanceError)).toBeLessThan(1e-6));
});

describe('interlocks', () => {
  it('main and auxiliary drive exclude each other', () => {
    const e = new Engine(DEFAULT_CONFIG);
    expect(e.startAux()).not.toBeNull();
    e.reset(false); expect(e.startAux()).toBeNull(); run(e, 60);
    expect(e.phase).toBe('auxiliary'); expect(e.rpm).toBeCloseTo(0.15, 2);
    expect(e.start()).not.toBeNull();
    e.stop(); expect(e.phase).toBe('auxHeld'); expect(e.start()).not.toBeNull();
    const d = e.delta; run(e, 20); expect(e.delta).toBe(d); expect(e.omega).toBe(0);
    e.releaseBrake(); let back = 0; for (let i = 0; i < 3000; i++) { e.step(); back = Math.min(back, e.omega); }
    expect(back).toBeLessThan(-0.05);
  });
  it('auxiliary motor power is the value of the calculator', () => {
    const e = new Engine(DEFAULT_CONFIG); e.reset(false); e.startAux(); run(e, 150);
    expect(e.motorPower).toBeGreaterThan(38); expect(e.motorPower).toBeLessThan(47);
  });
  it('no start without oil or with an open guard', () => {
    const e = new Engine(DEFAULT_CONFIG); e.reset(false); e.guardClosed = false; expect(e.start()).not.toBeNull();
    e.guardClosed = true; e.setFault('lostOilFilm', 1); run(e, 6); e.start(); run(e, 40); expect(e.phase).toBe('trip'); expect(e.omega).toBe(0);
    e.setFault(null); run(e, 6); e.resetTrip(); expect(e.start()).toBeNull(); run(e, 60); expect(e.running).toBe(true);
  });
  it('trips when the oil film is lost in operation', () => { const e = new Engine(DEFAULT_CONFIG); e.setFault('lostOilFilm', 1); run(e, 15); expect(e.tripReason).not.toBeNull(); });
  it('detects a frozen charge, and lets it fall when the monitor is off', () => {
    const a = new Engine(DEFAULT_CONFIG); a.reset(false); a.setFault('frozenCharge', 1); run(a, 5); a.start(); run(a, 40);
    expect(a.phase === 'trip' || a.tripReason !== null).toBe(true); expect(a.impacts).toBe(0);
    const b = new Engine(DEFAULT_CONFIG); b.reset(false); b.frozenMonitor = false; b.setFault('frozenCharge', 1); run(b, 5); b.start(); run(b, 40);
    expect(b.impacts).toBeGreaterThan(0);
  });
});

describe('time', () => {
  it('is independent of the frame rate', () => {
    const a = new Engine(DEFAULT_CONFIG), b = new Engine(DEFAULT_CONFIG);
    for (let i = 0; i < 600; i++) a.advance(1 / 60, 1);
    for (let i = 0; i < 300; i++) b.advance(1 / 30, 1);
    expect(Math.abs(a.angle - b.angle)).toBeLessThan(0.07); expect(a.time).toBeCloseTo(b.time, 1);
  });
  it('accelerated time moves calculation and animation equally', () => {
    const e = new Engine(DEFAULT_CONFIG); for (let i = 0; i < 60; i++) e.advance(1 / 60, 20);
    expect(e.time).toBeCloseTo(20, 1); expect(e.angle / (e.nominalOmega * e.time)).toBeCloseTo(1, 2); expect(e.material.fed * 3600 / e.time).toBeCloseTo(125.3, 0);
  });
  it('factor 0 is a pause, reset goes back to the start', () => {
    const e = new Engine(DEFAULT_CONFIG); e.advance(0.1, 0); expect(e.time).toBe(0); run(e, 5); e.reset(true); expect(e.time).toBe(0); expect(e.angle).toBe(0); expect(e.phase).toBe('stable');
  });
});

describe('faults', () => {
  for (const id of FAULT_IDS) it(`${id} stays finite and never gives negative masses`, () => {
    const cfg: Config = id === 'unequalLoad' ? { ...DEFAULT_CONFIG, drive: 'dual' } : DEFAULT_CONFIG;
    expect(faultUnavailable(id, cfg)).toBeNull();
    const e = new Engine(cfg); e.protection = false; e.setFault(id, 1); run(e, 400);
    expect(finite(e.sensors)).toBe(true);
    for (const v of [e.material.c1, e.material.f1, e.material.c2, e.material.f2]) expect(v).toBeGreaterThanOrEqual(0);
    expect(Math.abs(e.material.balanceError)).toBeLessThan(1e-6);
  });
  const sym = (id: Parameters<Engine['setFault']>[0], s = 900) => { const e = new Engine(DEFAULT_CONFIG); e.protection = false; e.setFault(id, 1); run(e, s); return e.sensors; };
  const ok = (() => { const e = new Engine(DEFAULT_CONFIG); run(e, 900); return e.sensors; })();
  it('overfilled: quieter and less power', () => { const s = sym('overfilled'); expect(s.sound).toBeLessThan(ok.sound - 15); expect(s.motorPower).toBeLessThan(ok.motorPower * 0.95); });
  it('underfilled: louder', () => expect(sym('underfilled').sound).toBeGreaterThan(ok.sound + 10));
  it('low ball charge: less power and output', () => { const s = sym('lowBalls'); expect(s.motorPower).toBeLessThan(ok.motorPower * 0.85); });
  it('blocked diaphragm: more differential pressure', () => expect(sym('diaphragmBlocked').dp).toBeGreaterThan(ok.dp * 1.8));
  it('blocked nozzle: one hot zone', () => { const t = sym('blockedNozzle').pinionTemp; expect(Math.max(...t) - Math.min(...t)).toBeGreaterThan(20); });
  it('misalignment: one side of the pinion is hot', () => { const t = sym('misalignment').pinionTemp; expect(t.at(-1)! - t[0]).toBeGreaterThan(15); });
  it('hot cement', () => expect(sym('cementHot').cement).toBeGreaterThan(ok.cement + 10));
  it('separator problem: circulation rises', () => expect(sym('highCirculation', 1500).circulation).toBeGreaterThan(3.6));
});

describe('all valid machine types run', () => {
  for (const mill of ['A', 'B', 'C', 'D'] as MillType[]) for (const drive of ['single', 'dual', 'central', 'gearless'] as const) for (const motor of ['slipring', 'vfd'] as const) for (const support of ['trunnion', 'slideshoe'] as const) {
    const c: Config = { ...presetForMill(mill, DEFAULT_CONFIG), drive, motor, support };
    if (hasErrors(validate(c))) { it(`${mill}/${drive}/${motor}/${support} is rejected`, () => expect(() => new Engine(c)).toThrow()); continue; }
    it(`${mill}/${drive}/${motor}/${support}`, () => {
      const e = new Engine(c); e.reset(false); expect(e.start()).toBeNull(); run(e, 120);
      expect(e.tripReason).toBeNull(); expect(e.omega / e.nominalOmega).toBeCloseTo(1, 1); expect(finite(e.sensors)).toBe(true);
    });
  }
});
