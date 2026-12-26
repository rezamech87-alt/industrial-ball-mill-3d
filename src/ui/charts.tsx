import { memo } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmt, type Lang } from '../i18n';

/** Series colour, grid and text colours. Validated against the panel colour #23282c. */
export const C = { series: '#d9771f', grid: '#363e44', text: '#a0acb3', limit: '#ef6a5b', mark: '#7fb2cc', ink: '#dbe1e4' };
const tick = { fill: C.text, fontSize: 11 };
const tip = { contentStyle: { background: '#1b1f22', border: '1px solid #3a4248', borderRadius: 4, fontSize: 12, padding: '4px 8px' }, labelStyle: { color: C.text }, itemStyle: { color: C.ink } };
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** One measured value over time. */
export const Trend = memo(function Trend({ data, k, unit, digits, limit, lang, name, compact }: { data: object[]; k: string; unit: string; digits: number; limit?: number; lang: Lang; name: string; compact?: boolean; stamp: number }) {
  const at = (i: number) => (data[i] as { t: number } | undefined)?.t ?? 0, from = at(0), to = Math.max(from + 60, at(data.length - 1)); // at least one minute
  return <ResponsiveContainer width="100%" height="100%"><AreaChart data={data} syncId="trend" margin={{ top: 4, right: 6, bottom: 0, left: 0 }}>
    <CartesianGrid stroke={C.grid} vertical={false} />
    <XAxis dataKey="t" type="number" domain={[from, to]} ticks={[from, (from + to) / 2, to]} tick={compact ? false : tick} tickFormatter={clock} height={compact ? 4 : 18} axisLine={{ stroke: C.grid }} tickLine={false} />
    <YAxis width={40} tick={tick} tickCount={3} axisLine={false} tickLine={false} domain={[0, (m: number) => (limit && m > limit * 0.75 ? Math.max(m * 1.1, limit * 1.05) : m * 1.15 || 1)]} tickFormatter={(v: number) => fmt(v, v !== 0 && Math.abs(v) < 10 ? 1 : 0, lang)} />
    <Tooltip {...tip} isAnimationActive={false} labelFormatter={(v) => `${clock(Number(v))} min`} formatter={(v) => [`${fmt(Number(v), digits, lang)} ${unit}`, name]} />
    {limit !== undefined && <ReferenceLine y={limit} stroke={C.limit} strokeDasharray="4 3" />}
    <Area dataKey={k} type="linear" stroke={C.series} strokeWidth={2} fill={C.series} fillOpacity={0.12} dot={false} isAnimationActive={false} />
  </AreaChart></ResponsiveContainer>;
}, (a, b) => a.stamp === b.stamp && a.k === b.k && a.lang === b.lang);

export function Wave({ data, lang, x, y }: { data: { x: number; y: number }[]; lang: Lang; x: string; y: string }) {
  return <ResponsiveContainer width="100%" height={130}><LineChart data={data} margin={{ top: 4, right: 6, bottom: 0, left: 0 }}><CartesianGrid stroke={C.grid} vertical={false} /><XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tick={tick} tickFormatter={(v: number) => fmt(v, 1, lang)} unit={` ${x}`} axisLine={{ stroke: C.grid }} tickLine={false} height={18} /><YAxis width={34} tick={tick} tickCount={5} axisLine={false} tickLine={false} tickFormatter={(v: number) => fmt(v, 0, lang)} domain={[(m: number) => Math.min(-4, m), (m: number) => Math.max(4, m)]} /><Tooltip {...tip} isAnimationActive={false} labelFormatter={(v) => `${fmt(Number(v), 3, lang)} ${x}`} formatter={(v) => [`${fmt(Number(v), 2, lang)} ${y}`, '']} separator="" /><Line dataKey="y" stroke={C.series} strokeWidth={1.2} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer>;
}
export function Spectrum({ data, marks, lang }: { data: { x: number; y: number }[]; marks: { f: number; name: string }[]; lang: Lang }) {
  return <ResponsiveContainer width="100%" height={190}><LineChart data={data} margin={{ top: 26, right: 10, bottom: 0, left: 0 }}><CartesianGrid stroke={C.grid} vertical={false} /><XAxis dataKey="x" type="number" domain={[0, 400]} ticks={[0, 100, 200, 300, 400]} tick={tick} unit=" Hz" axisLine={{ stroke: C.grid }} tickLine={false} height={18} /><YAxis width={34} tick={tick} tickCount={4} axisLine={false} tickLine={false} domain={[0, (m: number) => Math.max(2, m * 1.1)]} tickFormatter={(v: number) => fmt(v, 1, lang)} />
    {marks.map((m, i) => <ReferenceLine key={m.name} x={m.f} stroke={C.mark} strokeDasharray="3 3" label={{ value: m.name, position: 'top', fill: C.ink, fontSize: 11, dy: i % 2 ? -10 : 0, textAnchor: m.f < 30 ? 'start' : 'middle' }} />)}
    <Tooltip {...tip} isAnimationActive={false} labelFormatter={(v) => `${fmt(Number(v), 1, lang)} Hz`} formatter={(v) => [`${fmt(Number(v), 2, lang)} mm/s`, '']} separator="" /><Line dataKey="y" type="linear" stroke={C.series} strokeWidth={1.4} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer>;
}
/** Vertical bars with their value on top. */
export function Bars({ data, unit, digits, lang, limit, height = 150 }: { data: { name: string; v: number }[]; unit: string; digits: number; lang: Lang; limit?: number; height?: number }) {
  return <ResponsiveContainer width="100%" height={height}><BarChart data={data} margin={{ top: 18, right: 6, bottom: 0, left: 0 }}><CartesianGrid stroke={C.grid} vertical={false} /><XAxis dataKey="name" tick={tick} axisLine={{ stroke: C.grid }} tickLine={false} height={18} interval={0} /><YAxis width={34} tick={tick} tickCount={4} axisLine={false} tickLine={false} domain={[0, (m: number) => (limit ? Math.max(m, limit) : m) * 1.05]} tickFormatter={(v: number) => fmt(v, 0, lang)} />{limit !== undefined && <ReferenceLine y={limit} stroke={C.limit} strokeDasharray="4 3" />}<Tooltip {...tip} cursor={{ fill: '#ffffff10' }} isAnimationActive={false} formatter={(v) => [`${fmt(Number(v), digits, lang)} ${unit}`, '']} separator="" /><Bar dataKey="v" fill={C.series} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}><LabelList dataKey="v" position="top" fill={C.ink} fontSize={11} formatter={(v: unknown) => fmt(Number(v), digits, lang)} /></Bar></BarChart></ResponsiveContainer>;
}
