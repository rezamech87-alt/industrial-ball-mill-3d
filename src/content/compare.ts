import type { Design } from '../config/design';
import { l, type L } from '../i18n';

/**
 * Same product and fineness. The factors for the roller mill are illustrative: a roller mill needs about
 * half of the grinding energy, but much more fan energy, because the air carries all the material.
 */
export const VRM = { grindingFactor: 0.52, fan: 7.5, separator: 0.5, other: 0.4 };
export interface EnergyItem { name: L; ball: number; vrm: number }
export function compareEnergy(d: Design): EnergyItem[] {
  const q = d.output;
  return [
    { name: l('Grinding', 'Mahlung'), ball: d.motorkW / q, vrm: (d.motorkW / q) * VRM.grindingFactor },
    { name: l('Fans', 'Ventilatoren'), ball: (d.fankW + d.separatorFankW) / q, vrm: VRM.fan },
    { name: l('Separator rotor', 'Sichterrotor'), ball: d.separatorkW / q, vrm: VRM.separator },
    { name: l('Transport and others', 'Transport und Sonstiges'), ball: d.elevatorkW / q, vrm: VRM.other },
  ];
}
export const VRM_TABLE: [L, L, L][] = [
  [l('How it grinds', 'Wie sie mahlt'), l('Many falling and rolling balls. Much energy becomes heat.', 'Viele fallende und rollende Kugeln. Viel Energie wird zu Wärme.'), l('Rollers press a material bed on a turning table.', 'Walzen pressen ein Materialbett auf einem drehenden Teller.')],
  [l('Drying', 'Trocknung'), l('Little hot gas possible, so only low feed moisture.', 'Wenig Heißgas möglich, daher nur geringe Aufgabefeuchte.'), l('Much hot gas, wet slag is possible.', 'Viel Heißgas, feuchter Hüttensand ist möglich.')],
  [l('Operation', 'Betrieb'), l('Robust and forgiving. Runs steadily for a long time.', 'Robust und gutmütig. Läuft lange gleichmäßig.'), l('Sensitive to a changing material bed, vibration trips possible.', 'Empfindlich bei wechselndem Materialbett, Abschaltung durch Schwingung möglich.')],
  [l('Wear', 'Verschleiß'), l('Balls are added while the plant runs its normal schedule.', 'Kugeln werden im normalen Betrieb ergänzt.'), l('Rollers and table are rebuilt by welding or replaced.', 'Walzen und Teller werden aufgeschweißt oder ersetzt.')],
  [l('Product', 'Produkt'), l('Wide grain size range, familiar cement properties.', 'Breite Korngrößenverteilung, gewohnte Zementeigenschaften.'), l('Narrower range, fineness must be adjusted to get the same strength.', 'Engere Verteilung, Feinheit muss für gleiche Festigkeit angepasst werden.')],
  [l('Space and noise', 'Platz und Lärm'), l('Long building, loud.', 'Langes Gebäude, laut.'), l('Compact, less noise.', 'Kompakt, weniger Lärm.')],
];
export const STARTS: { name: L; current: number; torque: number; time: string; text: L }[] = [
  { name: l('Direct on line', 'Direkt am Netz'), current: 5.5, torque: 1.0, time: '3–6 s', text: l('Simple motor, but the grid voltage drops and the start is a shock. Low torque per ampere. Not usual for this size.', 'Einfacher Motor, aber die Netzspannung bricht ein und der Start ist ein Stoß. Wenig Drehmoment pro Ampere. Bei dieser Größe nicht üblich.') },
  { name: l('Slip-ring motor with liquid starter', 'Schleifringläufer mit Flüssigkeitsanlasser'), current: 1.6, torque: 1.6, time: '10–20 s', text: l('Resistance in the rotor circuit gives high torque with low current. The heat goes into the liquid, so only a few starts per hour are possible.', 'Widerstand im Läuferkreis gibt hohes Drehmoment bei kleinem Strom. Die Wärme geht in die Flüssigkeit, daher nur wenige Starts pro Stunde.') },
  { name: l('Frequency converter (VFD)', 'Frequenzumrichter (VFD)'), current: 1.5, torque: 1.5, time: '10–30 s', text: l('Smooth start, free speed, exact torque control. Load sharing is easy with two pinions. Needs more space and money and must handle harmonics.', 'Sanfter Start, freie Drehzahl, genaue Drehmomentregelung. Lastverteilung bei zwei Ritzeln ist einfach. Braucht mehr Platz und Geld, Oberschwingungen müssen beherrscht werden.') },
];
