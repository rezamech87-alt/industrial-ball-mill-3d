import { l, type L } from '../i18n';
import { isHunting } from '../engineering/drive';
import { J_MAX, J_MIN, relativeSpeed } from '../engineering/charge';
import type { Config, DriveType, MillType, MotorType } from './types';
import { isClosed, isTwoChamber, isWet, MATERIALS } from './defaults';
import { totalRatio } from './design';

export interface Message { level: 'error' | 'warning' | 'info'; text: L }

/** Why a drive cannot be used with a mill or motor. null = allowed. */
export function driveBlocked(mill: MillType, drive: DriveType): L | null {
  if (drive === 'central' && isWet(mill))
    return l('A central drive sits on the mill axis behind the outlet. In a wet mill the slurry leaves through the outlet trunnion, so the torsion shaft would close the outlet.',
      'Ein Zentralantrieb sitzt auf der Mühlenachse hinter dem Auslauf. Bei einer Nassmühle fließt der Schlamm durch den Auslaufhalszapfen, die Torsionswelle würde den Auslauf verschließen.');
  return null;
}
export function motorBlocked(drive: DriveType, motor: MotorType): L | null {
  if (drive === 'gearless' && motor === 'slipring')
    return l('A gearless ring motor turns as slowly as the mill. It needs a low-frequency converter. A slip-ring motor with liquid starter cannot do this.',
      'Ein getriebeloser Ringmotor dreht so langsam wie die Mühle. Er braucht einen Umrichter mit sehr niedriger Frequenz. Ein Schleifringläufermotor mit Flüssigkeitsanlasser kann das nicht.');
  return null;
}

type Range = [keyof Config, number, number, L];
export const RANGES: Range[] = [
  ['D', 2, 8, l('Internal diameter', 'Innendurchmesser')],
  ['L1', 2, 14, l('Length of chamber 1', 'Länge Kammer 1')],
  ['J', J_MIN, J_MAX, l('Filling degree', 'Füllungsgrad')],
  ['bulkDensity', 3, 5.5, l('Ball bulk density', 'Schüttdichte der Kugeln')],
  ['motorRpm', 300, 1800, l('Motor speed', 'Motordrehzahl')],
  ['motorKW', 200, 25000, l('Motor power', 'Motorleistung')],
  ['z1', 12, 60, l('Teeth z1', 'Zähnezahl z1')], ['z2', 12, 200, l('Teeth z2', 'Zähnezahl z2')],
  ['z3', 12, 60, l('Teeth z3', 'Zähnezahl z3')], ['z4', 12, 200, l('Teeth z4', 'Zähnezahl z4')],
  ['girthTeeth', 100, 420, l('Girth gear teeth', 'Zähnezahl Zahnkranz')],
  ['pinionTeeth', 17, 40, l('Pinion teeth', 'Zähnezahl Ritzel')],
  ['module', 12, 40, l('Module', 'Modul')], ['faceWidth', 300, 1200, l('Face width', 'Zahnbreite')],
  ['pressureAngle', 14, 25, l('Pressure angle', 'Eingriffswinkel')],
  ['etaGirth', 0.8, 1, l('Girth gear efficiency', 'Wirkungsgrad Zahnkranz')], ['etaGearbox', 0.8, 1, l('Gearbox efficiency', 'Wirkungsgrad Getriebe')],
  ['Wi', 3, 40, l('Bond work index', 'Bond-Arbeitsindex')], ['F80', 500, 30000, l('Feed size F80', 'Aufgabekorn F80')], ['P80', 15, 400, l('Product size P80', 'Produktfeinheit P80')],
  ['correction', 0.7, 2.5, l('Correction factor', 'Korrekturfaktor')], ['K', 300, 400, l('Ball size factor K', 'Kugelfaktor K')], ['density', 1.5, 6, l('Material density', 'Materialdichte')],
  ['airVelocity', 0, 3, l('Air velocity', 'Luftgeschwindigkeit')], ['waterHeat', 0, 5000, l('Heat to remove', 'Abzuführende Wärme')],
  ['evaporationHeat', 2000, 3000, l('Evaporation heat', 'Verdampfungswärme')], ['ballWear', 0, 2000, l('Ball wear', 'Kugelverschleiß')],
  ['emptyMass', 50, 1500, l('Empty mill mass', 'Leermasse der Mühle')], ['materialMass', 5, 300, l('Material in the mill', 'Material in der Mühle')],
  ['bearingD', 1, 6, l('Bearing diameter', 'Lagerdurchmesser')], ['bearingW', 0.2, 2, l('Bearing width', 'Lagerbreite')], ['linerWear', 0, 1, l('Liner wear', 'Panzerungsverschleiß')],
];
const INTEGER: (keyof Config)[] = ['z1', 'z2', 'z3', 'z4', 'girthTeeth', 'pinionTeeth'];

/** Checks a configuration. Any "error" means that it must not be used. */
export function validate(c: Config): Message[] {
  const out: Message[] = [];
  const err = (en: string, de: string) => out.push({ level: 'error', text: l(en, de) });
  const warn = (en: string, de: string) => out.push({ level: 'warning', text: l(en, de) });

  for (const [key, min, max, name] of RANGES) {
    const v = c[key] as number;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)
      err(`${name.en}: allowed range is ${min} to ${max}.`, `${name.de}: zulässiger Bereich ist ${min} bis ${max}.`);
    else if (INTEGER.includes(key) && !Number.isInteger(v)) err(`${name.en} must be a whole number.`, `${name.de} muss eine ganze Zahl sein.`);
  }
  if (isTwoChamber(c.millType) && !(c.L2 >= 2 && c.L2 <= 16)) err('Length of chamber 2: allowed range is 2 to 16.', 'Länge Kammer 2: zulässiger Bereich ist 2 bis 16.');
  if (!isTwoChamber(c.millType) && c.L2 !== 0) err('A single-chamber mill has no chamber 2.', 'Eine Einkammermühle hat keine Kammer 2.');
  const d = driveBlocked(c.millType, c.drive); if (d) out.push({ level: 'error', text: d });
  const m = motorBlocked(c.drive, c.motor); if (m) out.push({ level: 'error', text: m });
  if (MATERIALS[c.material]?.wet !== isWet(c.millType)) err('This material does not fit the mill type (dry cement or wet ore).', 'Dieses Material passt nicht zum Mühlentyp (trockener Zement oder nasses Erz).');
  if (c.P80 >= c.F80) err('The product must be finer than the feed (P80 below F80).', 'Das Produkt muss feiner sein als die Aufgabe (P80 kleiner als F80).');
  if (isClosed(c.millType) && !(c.sieveG < c.sieveA && c.sieveA < c.sieveF && c.sieveG >= 0 && c.sieveF <= 100))
    err('Sieve values must follow returns < separator feed < fines.', 'Die Siebwerte müssen Grieße < Sichteraufgabe < Feingut erfüllen.');
  if (out.some((x) => x.level === 'error')) return out;

  const rpm = c.motorRpm / totalRatio(c);
  const rel = relativeSpeed(rpm, c.D);
  if (rel >= 1.4) err('The mill would turn far above its critical speed. Change the ratio.', 'Die Mühle würde weit über der kritischen Drehzahl laufen. Bitte Übersetzung ändern.');
  else if (rel > 0.82) warn('Above 82 % of critical speed the balls hit the bare liner.', 'Über 82 % der kritischen Drehzahl treffen die Kugeln die blanke Panzerung.');
  else if (rel < 0.65) warn('Below 65 % of critical speed the ball charge is lifted too little.', 'Unter 65 % der kritischen Drehzahl wird die Kugelfüllung zu wenig angehoben.');
  if (c.drive === 'single' || c.drive === 'dual') {
    const pd = (c.module * c.girthTeeth) / 1000;
    if (pd < c.D * 1.15 + 0.35) err('The girth gear is too small to fit around the mill shell.', 'Der Zahnkranz ist zu klein für den Mühlenmantel.');
    if (pd > c.D * 2.2) err('The girth gear is much too large for this mill.', 'Der Zahnkranz ist viel zu groß für diese Mühle.');
    if (!isHunting(c.girthTeeth, c.pinionTeeth)) warn('Girth gear and pinion teeth have a common factor. The same teeth meet again and again, so wear is uneven.', 'Zahnkranz und Ritzel haben einen gemeinsamen Teiler. Dieselben Zähne treffen sich immer wieder, der Verschleiß wird ungleichmäßig.');
    const ratio = c.girthTeeth / c.pinionTeeth;
    if (ratio < 6 || ratio > 16) warn('The girth gear ratio is outside the usual range of about 6 to 16.', 'Die Zahnkranzübersetzung liegt außerhalb des üblichen Bereichs von etwa 6 bis 16.');
    if (c.faceWidth > c.module * c.pinionTeeth * 1.6) warn('The pinion is very wide for its diameter. Even contact over the face becomes difficult.', 'Das Ritzel ist sehr breit für seinen Durchmesser. Gleichmäßiges Tragen wird schwierig.');
  }
  if (c.drive === 'gearless' && c.D < 5.5) warn('Gearless ring motors are used for very large mills. For this size it is shown for learning only.', 'Getriebelose Ringmotoren werden bei sehr großen Mühlen eingesetzt. Für diese Größe wird er nur zu Lernzwecken gezeigt.');
  if (c.drive === 'dual' && c.motor === 'slipring') out.push({ level: 'info', text: l('Dual pinion with slip-ring motors: load is shared through the slip of both motors. A VFD shares more accurately.', 'Doppelritzel mit Schleifringläufermotoren: Die Last teilt sich über den Schlupf beider Motoren auf. Ein Umrichter teilt genauer.') });
  if (c.J > 0.4) warn('Above about 40 % filling the power no longer rises.', 'Über etwa 40 % Füllungsgrad steigt die Leistung nicht mehr.');
  if (isTwoChamber(c.millType)) {
    const ld = (c.L1 + c.L2) / c.D;
    if (ld < 2 || ld > 4.5) warn('Two-chamber cement mills usually have a length/diameter ratio of about 3.', 'Zweikammer-Zementmühlen haben meist ein Verhältnis Länge/Durchmesser von etwa 3.');
  }
  return out;
}
export const hasErrors = (m: Message[]) => m.some((x) => x.level === 'error');
