import { useEffect, useState } from 'react';
import { fmt, l } from '../i18n';
import { engine, useStore } from '../store/store';
import { CALCULATORS, type Calculator } from '../content/calculators';
import { InputError } from '../engineering/guard';
import { Button, Note, NumberField, Row, Section, useT } from './kit';

const start = (c: Calculator) => Object.fromEntries(c.fields.map((f) => [f.key, Number(f.from(engine.config, engine.design).toPrecision(6))]));
function Calc({ calc }: { calc: Calculator }) {
  const t = useT(), config = useStore((s) => s.config), lang = useStore((s) => s.lang), [v, setV] = useState(() => start(calc));
  useEffect(() => setV(start(calc)), [config, calc]);
  let out: ReturnType<Calculator['compute']> = [], wrong = false;
  try { out = calc.compute(v); wrong = out.some((r) => !Number.isFinite(r.value)); } catch (e) { if (!(e instanceof InputError)) throw e; wrong = true; }
  return <Section title={t(calc.name)} aside={<Button onClick={() => setV(start(calc))}>{t(l('Values of the mill', 'Werte der Mühle'))}</Button>}>
    <p className="num mb-2 rounded bg-ink/60 px-2 py-1.5 text-[14px] leading-relaxed">{calc.formulas.map((f) => <span key={f} className="block">{f}</span>)}</p>
    {calc.fields.map((f) => <NumberField key={f.key} label={t(f.name)} unit={f.unit === '–' ? '' : f.unit} value={v[f.key]} onChange={(x) => setV((o) => ({ ...o, [f.key]: x }))} />)}
    <div className="mt-2 border-t border-line pt-1">{wrong ? <Note tone="error">{t(l('These values are not possible. Check for empty, zero or out-of-range inputs.', 'Diese Werte sind nicht möglich. Bitte auf leere, Null- oder zu große Eingaben prüfen.'))}</Note> : out.map((r) => <Row key={r.name.en} name={t(r.name)} value={`${fmt(r.value, r.digits, lang)} ${r.unit}`} tone="main" />)}</div>
    {calc.note && <p className="mt-2 text-[13px] text-mute">{t(calc.note)}</p>}
  </Section>;
}
export function Calculators() {
  const t = useT(), [id, setId] = useState<string>('speed');
  return <><p className="px-3 pt-3 text-[13px] text-mute">{t(l('Every calculator starts with the values of the mill on screen. Change a number to see the effect. The 3D model does not change.', 'Jeder Rechner startet mit den Werten der gezeigten Mühle. Zahl ändern und Wirkung sehen. Das 3D-Modell ändert sich nicht.'))}</p>
    <div className="flex flex-wrap gap-1 px-3 py-2">{CALCULATORS.map((c) => <Button key={c.id} active={c.id === id} onClick={() => setId(c.id)} className="!min-h-7 !text-[12.5px]">{t(c.name)}</Button>)}</div>
    <Calc key={id} calc={CALCULATORS.find((c) => c.id === id)!} />
  </>;
}
