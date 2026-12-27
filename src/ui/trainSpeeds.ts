import type { Config } from '../config/types';
import { l, type L } from '../i18n';
import { shaftSpeeds } from '../sim/display';

/** Real speed of the main shafts at the present mill speed, from the fastest to the slowest */
export function trainSpeeds(c: Config, millRpm: number): [L, number][] {
  const s = shaftSpeeds(c), n = Math.abs(millRpm), list: [L, number][] = [];
  if (s.motor) list.push([l('motor, coupling and fan', 'Motor, Kupplung und Lüfter'), Math.abs(s.motor) * n]);
  if (s.inter) list.push([l('middle gearbox shaft', 'mittlere Getriebewelle'), Math.abs(s.inter) * n]);
  if (s.carrier1) list.push([l('first planet carrier', 'erster Planetenträger'), Math.abs(s.carrier1) * n]);
  if (s.pinion) list.push([l('pinion', 'Ritzel'), Math.abs(s.pinion) * n]);
  list.push([l('mill', 'Mühle'), n]);
  return list;
}
