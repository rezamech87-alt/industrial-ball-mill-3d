import { l, fmt } from '../i18n';
import { engine, useStore } from '../store/store';
import { applyView } from '../store/actions';
import { componentOf } from '../content/components';
import { COVERS } from '../content/parts';
import { SENSORS } from '../content/sensors';
import { DESIGNS, MAKES } from './text';
import { Bar, Button, Note, Row, Section, Slider, useT } from './kit';

export function Details() {
  const t = useT(), s = useStore(), p = s.selected, d = engine.design, lang = s.lang;
  const whole = <Section title={t(l('Transparency', 'Transparenz'))}>
    {p && <><Slider label={t(l('This component', 'Dieses Bauteil'))} min={0} max={100} step={5} unit="%" value={s.partTransparency[p] ?? (s.transparent && COVERS.has(p) ? s.coverTransparency : 0)} onChange={(v) => s.set({ partTransparency: { ...s.partTransparency, [p]: v } })} /></>}
    <Slider label={t(l('All covers of the machine', 'Alle Verkleidungen der Maschine'))} min={0} max={100} step={5} unit="%" value={s.transparent ? s.coverTransparency : 0} onChange={(v) => s.set({ coverTransparency: v, transparent: v > 0 })} />
    {Object.keys(s.partTransparency).length > 0 && <Button onClick={() => s.set({ partTransparency: {} })}>{t(l('Reset single components', 'Einzelne Bauteile zurücksetzen'))}</Button>}
  </Section>;
  if (p) {
    const c = componentOf(p, engine.config.drive), live = c.live?.(engine) ?? [];
    return <>
      <Section title={t(c.name)} aside={<Button onClick={() => s.select(null)}>{t(l('Close', 'Schließen'))}</Button>}>
        {live.length > 0 && <div className="mb-3" data-testid="live">{live.map(([n, v]) => <Row key={n.en} name={t(n)} value={v(lang)} tone="main" />)}</div>}
        {([[l('Function', 'Funktion'), c.does], [l('Construction', 'Aufbau'), c.built], [l('Why it matters', 'Warum es wichtig ist'), c.matters]] as const).map(([a, b]) => <div key={a.en} className="mb-2"><h4 className="text-[13px] text-mute">{t(a)}</h4><p>{t(b)}</p></div>)}
      </Section>
      {p === 'girthGear' && <GirthDetails />}
      {(p === 'liner1' || p === 'liner2') && <Section title={t(l('New and worn liners', 'Neue und verschlissene Panzerung'))}><div className="flex gap-1.5">{[0, 0.5, 1].map((w) => <Button key={w} active={engine.config.linerWear === w} onClick={() => { if (s.applyConfig({ ...engine.config, linerWear: w })) s.select(p); }}>{[t(l('New', 'Neu')), t(l('Half worn', 'Halb verschlissen')), t(l('Worn out', 'Verschlissen'))][w * 2]}</Button>)}</div><p className="mt-2 text-mute">{t(l('Compare the profile inside chamber 1 and watch lifting effect, power and output.', 'Das Profil in Kammer 1 vergleichen und dabei Hubwirkung, Leistung und Durchsatz beobachten.'))}</p><Button className="mt-2" onClick={() => { applyView('chamber1'); s.select(p); }}>{t(l('Look inside chamber 1', 'In Kammer 1 schauen'))}</Button></Section>}
      {whole}
    </>;
  }
  const sensors = SENSORS.filter((x) => !x.hidden?.(engine)), sel = sensors.find((x) => x.id === s.sensor);
  return <>
    <Section title={t(l('Measured values', 'Messwerte'))}>
      <p className="mb-1 text-[13px] text-mute">{t(l('Select a value to see where it is measured and what it tells you.', 'Einen Wert auswählen, um Messort und Bedeutung zu sehen.'))}</p>
      <ul>{sensors.map((x) => { const v = x.value(engine), out = x.limit !== undefined && (x.low ? engine.running && v < x.limit : v > x.limit); return <li key={x.id}><button type="button" aria-expanded={sel?.id === x.id} onClick={() => s.set({ sensor: sel?.id === x.id ? null : x.id })} className={`w-full rounded px-1 py-1 text-left hover:bg-raise ${sel?.id === x.id ? 'bg-raise' : ''}`}><span className="flex justify-between gap-2"><span>{t(x.name)}</span><span className={`num shrink-0 font-semibold ${out ? 'text-bad' : ''}`}>{fmt(v, x.digits, lang)} {x.unit}</span></span><Bar value={v} max={x.max} limit={x.limit} tone={out ? 'bad' : 'torque'} />{sel?.id === x.id && <span className="mt-1.5 block text-[13px] text-mute">{t(x.text)} {t(l('The blue marker in the 3D view shows the place.', 'Der blaue Marker in der 3D-Ansicht zeigt den Ort.'))}</span>}</button></li>; })}</ul>
    </Section>
    <Section title={t(l('Material and energy balance', 'Material- und Energiebilanz'))}><Balance /></Section>
    {whole}
    <Section title={t(l('This machine', 'Diese Maschine'))}>
      <Row name={t(l('Ball charge', 'Kugelfüllung'))} value={`${fmt(d.balls, 1, lang)} t`} /><Row name={t(l('Total ratio', 'Gesamtübersetzung'))} value={fmt(d.ratio, 2, lang)} /><Row name={t(l('Net power / motor power', 'Netto- / Motorleistung'))} value={`${fmt(d.netkW, 0, lang)} / ${fmt(d.motorkW, 0, lang)} kW`} /><Row name={t(l('Output', 'Durchsatz'))} value={`${fmt(d.output, 1, lang)} t/h`} />
      <p className="mt-2 text-[13px] text-mute">{t(l('Click any part in the 3D view to read about it.', 'Ein Teil in der 3D-Ansicht anklicken, um mehr zu erfahren.'))}</p>
    </Section>
  </>;
}
function Balance() {
  const t = useT(), lang = useStore((s) => s.lang), m = engine.material, f = m.flows, p = engine.plantPower(), q = f.product;
  const per = (v: number) => (q > 5 ? `${fmt(v / q, 1, lang)} kWh/t` : '–');
  return <div data-testid="balance">
    <Row name={t(l('Fresh feed', 'Frischgut'))} value={`${fmt(f.fresh, 1, lang)} t/h`} /><Row name={t(l('Returns', 'Grieße'))} value={`${fmt(f.returns, 1, lang)} t/h`} /><Row name={t(l('In chamber 1 / 2', 'In Kammer 1 / 2'))} value={`${fmt(m.chamber1, 1, lang)} / ${fmt(m.chamber2, 1, lang)} t`} /><Row name={t(l('To the separator', 'Zum Sichter'))} value={`${fmt(f.discharge, 1, lang)} t/h`} /><Row name={t(l('Product', 'Produkt'))} value={`${fmt(q, 1, lang)} t/h`} tone="main" />
    <Row name={t(l('In − out − change of stock', 'Zufuhr − Abfuhr − Bestandsänderung'))} value={`${fmt(Math.abs(m.balanceError) < 5e-4 ? 0 : m.balanceError, 3, lang)} t`} tone={Math.abs(m.balanceError) < 0.01 ? 'good' : 'bad'} />
    <Row name={t(l('Mill energy', 'Energie Mühle'))} value={per(p.mill)} /><Row name={t(l('Separator with fan', 'Sichter mit Ventilator'))} value={per(p.separator)} /><Row name={t(l('Mill fan', 'Mühlenventilator'))} value={per(p.fan)} /><Row name={t(l('Elevator', 'Becherwerk'))} value={per(p.elevator)} /><Row name={t(l('Total', 'Summe'))} value={per(p.total)} tone="main" />
  </div>;
}
function GirthDetails() {
  const t = useT(), s = useStore(), d = engine.design, c = engine.config, lang = s.lang;
  const mean = engine.temps.pinion.reduce((a, b) => a + b, 0) / 6, grow = (d.girthD * 0.75 * (mean - 28) * 1.2e-5) / 2;
  return <Section title={t(l('Teeth and contact', 'Zähne und Eingriff'))}>
    <Row name={t(l('Teeth, module, face width', 'Zähne, Modul, Zahnbreite'))} value={`${c.girthTeeth}, ${c.module}, ${c.faceWidth} mm`} /><Row name={t(l('Pitch diameter', 'Teilkreisdurchmesser'))} value={`${fmt(d.girthD, 0, lang)} mm`} /><Row name={t(l('Root clearance (0.25 × module)', 'Kopfspiel (0,25 × Modul)'))} value={`${fmt(0.25 * c.module, 2, lang)} mm`} /><Row name={t(l('Radial growth from heat, now', 'Radiale Wärmedehnung, jetzt'))} value={`${fmt(grow, 2, lang)} mm`} />
    <p className="my-2">{t(l('When the gear gets warm it grows towards the pinion and the clearance becomes smaller. So the cold mill needs a little more clearance and backlash than the teeth need when warm.', 'Wird der Zahnkranz warm, wächst er zum Ritzel hin und das Spiel wird kleiner. Deshalb braucht die kalte Mühle etwas mehr Kopf- und Flankenspiel als die Zähne im warmen Zustand.'))}</p>
    <p className="mb-2">{t(l('Radial runout: the gear is not round about the mill axis. Axial runout: it wobbles sideways. Both move the contact once per mill turn.', 'Rundlauffehler: Der Kranz läuft nicht rund um die Mühlenachse. Planlauffehler: Er taumelt seitlich. Beide verschieben das Tragbild einmal je Mühlenumdrehung.'))}</p>
    <p className="text-[13px] text-mute">{t(DESIGNS[c.girthDesign].name)}: {t(DESIGNS[c.girthDesign].text)}</p><p className="mt-1 text-[13px] text-mute">{t(MAKES[c.girthMake].name)}: {t(MAKES[c.girthMake].text)}</p>
    <Note>{t(l('Contact pattern and temperature profile are under Monitoring.', 'Tragbild und Temperaturprofil stehen unter „Überwachung“.'))}</Note>
  </Section>;
}
