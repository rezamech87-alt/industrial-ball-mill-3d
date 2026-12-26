import { useState } from 'react';
import { fmt, l } from '../i18n';
import { engine, useStore } from '../store/store';
import { compareEnergy, STARTS, VRM_TABLE } from '../content/compare';
import { isWet } from '../config/defaults';
import type { DriveType, GearDesign, GearMake, MillType, SupportType } from '../config/types';
import { DESIGNS, DRIVES, MAKES, MILLS, SUPPORTS } from './text';
import { Button, Note, Row, Section, useT } from './kit';

const PAGES = [['vrm', l('Vertical roller mill', 'Vertikalmühle')], ['mill', l('Mill types', 'Mühlentypen')], ['drive', l('Drives', 'Antriebe')], ['start', l('Motor starting', 'Motoranlauf')], ['support', l('Bearing support', 'Lagerung')], ['gear', l('Girth gear designs', 'Zahnkranz-Bauarten')]] as const;
export default function Compare() {
  const t = useT(), [page, setPage] = useState<(typeof PAGES)[number][0]>('vrm');
  return <><div className="flex flex-wrap gap-1 p-3 pb-0">{PAGES.map(([id, n]) => <Button key={id} active={page === id} onClick={() => setPage(id)} className="!min-h-7 !text-[12.5px]">{t(n)}</Button>)}</div>
    {page === 'vrm' && <Vrm />}
    {page === 'mill' && <Pros items={(Object.keys(MILLS) as MillType[]).map((k) => [MILLS[k], k === engine.config.millType])} />}
    {page === 'drive' && <Pros items={(Object.keys(DRIVES) as DriveType[]).map((k) => [DRIVES[k], k === engine.config.drive])} />}
    {page === 'support' && <Pros items={(Object.keys(SUPPORTS) as SupportType[]).map((k) => [SUPPORTS[k], k === engine.config.support])} />}
    {page === 'start' && <Starts />}
    {page === 'gear' && <Section title={t(l('Girth gear designs', 'Zahnkranz-Bauarten'))}>{[...(Object.keys(DESIGNS) as GearDesign[]).map((k) => DESIGNS[k]), ...(Object.keys(MAKES) as GearMake[]).map((k) => MAKES[k])].map((x) => <div key={x.name.en} className="border-b border-line/50 py-2 last:border-0"><h4 className="font-semibold">{t(x.name)}</h4><p className="text-fog/90">{t(x.text)}</p></div>)}</Section>}
  </>;
}
function Pros({ items }: { items: [{ name: { en: string; de: string }; good: { en: string; de: string }; limit: { en: string; de: string } }, boolean][] }) {
  const t = useT();
  return <Section title={t(l('Advantages and limits', 'Vorteile und Grenzen'))}>{items.map(([x, on]) => <div key={x.name.en} className="border-b border-line/50 py-2 last:border-0"><h4 className={`font-semibold ${on ? 'text-torque' : ''}`}>{t(x.name)}{on && <span className="font-normal text-mute"> ({t(l('on screen', 'gezeigt'))})</span>}</h4><p><span className="text-good">{t(l('Good', 'Vorteil'))}: </span>{t(x.good)}</p><p><span className="text-bad">{t(l('Limit', 'Grenze'))}: </span>{t(x.limit)}</p></div>)}</Section>;
}
function Vrm() {
  const t = useT(), lang = useStore((s) => s.lang), items = compareEnergy(engine.design), a = items.reduce((s, x) => s + x.ball, 0), b = items.reduce((s, x) => s + x.vrm, 0), max = Math.max(...items.flatMap((x) => [x.ball, x.vrm]));
  if (isWet(engine.config.millType)) return <Section title={t(l('Ball mill and vertical roller mill', 'Kugelmühle und Vertikalmühle'))}><Note>{t(l('This comparison is made for dry cement. Choose mill type A or B in the top bar.', 'Dieser Vergleich gilt für trockenen Zement. Oben Mühlentyp A oder B wählen.'))}</Note></Section>;
  return <Section title={t(l('Ball mill and vertical roller mill', 'Kugelmühle und Vertikalmühle'))}>
    <Note tone="warning">{t(l('Illustrative figures. Same product, same fineness, fan power included.', 'Beispielhafte Werte. Gleiches Produkt, gleiche Feinheit, Ventilatorleistung enthalten.'))}</Note>
    {items.map((x) => <div key={x.name.en} className="py-1.5"><p className="text-mute">{t(x.name)}</p>{([[l('Ball mill', 'Kugelmühle'), x.ball, 'bg-[#d9771f]'], [l('Roller mill', 'Vertikalmühle'), x.vrm, 'bg-[#3f8fc4]']] as const).map(([n, v, bg]) => <div key={n.en} className="mb-0.5 grid grid-cols-[6.5rem_1fr_3rem] items-center gap-2"><span className="text-[13px]">{t(n)}</span><span className="h-3"><span className={`block h-full rounded-r ${bg}`} style={{ width: `${(v / max) * 100}%`, minWidth: 2 }} /></span><span className="num text-right font-semibold">{fmt(v, 1, lang)}</span></div>)}</div>)}
    <div className="mt-1 border-t border-line pt-1" data-testid="vrm-total"><Row name={t(l('Total ball mill', 'Summe Kugelmühle'))} value={`${fmt(a, 1, lang)} kWh/t`} /><Row name={t(l('Total roller mill', 'Summe Vertikalmühle'))} value={`${fmt(b, 1, lang)} kWh/t`} /><Row name={t(l('Difference', 'Unterschied'))} value={`${fmt((1 - b / a) * 100, 0, lang)} %`} tone="main" /></div>
    <table className="mt-3 w-full text-[13px]"><thead><tr className="text-left text-mute"><th className="py-1 pr-2 font-medium" /><th className="pr-2 font-medium">{t(l('Ball mill', 'Kugelmühle'))}</th><th className="font-medium">{t(l('Vertical roller mill', 'Vertikalmühle'))}</th></tr></thead><tbody>{VRM_TABLE.map(([n, x, y]) => <tr key={n.en} className="border-t border-line/60 align-top"><th className="py-1.5 pr-2 text-left font-medium">{t(n)}</th><td className="py-1.5 pr-2">{t(x)}</td><td className="py-1.5">{t(y)}</td></tr>)}</tbody></table>
  </Section>;
}
function Starts() {
  const t = useT(), lang = useStore((s) => s.lang);
  return <Section title={t(l('Three ways to start a mill motor', 'Drei Arten, einen Mühlenmotor zu starten'))}>
    <p className="mb-2">{t(l('A mill needs its highest torque right at the start: the charge must first be lifted up to the angle where it breaks loose. Typical, illustrative values:', 'Eine Mühle braucht das höchste Drehmoment gleich beim Anlauf: Die Füllung muss erst bis zu dem Winkel angehoben werden, an dem sie sich löst. Typische, beispielhafte Werte:'))}</p>
    {STARTS.map((x) => <div key={x.name.en} className="border-b border-line/50 py-2 last:border-0"><h4 className="font-semibold">{t(x.name)}</h4><Row name={t(l('Starting current', 'Anlaufstrom'))} value={`${fmt(x.current, 1, lang)} × ${t(l('rated', 'Nennwert'))}`} /><Row name={t(l('Starting torque', 'Anlaufmoment'))} value={`${fmt(x.torque, 1, lang)} × ${t(l('rated', 'Nennwert'))}`} /><Row name={t(l('Starting time', 'Anlaufzeit'))} value={x.time} /><p className="mt-1 text-fog/90">{t(x.text)}</p></div>)}
  </Section>;
}
