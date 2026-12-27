import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config/defaults';
import { deriveDesign } from '../src/config/design';
import type { Config } from '../src/config/types';
import { Engine } from '../src/sim/engine';
import { apparentStep, blurred, shaftFeatures, shaftSpeeds, slowScale, SLOW_VIEW } from '../src/sim/display';

const configs: [string, Config][] = [['single', DEFAULT_CONFIG], ['dual', { ...DEFAULT_CONFIG, drive: 'dual' }], ['central', { ...DEFAULT_CONFIG, drive: 'central' }]];

describe('what the eye sees on the screen', () => {
  it('explains the fault: at 60 pictures per second coupling and fan of one shaft seem to turn differently', () => {
    const step = (990 * 2 * Math.PI) / 60 / 60;
    expect(apparentStep(step, 10)).toBeLessThan(0); // coupling seems to run backwards
    expect(apparentStep(step, 9)).toBeGreaterThan(0); // fan seems to run forwards
  });
  for (const [name, c] of configs) for (const fps of [12, 24, 30, 60, 75, 120, 144]) for (const slow of [false, true])
    it(`${name}, ${fps} pictures per second, ${slow ? 'slow motion' : 'real time'}: every part shows the true speed of its shaft or is blurred`, () => {
      const omega = (deriveDesign(c).millRpm * 2 * Math.PI) / 60, k = slow ? slowScale(c, omega, 1 / fps) : 1;
      const speed = shaftSpeeds(c), features = shaftFeatures(c);
      for (const [shaft, list] of Object.entries(features)) {
        const step = (Math.abs(speed[shaft]) * omega * k) / fps;
        if (blurred(false, step, list)) { expect(slow).toBe(false); continue; } // in slow motion nothing may be blurred
        for (const n of list) expect(apparentStep(step, n)).toBeCloseTo(step, 9);
      }
    });
  it('slow motion is 40 times on a normal screen and keeps every ratio', () => {
    expect(1 / slowScale(DEFAULT_CONFIG, 1.56, 1 / 60)).toBeCloseTo(SLOW_VIEW, 6);
    const s = shaftSpeeds(DEFAULT_CONFIG); expect(Math.abs(s.motor)).toBeCloseTo((47 / 20) * (64 / 25) * (265 / 24), 6);
  });
});

describe('even movement on the screen', () => {
  it('every picture moves the mill by the same angle, although the simulation runs in steps of 0.02 s', () => {
    const e = new Engine(DEFAULT_CONFIG); for (let i = 0; i < 30; i++) e.advance(1 / 60, 1);
    const d: number[] = []; let a = e.shown.angle;
    for (let i = 0; i < 60; i++) { e.advance(1 / 60, 1); d.push(e.shown.angle - a); a = e.shown.angle; }
    expect(Math.min(...d)).toBeGreaterThan(0); expect(Math.max(...d) / Math.min(...d)).toBeLessThan(1.01);
    expect(d.reduce((x, y) => x + y, 0)).toBeCloseTo(e.omega, 2);
  });
  it('fast time does not turn the mill faster than in reality, slow turning keeps its time factor', () => {
    const e = new Engine(DEFAULT_CONFIG); e.advance(1 / 60, 20); const a = e.shown.angle, p = e.angle; for (let i = 0; i < 60; i++) e.advance(1 / 60, 20);
    expect(e.shown.angle - a).toBeCloseTo(e.nominalOmega, 1); expect(e.angle - p).toBeGreaterThan(15 * e.nominalOmega);
  });
  it('slow motion slows mill, balls and shafts together and leaves the measured speed alone', () => {
    const e = new Engine(DEFAULT_CONFIG), r = e.rpm; e.advance(1 / 60, 1, 1 / 40); const a = e.shown.angle, l = e.motion.loops, p = e.angle, q = e.loops;
    for (let i = 0; i < 60; i++) e.advance(1 / 60, 1, 1 / 40);
    expect((e.shown.angle - a) / (e.angle - p)).toBeCloseTo(1 / 40, 2); expect((e.motion.loops - l) / (e.loops - q)).toBeCloseTo(1 / 40, 2); expect(e.rpm).toBeCloseTo(r, 2);
  });
  it('a reset puts the picture back to the start', () => { const e = new Engine(DEFAULT_CONFIG); e.advance(0.1, 1); e.reset(false); expect(e.shown.angle).toBe(0); e.advance(0.1, 1); expect(Math.abs(e.shown.angle)).toBeLessThan(1e-6); });
});
