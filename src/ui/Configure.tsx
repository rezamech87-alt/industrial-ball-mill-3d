import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Upload, Wand2 } from 'lucide-react';
import { fmt, l } from '../i18n';
import { engine, useStore } from '../store/store';
import { driveBlocked, hasErrors, motorBlocked, RANGES, validate } from '../config/compatibility';
import { DEFAULT_CONFIG, isTwoChamber, isWet, MATERIALS, presetForMill } from '../config/defaults';
import { deriveDesign } from '../config/design';
import { fitDrive } from '../config/fit';
import { exportState, importConfig } from '../io/json';
import type { Config, DriveType, GearDesign, GearMake, MaterialId, MillType, MotorType, SupportType } from '../config/types';
import { DESIGNS, DRIVES, MAKES, MILLS, MOTORS, SUPPORTS } from './text';
import { Button, Note, NumberField, Row, Section, Select, Slider, useT } from './kit';

type Num = { [K in keyof Config]: Config[K] extends number ? K : never }[keyof Config];
const UNITS: Partial<Record<Num, string>> = { D: 'm', L1: 'm', L2: 'm', bulkDensity: 't/m³', motorRpm: 'rpm', motorKW: 'kW', module: 'mm', faceWidth: 'mm', pressureAngle: '°', Wi: 'kWh/t', F80: 'µm', P80: 'µm', density: 'g/cm³', airVelocity: 'm/s', waterHeat: 'kW', evaporationHeat: 'kJ/kg', ballWear: 'g/t', emptyMass: 't', materialMass: 't', bearingD: 'm', bearingW: 'm' };
const NAME = new Map(RANGES.map((r) => [r[0], r[3]]));

export function Configure() {
  const t = useT(), s = useStore(), lang = s.lang, file = useRef<HTMLInputElement>(null);
  const [c, setC] = useState<Config>(s.config);
  useEffect(() => setC(s.config), [s.config]);
  const messages = useMemo(() => validate(c), [c]), bad = hasErrors(messages), d = useMemo(() => (bad ? null : deriveDesign(c)), [c, bad]);
  const put = (p: Partial<Config>) => setC((x) => ({ ...x, ...p }));
  const field = (k: Num, name = NAME.get(k) ?? l('Length of chamber 2', 'Länge Kammer 2')) => <NumberField key={k} label={t(name)} unit={UNITS[k] ?? ''} value={c[k]} onChange={(v) => put({ [k]: v })} />;
  const mill = (m: MillType) => setC((x) => { const n = presetForMill(m, x); return motorBlocked(n.drive, n.motor) ? { ...n, motor: 'vfd' } : n; });
  const changed = JSON.stringify(c) !== JSON.stringify(s.config), geared = c.drive === 'single' || c.drive === 'dual';
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(exportState(engine), null, 2)], { type: 'application/json' })); a.download = 'ball-mill-state.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
  const load = async (f: File | undefined) => { if (!f) return; const r = importConfig(await f.text()); if ('error' in r) s.notify(r.error); else { s.applyConfig(r.config); s.notify(l('Configuration loaded.', 'Konfiguration geladen.')); } if (file.current) file.current.value = ''; };
  return <>
    <Section title={t(l('Machine', 'Maschine'))}>
      <Select label={t(l('Mill type', 'Mühlentyp'))} value={c.millType} onChange={mill} options={(Object.keys(MILLS) as MillType[]).map((m) => ({ id: m, name: `${m}: ${t(MILLS[m].short)}` }))} />
      <Select label={t(l('Drive', 'Antrieb'))} value={c.drive} onChange={(v: DriveType) => put({ drive: v, ...(motorBlocked(v, c.motor) ? { motor: 'vfd' as const } : {}) })} options={(Object.keys(DRIVES) as DriveType[]).map((x) => ({ id: x, name: t(DRIVES[x].short), disabled: !!driveBlocked(c.millType, x) }))} />
      <Select label={t(l('Motor', 'Motor'))} value={c.motor} onChange={(v: MotorType) => put({ motor: v })} options={(Object.keys(MOTORS) as MotorType[]).map((x) => ({ id: x, name: t(MOTORS[x]), disabled: !!motorBlocked(c.drive, x) }))} />
      <Select label={t(l('Support', 'Lagerung'))} value={c.support} onChange={(v: SupportType) => put({ support: v })} options={(Object.keys(SUPPORTS) as SupportType[]).map((x) => ({ id: x, name: t(SUPPORTS[x].name) }))} />
      {driveBlocked(c.millType, 'central') && <Note>{t(driveBlocked(c.millType, 'central')!)}</Note>}
      {c.drive === 'gearless' && <Note>{t(motorBlocked('gearless', 'slipring')!)}</Note>}
    </Section>
    <Section title={t(l('Material', 'Material'))}>
      <Select label={t(l('Material', 'Material'))} value={c.material} onChange={(m: MaterialId) => { const x = MATERIALS[m]; put({ material: m, Wi: x.Wi, density: x.density, F80: x.F80, P80: x.P80, ballWear: x.wear }); }} options={(Object.keys(MATERIALS) as MaterialId[]).filter((m) => MATERIALS[m].wet === isWet(c.millType)).map((m) => ({ id: m, name: t(MATERIALS[m].name) }))} />
      {field('Wi')}{field('F80')}{field('P80')}
    </Section>
    <Section title={t(l('Mill', 'Mühle'))}>
      {field('D')}{field('L1', isTwoChamber(c.millType) ? undefined : l('Effective length', 'Wirksame Länge'))}{isTwoChamber(c.millType) && field('L2')}
      <Slider label={t(l('Filling degree', 'Füllungsgrad'))} min={15} max={45} unit="%" value={Math.round(c.J * 100)} onChange={(v) => put({ J: v / 100 })} />
      <Slider label={t(l('Liner wear (0 = new)', 'Panzerungsverschleiß (0 = neu)'))} min={0} max={100} step={10} unit="%" value={Math.round(c.linerWear * 100)} onChange={(v) => put({ linerWear: v / 100 })} />
      <Grading title={t(isTwoChamber(c.millType) ? l('Balls in chamber 1, mass %', 'Kugeln in Kammer 1, Masse-%') : l('Balls, mass %', 'Kugeln, Masse-%'))} value={c.grading1} onChange={(g) => put({ grading1: g })} />
      {isTwoChamber(c.millType) && <Grading title={t(l('Balls in chamber 2, mass %', 'Kugeln in Kammer 2, Masse-%'))} value={c.grading2} onChange={(g) => put({ grading2: g })} />}
    </Section>
    <Section title={t(l('Drive train', 'Antriebsstrang'))} aside={<Button onClick={() => { try { setC((x) => fitDrive(x)); } catch { s.notify(l('Please correct the mill size first.', 'Bitte zuerst die Mühlengröße korrigieren.')); } }} title={t(l('Scale gear, gearbox and motor from the reference mill', 'Verzahnung, Getriebe und Motor von der Referenzmühle skalieren'))}><Wand2 size={14} />{t(l('Fit to mill size', 'An Mühle anpassen'))}</Button>}>
      {field('motorKW')}{field('motorRpm')}
      {geared && <>{(['z1', 'z2', 'z3', 'z4', 'girthTeeth', 'pinionTeeth', 'module', 'faceWidth'] as Num[]).map((k) => field(k))}
        <Select label={t(l('Girth gear parts', 'Teilung Zahnkranz'))} value={c.girthDesign} onChange={(v: GearDesign) => put({ girthDesign: v })} options={(Object.keys(DESIGNS) as GearDesign[]).map((x) => ({ id: x, name: t(DESIGNS[x].name) }))} />
        <Select label={t(l('Girth gear made as', 'Herstellung Zahnkranz'))} value={c.girthMake} onChange={(v: GearMake) => put({ girthMake: v })} options={(Object.keys(MAKES) as GearMake[]).map((x) => ({ id: x, name: t(MAKES[x].name) }))} /></>}
      <details className="mt-2"><summary className="text-mute">{t(l('More input values', 'Weitere Eingabewerte'))}</summary>{(['bulkDensity', 'pressureAngle', 'etaGirth', 'etaGearbox', 'correction', 'K', 'density', 'airVelocity', 'waterHeat', 'evaporationHeat', 'ballWear', 'emptyMass', 'materialMass', 'bearingD', 'bearingW'] as Num[]).map((k) => field(k))}</details>
    </Section>
    <Section title={t(l('Result', 'Ergebnis'))}>
      {messages.map((m) => <Note key={m.text.en} tone={m.level}>{t(m.text)}</Note>)}
      {d && <div data-testid="config-result">
        <Row name={t(l('Critical speed', 'Kritische Drehzahl'))} value={`${fmt(d.criticalRpm, 2, lang)} rpm`} /><Row name={t(l('Mill speed', 'Mühlendrehzahl'))} value={`${fmt(d.millRpm, 2, lang)} rpm (${fmt(d.relSpeed * 100, 1, lang)} %)`} />
        <Row name={t(l('Ball charge', 'Kugelfüllung'))} value={`${fmt(d.balls, 1, lang)} t`} /><Row name={t(l('Net power', 'Nettoleistung'))} value={`${fmt(d.netkW, 0, lang)} kW`} /><Row name={t(l('Mill torque', 'Mühlendrehmoment'))} value={`${fmt(d.torque, 0, lang)} kNm`} />
        <Row name={t(l('Motor load', 'Motorauslastung'))} value={`${fmt(d.motorLoad * 100, 1, lang)} %`} tone={d.motorLoad > 1 ? 'bad' : undefined} />
        {d.geared && <Row name={t(l('Tooth force per pinion Ft / Fr', 'Zahnkraft je Ritzel Ft / Fr'))} value={`${fmt(d.ft, 0, lang)} / ${fmt(d.fr, 0, lang)} kN`} />}
        <Row name={t(l('Output', 'Durchsatz'))} value={`${fmt(d.output, 1, lang)} t/h`} tone="main" />{d.closed && <Row name={t(l('Circulation factor', 'Umlaufzahl'))} value={fmt(d.circulation, 2, lang)} />}
        {d.airFlow > 0 && <Row name={t(l('Ventilation', 'Belüftung'))} value={`${fmt(d.airFlow, 0, lang)} m³/h`} />}<Row name={t(l('Energy, whole circuit', 'Energie, ganzer Kreislauf'))} value={`${fmt(d.plantEnergy, 1, lang)} kWh/t`} tone="main" />
      </div>}
      {d && d.motorLoad > 1 && <Note tone="warning">{t(l('The motor is too small for this mill. Use "Fit to mill size" or raise the motor power.', 'Der Motor ist zu klein für diese Mühle. „An Mühle anpassen“ nutzen oder die Motorleistung erhöhen.'))}</Note>}
      <div className="mt-2 flex flex-wrap gap-1.5"><Button kind="main" disabled={bad || !changed || (d?.motorLoad ?? 2) > 1.15} onClick={() => { if (s.applyConfig(c)) s.notify(l('New machine is built and running.', 'Neue Maschine ist aufgebaut und läuft.')); }}>{t(l('Build this machine in 3D', 'Diese Maschine in 3D aufbauen'))}</Button><Button onClick={() => { s.applyConfig(DEFAULT_CONFIG); setC(DEFAULT_CONFIG); }}>{t(l('Reference mill', 'Referenzmühle'))}</Button></div>
      <p className="mt-2 text-[13px] text-mute">{t(l('Preliminary educational calculations, not a selection or quotation.', 'Vorläufige Berechnungen zum Lernen, keine Auslegung und kein Angebot.'))}</p>
    </Section>
    <Section title={t(l('Save and load', 'Speichern und laden'))}>
      <p className="mb-2 text-[13px] text-mute">{t(l('The JSON file holds configuration, material flow, energy and condition. Other simulators can read it.', 'Die JSON-Datei enthält Konfiguration, Materialfluss, Energie und Zustand. Andere Simulatoren können sie lesen.'))}</p>
      <div className="flex gap-1.5"><Button onClick={save}><Download size={15} />{t(l('Export JSON', 'JSON exportieren'))}</Button><Button onClick={() => file.current?.click()}><Upload size={15} />{t(l('Import JSON', 'JSON importieren'))}</Button><input ref={file} type="file" accept="application/json,.json" className="hidden" data-testid="import" onChange={(e) => void load(e.target.files?.[0])} /></div>
    </Section>
  </>;
}
function Grading({ title, value, onChange }: { title: string; value: Record<string, number>; onChange: (g: Record<string, number>) => void }) {
  const t = useT(), sum = Object.values(value).reduce((a, b) => a + b, 0);
  return <fieldset className="mt-2"><legend className="text-mute">{title}</legend><div className="flex flex-wrap gap-1.5">{Object.entries(value).sort((a, b) => Number(b[0]) - Number(a[0])).map(([d, w]) => <label key={d} className="num text-center text-xs text-mute">{d} mm<input type="number" min={0} max={100} step={5} value={w} onChange={(e) => onChange({ ...value, [d]: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} className="mt-0.5 block w-13 rounded border border-line bg-ink px-1.5 py-0.5 text-right text-[13px] text-fog" /></label>)}</div>{sum !== 100 && <p className="text-[13px] text-torque">{t(l('Sum', 'Summe'))} {sum} %. {t(l('The simulator scales it to 100 %.', 'Der Simulator rechnet auf 100 % um.'))}</p>}</fieldset>;
}
