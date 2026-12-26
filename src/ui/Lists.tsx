import { useState } from 'react';
import { Search } from 'lucide-react';
import { l, type L } from '../i18n';
import { engine, useStore } from '../store/store';
import { applyView, viewForPart } from '../store/actions';
import { componentOf } from '../content/components';
import type { PartId } from '../content/parts';
import { FAULT_GROUPS, FAULTS, type FaultGroup } from '../content/faults';
import { FAULT_IDS, faultUnavailable, type FaultId } from '../sim/faults';
import { sceneRef } from '../scene/Scene';
import { GLOSSARY } from '../content/glossary';
import { Button, Note, Section, Slider, useT } from './kit';

const TREE: [L, PartId[]][] = [
  [l('Mill body', 'Mühlenkörper'), ['shell', 'heads', 'feed', 'dischargeHousing', 'foundation']],
  [l('Inside the mill', 'In der Mühle'), ['liner1', 'liner2', 'diaphragm', 'dischargeDiaphragm', 'balls']],
  [l('Bearings and lubrication', 'Lager und Schmierung'), ['mainBearings', 'slideShoes', 'lube']],
  [l('Girth gear drive', 'Zahnkranzantrieb'), ['girthGear', 'pinion', 'pinionBearings', 'gearGuard', 'spray']],
  [l('Gearbox and couplings', 'Getriebe und Kupplungen'), ['lsCoupling', 'gearbox', 'gears', 'hsCoupling', 'planetary', 'torsionShaft', 'auxDrive']],
  [l('Motor', 'Motor'), ['motor', 'stator', 'rotor', 'slipRings', 'starter', 'ringMotor']],
  [l('Circuit around the mill', 'Kreislauf um die Mühle'), ['elevator', 'separator', 'returnLine', 'filter', 'fan', 'water', 'sump']],
  [l('Access and control', 'Zugang und Steuerung'), ['platforms', 'cabinet']],
];
function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <label className="m-3 flex items-center gap-2 rounded border border-line bg-ink px-2 py-1"><Search size={15} className="text-mute" /><span className="sr-only">{label}</span><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} className="w-full bg-transparent outline-none placeholder:text-mute" /></label>;
}
const hit = (q: string, ...x: L[]) => { const k = q.trim().toLowerCase(); return !k || x.some((y) => y.en.toLowerCase().includes(k) || y.de.toLowerCase().includes(k)); };

export function Components() {
  const t = useT(), selected = useStore((s) => s.selected), [q, setQ] = useState(''), [move, setMove] = useState(true);
  const present = sceneRef.machine?.bounds;
  const groups = TREE.map(([name, ids]) => [name, ids.filter((p) => (p === 'balls' || !present || present.has(p)) && hit(q, componentOf(p, engine.config.drive).name, componentOf(p, engine.config.drive).does))] as const).filter(([, ids]) => ids.length);
  return <>
    <SearchBox value={q} onChange={setQ} label={t(l('Search component', 'Bauteil suchen'))} />
    <label className="mx-3 mb-1 flex items-center gap-2 text-[13px] text-mute"><input type="checkbox" checked={move} onChange={(e) => setMove(e.target.checked)} />{t(l('Move the camera to the component', 'Kamera zum Bauteil bewegen'))}</label>
    {groups.map(([name, ids]) => <Section key={name.en} title={t(name)}><ul className="-mx-1">{ids.map((p) => <li key={p}><button type="button" aria-pressed={selected === p} onClick={() => { if (move) applyView(viewForPart(p)); useStore.getState().select(p); useStore.getState().set({ rightOpen: true }); }} className={`w-full rounded px-2 py-1 text-left ${selected === p ? 'bg-torque/20 text-torque' : 'hover:bg-raise'}`}>{t(componentOf(p, engine.config.drive).name)}</button></li>)}</ul></Section>)}
    {!groups.length && <p className="px-3 text-mute">{t(l('Nothing found. Try another word, in English or German.', 'Nichts gefunden. Anderes Wort versuchen, auf Deutsch oder Englisch.'))}</p>}
  </>;
}

export function Faults() {
  const t = useT(), s = useStore(), id = engine.faultId, f = id ? FAULTS[id] : null;
  const pick = (x: FaultId) => {
    const cold = x === 'frozenCharge';
    if (cold) { engine.reset(false); s.notify(l('The mill now stands still with a frozen charge. Press "Start mill" under Operate.', 'Die Mühle steht jetzt mit festgebackener Füllung. Unter „Betrieb“ auf „Mühle starten“ drücken.')); }
    s.setFault(x); applyView(FAULTS[x].view); s.set({ selected: null, bottomOpen: true, paused: false });
  };
  return <>
    {f && id && <Section title={t(f.name)} aside={<Button onClick={() => { s.setFault(null); if (engine.tripReason || !engine.running) engine.reset(true); s.refresh(); }}>{t(l('Remove fault', 'Fehler entfernen'))}</Button>}>
      <Slider label={t(l('Severity', 'Stärke'))} min={10} max={100} step={10} unit="%" value={Math.round(engine.severity * 100)} onChange={(v) => s.setFault(id, v / 100)} />
      <div className="my-2 flex gap-1.5"><Button onClick={() => applyView(f.view)}>{t(l('Show affected part', 'Betroffenes Teil zeigen'))}</Button><Button active={s.timeFactor === 20} onClick={() => s.set({ timeFactor: s.timeFactor === 20 ? 1 : 20 })}>{t(l('Watch faster (20×)', 'Schneller ansehen (20×)'))}</Button></div>
      <dl className="space-y-1.5">{([[l('Part', 'Bauteil'), componentOf(f.part, engine.config.drive).name], [l('Cause', 'Ursache'), f.cause], [l('What you notice', 'Was man bemerkt'), f.symptoms], [l('Effect on output and energy', 'Wirkung auf Durchsatz und Energie'), f.effect], [l('What to look at', 'Worauf man schaut'), f.inspect], [l('Response of the simulator', 'Reaktion des Simulators'), f.response]] as [L, L][]).map(([a, b]) => <div key={a.en}><dt className="text-[13px] text-mute">{t(a)}</dt><dd>{t(b)}</dd></div>)}</dl>
      <Note>{t(l('General information for learning. No maintenance instruction. All fault effects are illustrative.', 'Allgemeine Information zum Lernen. Keine Wartungsanleitung. Alle Fehlerwirkungen sind beispielhaft.'))}</Note>
    </Section>}
    {(Object.keys(FAULT_GROUPS) as FaultGroup[]).map((g) => <Section key={g} title={t(FAULT_GROUPS[g])}><ul className="-mx-1">{FAULT_IDS.filter((x) => FAULTS[x].group === g).map((x) => { const why = faultUnavailable(x, engine.config); return <li key={x}><button type="button" disabled={!!why} title={why ? t(why) : undefined} aria-pressed={id === x} onClick={() => pick(x)} className={`w-full rounded px-2 py-1 text-left disabled:cursor-not-allowed disabled:opacity-60 ${id === x ? 'bg-bad/20 text-bad' : 'hover:bg-raise'}`}>{t(FAULTS[x].name)}{why && <span className="block text-xs text-mute">{t(why)}</span>}</button></li>; })}</ul></Section>)}
  </>;
}

export function Glossary() {
  const t = useT(), [q, setQ] = useState('');
  const list = GLOSSARY.filter((g) => hit(q, g.term, g.text)).sort((a, b) => t(a.term).localeCompare(t(b.term)));
  return <><SearchBox value={q} onChange={setQ} label={t(l('Search term', 'Begriff suchen'))} />
    <dl className="px-3 pb-4">{list.map((g) => <div key={g.term.de} className="border-b border-line/60 py-2"><dt className="font-semibold">{g.term.en} <span className="font-normal text-mute">/</span> <span lang="de" className="text-torque">{g.term.de}</span></dt><dd className="text-fog/90">{t(g.text)}</dd></div>)}</dl>
    {!list.length && <p className="px-3 text-mute">{t(l('Nothing found. Try another word, in English or German.', 'Nichts gefunden. Anderes Wort versuchen, auf Deutsch oder Englisch.'))}</p>}</>;
}
