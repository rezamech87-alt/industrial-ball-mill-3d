import { useMemo } from 'react';
import { AlertTriangle, Info, OctagonX } from 'lucide-react';
import { fmt, l } from '../i18n';
import { engine, useStore } from '../store/store';
import { SENSORS } from '../content/sensors';
import { FAULTS } from '../content/faults';
import { clock, Trend } from './charts';
import { useT } from './kit';

const NORMAL = ['motorPower', 'sound', 'level', 'product', 'vibration', 'pinionMax'];
export default function Bottom() {
  const t = useT(), s = useStore(), lang = s.lang, f = engine.faultId ? FAULTS[engine.faultId].trends : [];
  const list = SENSORS.filter((x) => x.hist && !x.hidden?.(engine)), first = [s.sensor, ...f, ...NORMAL].filter((x): x is string => !!x);
  const keys = [...new Set([...first, ...list.map((x) => x.id)])].map((id) => list.find((x) => x.id === id)).filter((x) => !!x).slice(0, 6);
  const stamp = engine.history.length ? engine.history[engine.history.length - 1].t : 0;
  // a copy: the chart library freezes the array it gets
  const data = useMemo(() => engine.history.slice(), [stamp, engine.history.length]);
  return <div className="grid h-full grid-cols-1 lg:grid-cols-[1fr_minmax(240px,24%)]">
    <div className="grid min-h-0 grid-cols-3 grid-rows-2 gap-x-3 px-3 py-2" aria-label={t(l('Trends', 'Trends'))}>{keys.map((x) => { const v = x.value(engine), out = x.limit !== undefined && (x.low ? engine.running && v < x.limit : v > x.limit); return <div key={x.id} className="flex min-h-0 min-w-0 flex-col"><div className="flex justify-between gap-2 text-[12.5px]"><span className={`truncate ${f.includes(x.id) ? 'text-bad' : 'text-mute'}`}>{t(x.name)}</span><span className={`num shrink-0 font-semibold ${out ? 'text-bad' : ''}`}>{fmt(v, x.digits, lang)} {x.unit}</span></div><div className="min-h-0 flex-1"><Trend data={data} k={x.hist!} unit={x.unit} digits={x.digits} limit={x.limit} lang={lang} name={t(x.name)} stamp={stamp} /></div></div>; })}</div>
    <div className="scroll hidden min-h-0 border-l border-line px-3 py-2 lg:block" data-testid="alarms"><h3 className="font-semibold">{t(l('Alarms', 'Alarme'))}</h3>{engine.alarms.length === 0 && <p className="text-mute">{t(l('No alarms. Try a fault from the left panel.', 'Keine Alarme. Links einen Fehler ausprobieren.'))}</p>}<ul>{engine.alarms.map((a) => <li key={a.id} className="flex items-start gap-1.5 border-b border-line/50 py-1 text-[13px]">{a.level === 'trip' ? <OctagonX size={15} className="mt-0.5 shrink-0 text-bad" /> : a.level === 'alarm' ? <AlertTriangle size={15} className="mt-0.5 shrink-0 text-torque" /> : <Info size={15} className="mt-0.5 shrink-0 text-oil" />}<span className="num shrink-0 text-mute">{clock(a.time)}</span><span>{t(a.text)}</span></li>)}</ul></div>
  </div>;
}
