import type { Config } from './types';
import { DEFAULT_CONFIG, isTwoChamber } from './defaults';
import { deriveDesign, gearlessRpm } from './design';
import { gcd } from '../engineering/drive';

const MODULES = [14, 16, 18, 20, 22, 25, 28, 30, 32, 36];
/**
 * Preliminary size of girth gear, gearbox and motor for a mill size. Only for learning:
 * the proportions of the reference mill are scaled, no strength is calculated.
 */
export function fitDrive(c: Config): Config {
  const k = c.D / 4.4, out = { ...c };
  const len = c.L1 + c.L2, vol = c.D ** 2 * len, ref = 4.4 ** 2 * 13.5;
  out.emptyMass = Math.round(290 * (vol / ref));
  out.materialMass = Math.round(30 * (vol / ref) * (isTwoChamber(c.millType) ? 1 : 1.9) * 10) / 10;
  out.bearingD = Math.round(2.2 * k * 20) / 20; out.bearingW = Math.round(0.9 * k * 20) / 20;
  if (c.drive === 'single' || c.drive === 'dual') {
    const pd = 6625 * k * (c.D > 6 ? 0.98 : 1);
    out.module = MODULES.reduce((a, b) => (Math.abs(b - 25 * k ** 0.8) < Math.abs(a - 25 * k ** 0.8) ? b : a));
    let z = Math.round(pd / out.module); out.pinionTeeth = 24;
    while (gcd(z, out.pinionTeeth) !== 1) z++;
    out.girthTeeth = z; out.faceWidth = Math.round((750 * k) / 10) * 10;
    // gearbox: 74 % of the critical speed
    const need = out.motorRpm / gearlessRpm(out) / (out.girthTeeth / out.pinionTeeth);
    let best = Infinity;
    for (const z1 of [18, 19, 20, 21, 22, 23]) for (const z3 of [21, 22, 23, 24, 25]) {
      const z4 = Math.round(z3 * Math.sqrt(need) * 1.04), z2 = Math.round((need * z1 * z3) / z4), e = Math.abs((z2 / z1) * (z4 / z3) - need);
      if (z2 >= 20 && z4 >= 20 && z2 <= 200 && z4 <= 200 && e < best - 1e-6) { best = e; Object.assign(out, { z1, z2, z3, z4 }); }
    }
  }
  const d = deriveDesign({ ...out, motorKW: DEFAULT_CONFIG.motorKW });
  out.motorKW = Math.min(25000, Math.max(200, Math.ceil(d.motorkW / 0.87 / 100) * 100));
  return out;
}
