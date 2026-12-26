import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, presetForMill } from '../src/config/defaults';
import { hasErrors, validate } from '../src/config/compatibility';
import { deriveDesign } from '../src/config/design';
import { fitDrive } from '../src/config/fit';
import type { DriveType, MillType } from '../src/config/types';
import { gcd } from '../src/engineering/drive';
import { Engine } from '../src/sim/engine';
import { FAULT_IDS } from '../src/sim/faults';
import { exportState, FORMAT, importConfig } from '../src/io/json';
import { CALCULATORS } from '../src/content/calculators';
import { compareEnergy, STARTS, VRM_TABLE } from '../src/content/compare';
import { COMPONENTS, componentOf } from '../src/content/components';
import { FAULT_GROUPS, FAULTS } from '../src/content/faults';
import { GLOSSARY } from '../src/content/glossary';
import { LESSONS } from '../src/content/lessons';
import { PART_IDS } from '../src/content/parts';
import { SENSORS } from '../src/content/sensors';
import { VIEW_IDS, VIEW_NAMES } from '../src/scene/views';
import { pickFormat } from '../src/scene/recorder';
import * as text from '../src/ui/text';
import { fmt } from '../src/i18n';

const engine = new Engine(DEFAULT_CONFIG);
const n = (v: number, d = 0) => { expect(Number.isFinite(v)).toBe(true); return fmt(v, d, 'en'); };

/** Finds every {en, de} pair in a data structure. */
function pairs(x: unknown, path: string, out: { path: string; en: string; de: string }[] = [], seen = new Set<unknown>()) {
  if (!x || typeof x !== 'object' || seen.has(x)) return out; seen.add(x);
  const o = x as Record<string, unknown>;
  if ('en' in o || 'de' in o) { out.push({ path, en: o.en as string, de: o.de as string }); return out; }
  for (const [k, v] of Object.entries(o)) pairs(v, `${path}.${k}`, out, seen);
  return out;
}

describe('English and German', () => {
  const all = pairs({ COMPONENTS, FAULTS, FAULT_GROUPS, GLOSSARY, LESSONS, SENSORS, CALCULATORS, VRM_TABLE, STARTS, VIEW_NAMES, text }, '');
  it('every text exists in both languages', () => {
    expect(all.length).toBeGreaterThan(600);
    for (const p of all) { expect(typeof p.en, p.path).toBe('string'); expect(typeof p.de, p.path).toBe('string'); expect(p.en.trim().length, p.path).toBeGreaterThan(0); expect(p.de.trim().length, p.path).toBeGreaterThan(0); }
  });
  it('long texts are really translated', () => { for (const p of all) if (p.en.length > 40) expect(p.en, p.path).not.toBe(p.de); });
  it('the glossary has all required German terms', () => {
    const de = GLOSSARY.map((g) => g.term.de).join(' | ');
    for (const w of ['Kugelmühle', 'Mahlkugeln', 'Füllungsgrad', 'Kritische Drehzahl', 'Panzerung', 'Trennwand', 'Austragswand', 'Zahnkranz', 'Ritzel', 'Ritzelwelle', 'Stirnradgetriebe', 'Zentralantrieb', 'Schleifringläufermotor', 'Hilfsantrieb', 'Halslager', 'Gleitschuhlager', 'Sprühschmierung', 'Tragbild', 'Sichter', 'Umlaufzahl']) expect(de.toLowerCase(), w).toContain(w.toLowerCase());
  });
  it('no manufacturer is named in the app', () => {
    const names = /FLSmidth|thyssenkrupp|Polysius|Pfeiffer|Metso|FLENDER|RENK|Innomotics|Siemens|\bABB\b|\bSKF\b|Schaeffler|Klüber|\bFuchs\b|Magotteaux/i;
    for (const p of all) expect(names.test(p.en + p.de), p.path).toBe(false);
  });
  it('shows the safety sentence', () => expect(text.DISCLAIMER.en).toBe('Educational simulator. Not for equipment selection, safety design or real mill operation.'));
});

describe('Lessons', () => {
  it('has 26 different lessons', () => { expect(LESSONS).toHaveLength(26); expect(new Set(LESSONS.map((x) => x.id)).size).toBe(26); });
  it.each(LESSONS.map((x) => [x.id, x] as const))('%s is complete', (_, x) => {
    expect(VIEW_IDS).toContain(x.view); if (x.part) expect(PART_IDS).toContain(x.part);
    expect(x.quiz.options.length).toBe(3); expect(x.quiz.options[x.quiz.right]).toBeDefined();
    expect(x.deep.en).not.toBe(x.easy.en);
    for (const m of ['A', 'B', 'C', 'D'] as MillType[]) for (const drive of ['single', 'dual', 'central', 'gearless'] as DriveType[]) {
      const c = { ...presetForMill(m, DEFAULT_CONFIG), drive, motor: 'vfd' as const }; if (hasErrors(validate(c))) continue;
      const ex = x.example(c, deriveDesign(c), n); expect(ex.en + ex.de).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe('Content is complete', () => {
  it('every part has a description and live values work', () => {
    for (const p of PART_IDS) { expect(COMPONENTS[p]).toBeDefined(); for (const drive of ['single', 'central'] as const) for (const [, f] of componentOf(p, drive).live?.(engine) ?? []) { expect(f('en')).not.toMatch(/NaN|undefined/); expect(f('de')).not.toMatch(/NaN|undefined/); } }
  });
  it('every fault has a part, a view, and known trends', () => {
    expect(Object.keys(FAULTS).sort()).toEqual([...FAULT_IDS].sort()); expect(FAULT_IDS.length).toBe(24);
    for (const f of Object.values(FAULTS)) { expect(PART_IDS).toContain(f.part); expect(VIEW_IDS).toContain(f.view); expect(f.trends.length).toBeGreaterThan(0); for (const t of f.trends) expect(SENSORS.map((s) => s.id)).toContain(t); }
  });
  it('sensors give numbers', () => { for (const s of SENSORS) expect(Number.isFinite(s.value(engine)), s.id).toBe(true); });
});

describe('Calculators', () => {
  const start = (c: (typeof CALCULATORS)[number]) => Object.fromEntries(c.fields.map((f) => [f.key, f.from(DEFAULT_CONFIG, engine.design)]));
  it.each(CALCULATORS.map((c) => [c.id, c] as const))('%s gives finite results', (_, c) => { for (const r of c.compute(start(c))) expect(Number.isFinite(r.value), r.name.en).toBe(true); });
  it.each(CALCULATORS.map((c) => [c.id, c] as const))('%s never shows NaN for bad input', (_, c) => {
    for (const f of c.fields) for (const bad of [0, -1, NaN, 1e9]) {
      let res: { value: number }[] = []; try { res = c.compute({ ...start(c), [f.key]: bad }); } catch { continue; } // refused with a message
      if (Number.isNaN(bad)) expect.fail(`${c.id}.${f.key} accepts NaN`);
      for (const r of res) expect(Number.isFinite(r.value), `${c.id}.${f.key} = ${bad}`).toBe(true);
    }
  });
  it('compares ball mill and roller mill including the fan', () => { const e = compareEnergy(engine.design); expect(e.some((x) => /fan/i.test(x.name.en) && x.vrm > x.ball)).toBe(true); expect(e.reduce((a, x) => a + x.ball, 0)).toBeGreaterThan(e.reduce((a, x) => a + x.vrm, 0)); });
});

describe('Configurator', () => {
  it.each([2.4, 3, 3.6, 4.4, 5, 5.6, 6.2])('fits a drive to a %f m mill', (D) => {
    for (const m of ['A', 'C'] as MillType[]) {
      const c = fitDrive({ ...presetForMill(m, DEFAULT_CONFIG), D }), msg = validate(c); expect(msg.filter((x) => x.level === 'error').map((x) => x.text.en)).toEqual([]);
      const d = deriveDesign(c); expect(d.relSpeed).toBeGreaterThan(0.7); expect(d.relSpeed).toBeLessThan(0.78); expect(d.motorLoad).toBeLessThanOrEqual(1); expect(gcd(c.girthTeeth, c.pinionTeeth)).toBe(1);
    }
  });
  it('dry mills keep the cement below the alarm limit in normal running', () => { for (const m of ['A', 'B'] as MillType[]) { const e = new Engine(presetForMill(m, DEFAULT_CONFIG)); for (let i = 0; i < 60; i++) e.advance(0.1, 20); expect(e.sensors.cement).toBeLessThan(118); expect(e.alarms).toEqual([]); } });
  it('live motor power equals the calculated value', () => { const e = new Engine(DEFAULT_CONFIG); for (let i = 0; i < 50; i++) e.advance(0.1, 5); expect(e.motorPower / e.design.motorkW).toBeCloseTo(1, 3); });
});

describe('JSON import and export', () => {
  const file = () => JSON.parse(JSON.stringify(exportState(engine))) as { format: string; config: Record<string, unknown> };
  const read = (x: unknown) => importConfig(JSON.stringify(x));
  it('returns the same configuration', () => { const f = file(); expect(f.format).toBe(FORMAT); expect(read(f)).toEqual({ config: engine.config }); });
  it('holds flow, energy and condition', () => { const f = exportState(engine); expect(f.materialFlow.product).toBeGreaterThan(100); expect(Math.abs(f.materialFlow.balanceErrorT)).toBeLessThan(1e-6); expect(f.energy.kWhPerT).toBeGreaterThan(20); expect(f.condition.health).toBeDefined(); });
  it('refuses broken files', () => {
    expect(importConfig('{not json')).toHaveProperty('error'); expect(read(null)).toHaveProperty('error'); expect(read({ format: 'other' })).toHaveProperty('error');
    for (const patch of [{ D: -4 }, { D: null }, { J: 0.9 }, { J: 'abc' }, { drive: 'magic' }, { millType: 'C', drive: 'central' }, { grading1: { 90: -5 } }, { grading1: {} }, { motorRpm: 0 }, { girthTeeth: 12.5 }]) { const f = file(); Object.assign(f.config, patch); expect(read(f), JSON.stringify(patch)).toHaveProperty('error'); }
  });
});

describe('Video format', () => {
  it('takes the first format that the browser knows', () => { expect(pickFormat(() => true)).toContain('mp4'); expect(pickFormat((t) => t === 'video/webm')).toBe('video/webm'); expect(pickFormat(() => false)).toBeNull(); });
});
