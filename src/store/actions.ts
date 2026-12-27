import { makeLayout } from '../scene/layout';
import { viewSetup, type ViewId } from '../scene/views';
import type { PartId } from '../content/parts';
import { engine, useStore } from './store';

/** Moves the camera and sets cut, overlays, explosion and colours for a view. */
export function applyView(id: ViewId) {
  const s = useStore.getState(), v = viewSetup(id, makeLayout(s.config, engine.design), s.config.drive);
  s.set({
    view: id, viewStamp: s.viewStamp + 1, section: v.section ?? 'none', explode: v.explode ?? 0, transparent: v.transparent ?? false,
    temperature: v.temperature ?? false, anatomy: v.anatomy ?? false, slowShafts: v.slow ?? false, tour: false, follow: false,
    overlays: { torque: false, material: false, air: false, charge: false, labels: s.overlays.labels, ...v.overlays },
  });
}
/** Best view for a component. */
export const viewForPart = (p: PartId): ViewId => {
  if (['girthGear', 'pinion', 'spray', 'gearGuard'].includes(p)) return 'mesh';
  if (['pinionBearings', 'lsCoupling', 'gearbox', 'gears', 'hsCoupling', 'motor', 'stator', 'rotor', 'slipRings', 'auxDrive', 'planetary', 'torsionShaft', 'ringMotor', 'starter'].includes(p)) return 'drive';
  if (['mainBearings', 'slideShoes'].includes(p)) return 'bearing';
  if (p === 'liner1') return 'chamber1';
  if (p === 'liner2') return 'chamber2';
  if (p === 'diaphragm' || p === 'dischargeDiaphragm') return 'diaphragm';
  if (p === 'balls') return 'cross';
  if (['feed', 'elevator', 'separator', 'returnLine', 'filter', 'fan', 'sump', 'water'].includes(p)) return 'material';
  return 'full';
};
if (typeof window !== 'undefined') (window as unknown as { __applyView: typeof applyView }).__applyView = applyView;
