import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as c } from '../src/config/defaults';
import { gearRadii, halfToothAngle, gearOutline } from '../src/engineering/involute';
import { PLANETARY, isHunting, pinionTurnsToRepeat } from '../src/engineering/drive';
import { pinionDirection, planetaryAngles, trainAngles } from '../src/sim/kinematics';

describe('rotation directions and ratios', () => {
  const a = trainAngles(1, c), b = trainAngles(1.001, c);
  const w = { girth: b.girth - a.girth, pinion: b.pinion - a.pinion, inter: b.inter - a.inter, motor: b.motor - a.motor };
  it('every external mesh reverses the direction', () => {
    expect(w.pinion * w.girth).toBeLessThan(0); expect(w.inter * w.pinion).toBeLessThan(0); expect(w.motor * w.inter).toBeLessThan(0); expect(w.motor * w.girth).toBeLessThan(0);
  });
  it('speeds follow the teeth', () => { expect(-w.pinion / w.girth).toBeCloseTo(265 / 24, 6); expect(-w.motor / w.girth).toBeCloseTo(66.43, 1); });
  it('both pinions of the dual drive turn in the same direction', () => {
    const p = trainAngles(1, c, -1), q = trainAngles(1.001, c, -1); expect(q.pinion - p.pinion).toBeCloseTo(w.pinion, 9);
  });
  it('planetary drive keeps the direction', () => {
    const p = planetaryAngles(1), q = planetaryAngles(1.001), k = (q.motor - p.motor) / (q.carrier2 - p.carrier2);
    expect(k).toBeCloseTo((1 + 139 / 17) * (1 + 119 / 19), 5);
  });
  it('planets can be assembled and do not touch', () => {
    for (const s of [PLANETARY.stage1, PLANETARY.stage2]) {
      expect(s.sun + 2 * s.planet).toBe(s.ring); expect((s.sun + s.ring) % s.planets).toBe(0);
      expect((s.sun + s.planet) * Math.sin(Math.PI / s.planets)).toBeGreaterThan(s.planet + 2);
    }
  });
});
describe('girth gear and pinion mesh', () => {
  it('a pinion tooth points into a gap of the girth gear at every position', () => {
    const dir = pinionDirection(1);
    for (let k = 0; k < 40; k++) {
      const t = trainAngles(k * 0.0137, c);
      const pitchG = (2 * Math.PI) / 265, pitchP = (2 * Math.PI) / 24;
      const frac = (x: number) => ((x % 1) + 1) % 1;
      const g = frac((dir - t.girth) / pitchG), p = frac((dir + Math.PI - t.pinion) / pitchP);
      // gear phase and mirrored pinion phase must differ by half a pitch
      expect(Math.abs(frac(g + p) - 0.5)).toBeLessThan(1e-6);
    }
  });
  it('tooth plus gap leaves positive backlash, tips clear the root', () => {
    const g = { teeth: 265, module: 25, backlash: 0.8 }, p = { teeth: 24, module: 25, backlash: 0.8 };
    const rg = gearRadii(25, 265), rp = gearRadii(25, 24);
    const width = 2 * halfToothAngle(g, rg.pitch) * rg.pitch + 2 * halfToothAngle(p, rp.pitch) * rp.pitch;
    expect(Math.PI * 25 - width).toBeCloseTo(1.6, 6);
    expect(3612.5 - rp.tip - rg.root).toBeCloseTo(0.25 * 25, 6);
  });
  it('involute flanks never overlap along the line of centres region', () => {
    // sample both outlines in the common frame and check that no pinion point lies inside a girth tooth
    const gs = { teeth: 265, module: 25, backlash: 0.8, flankPoints: 8 }, ps = { teeth: 24, module: 25, backlash: 0.8, flankPoints: 10 };
    const dir = pinionDirection(1), rg = gearRadii(25, 265), po = gearOutline(ps);
    for (let k = 0; k < 12; k++) {
      const t = trainAngles(k * 0.0021, c);
      for (const [x, y] of po) {
        const X = 3612.5 * Math.cos(dir) + x * Math.cos(t.pinion) - y * Math.sin(t.pinion), Y = 3612.5 * Math.sin(dir) + x * Math.sin(t.pinion) + y * Math.cos(t.pinion);
        const r = Math.hypot(X, Y); if (r > rg.tip || r < rg.root) { expect(r).toBeGreaterThan(rg.root); continue; }
        const pitch = (2 * Math.PI) / 265; let a = (Math.atan2(Y, X) - t.girth) / pitch; a = (a - Math.round(a)) * pitch;
        expect(Math.abs(a) * r).toBeGreaterThan(halfToothAngle(gs, r) * r - 0.35);
      }
    }
  });
  it('hunting tooth', () => { expect(isHunting(265, 24)).toBe(true); expect(isHunting(264, 24)).toBe(false); expect(pinionTurnsToRepeat(265, 24)).toBe(265); });
});
