import type { Config } from '../config/types';
import { DEFAULT_CONFIG, MATERIALS } from '../config/defaults';
import { hasErrors, validate } from '../config/compatibility';
import { l, type L } from '../i18n';
import type { Engine } from '../sim/engine';

/** Exchange format. Other simulators (gearbox, motor, kiln drive) can read the same blocks. */
export const FORMAT = 'ball-mill-simulator/1';
export interface MillFile {
  format: typeof FORMAT; note: string; config: Config;
  design: { millRpm: number; relativeSpeed: number; ballChargeT: number; netPowerKW: number; motorPowerKW: number; millTorqueKNm: number; pinionTorqueKNm: number; toothForceKN: number; outputTph: number; circulation: number };
  materialFlow: Record<string, number>; energy: Record<string, number>; condition: Record<string, unknown>; state: Record<string, unknown>;
}
export function exportState(e: Engine): MillFile {
  const d = e.design, s = e.snapshot(), p = e.plantPower();
  return {
    format: FORMAT, note: 'Educational simulator data. Not for equipment selection, safety design or real mill operation.', config: e.config,
    design: { millRpm: d.millRpm, relativeSpeed: d.relSpeed, ballChargeT: d.balls, netPowerKW: d.netkW, motorPowerKW: d.motorkW, millTorqueKNm: d.torque, pinionTorqueKNm: d.pinionTorque, toothForceKN: d.ft, outputTph: d.output, circulation: d.circulation },
    materialFlow: { ...e.material.flows, chamber1T: e.material.chamber1, chamber2T: e.material.chamber2, inventoryT: e.material.inventory, balanceErrorT: e.material.balanceError },
    energy: { millKW: p.mill, fanKW: p.fan, separatorKW: p.separator, elevatorKW: p.elevator, totalKW: p.total, usedKWh: e.energyUsed, kWhPerT: e.sensors.energy },
    condition: { health: s.health, fault: s.fault, severity: s.severity, vibrationMmS: e.sensors.vibration, pinionTemperatureC: e.sensors.pinionTemp, bearingTemperatureC: [e.sensors.bearingA, e.sensors.bearingB], gearboxTemperatureC: e.sensors.gearbox },
    state: { phase: s.phase, timeS: s.time, millAngleRad: s.angle, omegaRadS: s.omega, chargeTiltRad: s.chargeTilt },
  };
}
/** Reads a file. Never returns a configuration that the simulator cannot run. */
export function importConfig(text: string): { config: Config } | { error: L } {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { error: l('This file is not valid JSON.', 'Diese Datei ist kein gültiges JSON.') }; }
  const f = data as Partial<MillFile> | null;
  if (!f || typeof f !== 'object' || f.format !== FORMAT || !f.config || typeof f.config !== 'object') return { error: l('This is not a file from the ball mill simulator.', 'Das ist keine Datei des Kugelmühlen-Simulators.') };
  const raw = f.config as unknown as Record<string, unknown>, out = {} as Record<string, unknown>;
  for (const [k, def] of Object.entries(DEFAULT_CONFIG)) {
    const v = raw[k];
    if (typeof v !== typeof def || v === null || Array.isArray(v)) return { error: l(`The value "${k}" is missing or wrong.`, `Der Wert „${k}“ fehlt oder ist falsch.`) };
    out[k] = v;
  }
  const c = out as unknown as Config;
  const one = (v: string, list: string[]) => list.includes(v);
  if (!one(c.millType, ['A', 'B', 'C', 'D']) || !one(c.drive, ['single', 'dual', 'central', 'gearless']) || !one(c.motor, ['slipring', 'vfd']) || !one(c.support, ['trunnion', 'slideshoe']) || !one(c.girthDesign, ['one', 'two', 'four']) || !one(c.girthMake, ['cast', 'fabricated']) || !(c.material in MATERIALS))
    return { error: l('The file contains an unknown machine type.', 'Die Datei enthält einen unbekannten Maschinentyp.') };
  for (const g of [c.grading1, c.grading2]) for (const [d, w] of Object.entries(g)) if (!(Number(d) >= 10 && Number(d) <= 150) || typeof w !== 'number' || !(w >= 0 && w <= 100)) return { error: l('The ball grading is wrong.', 'Die Kugelgattierung ist falsch.') };
  if (!Object.values(c.grading1).some((w) => w > 0)) return { error: l('The ball grading is empty.', 'Die Kugelgattierung ist leer.') };
  const m = validate(c); if (hasErrors(m)) return { error: m.find((x) => x.level === 'error')!.text };
  return { config: c };
}
