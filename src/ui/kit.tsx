import { useEffect, useId, useState, type ReactNode } from 'react';
import type { L } from '../i18n';
import { useLang } from '../store/store';

export const useT = () => { const lang = useLang(); return (t: L) => t[lang]; };

export function Button({ children, onClick, kind = 'plain', active, disabled, title, name, className = '' }: { children: ReactNode; onClick: () => void; kind?: 'plain' | 'main' | 'danger'; active?: boolean; disabled?: boolean; title?: string; /** short name, when title is a longer explanation */ name?: string; className?: string }) {
  const look = kind === 'main' ? 'bg-torque text-ink font-semibold hover:brightness-110' : kind === 'danger' ? 'bg-bad text-ink font-semibold hover:brightness-110' : active ? 'bg-torque/20 text-torque ring-1 ring-torque/60' : 'bg-raise text-fog hover:bg-line';
  return <button type="button" title={title} aria-label={name ?? title} aria-pressed={active} disabled={disabled} onClick={onClick} className={`inline-flex min-h-8 items-center justify-center gap-1.5 rounded px-2.5 py-1 text-[13px] leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${look} ${className}`}>{children}</button>;
}
export function Section({ title, children, aside }: { title: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return <section className="border-b border-line px-3 py-3 last:border-0"><div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-[15px] font-semibold">{title}</h3>{aside}</div>{children}</section>;
}
/** Name on the left, value on the right. */
export function Row({ name, value, tone }: { name: ReactNode; value: ReactNode; tone?: 'good' | 'bad' | 'main' }) {
  return <div className="flex items-baseline justify-between gap-3 border-b border-line/50 py-1 last:border-0"><span className="text-mute">{name}</span><span className={`num shrink-0 text-right font-semibold ${tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : tone === 'main' ? 'text-torque' : ''}`}>{value}</span></div>;
}
export function Slider({ label, value, min, max, step = 1, unit = '', onChange, disabled }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; disabled?: boolean }) {
  const id = useId();
  return <div className={disabled ? 'opacity-45' : ''}><div className="flex justify-between gap-2"><label htmlFor={id} className="text-mute">{label}</label><span className="num font-semibold">{value}{unit && ` ${unit}`}</span></div><input id={id} type="range" className="w-full" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} /></div>;
}
export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex cursor-pointer items-start gap-2 py-0.5"><input type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>;
}
/** Number field that keeps unfinished typing local. An empty or wrong text becomes NaN, which the checks reject. */
export function NumberField({ label, unit, value, onChange }: { label: string; unit?: string; value: number; onChange: (v: number) => void }) {
  const id = useId(), [text, setText] = useState(String(value));
  useEffect(() => { if (Number(text.replace(',', '.')) !== value && Number.isFinite(value)) setText(String(value)); }, [value]);
  return <div className="flex items-center justify-between gap-2 py-0.5"><label htmlFor={id} className="text-mute">{label}</label><span className="flex shrink-0 items-center gap-1.5"><input id={id} inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); const t = e.target.value.trim().replace(',', '.'); onChange(t === '' ? NaN : Number(t)); }} className="num w-20 rounded border border-line bg-ink px-2 py-0.5 text-right" /><span className="w-14 text-mute">{unit}</span></span></div>;
}
export function Select<T extends string>({ label, value, options, onChange, hideLabel }: { label: string; value: T; options: { id: T; name: string; disabled?: boolean }[]; onChange: (v: T) => void; hideLabel?: boolean }) {
  const id = useId();
  return <div className={hideLabel ? 'min-w-0' : 'flex items-center justify-between gap-2 py-0.5'}><label htmlFor={id} className={hideLabel ? 'sr-only' : 'shrink-0 text-mute'}>{label}</label><select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="min-h-8 min-w-0 max-w-full truncate rounded border border-line bg-raise px-2 py-1 text-[13px]">{options.map((o) => <option key={o.id} value={o.id} disabled={o.disabled}>{o.name}</option>)}</select></div>;
}
export function Tabs<T extends string>({ value, items, onChange }: { value: T; items: { id: T; name: string; icon: ReactNode }[]; onChange: (v: T) => void }) {
  return <div role="tablist" className={`grid shrink-0 border-b border-line ${items.length > 4 ? 'grid-cols-3' : 'grid-cols-4'}`}>{items.map((i) => <button key={i.id} type="button" role="tab" aria-selected={value === i.id} onClick={() => onChange(i.id)} className={`flex min-w-0 items-center justify-center border-b-2 px-0.5 leading-tight ${items.length > 4 ? 'gap-1.5 py-2 text-[13px]' : 'flex-col gap-0.5 py-1.5 text-[12px]'} ${value === i.id ? 'border-torque text-fog' : 'border-transparent text-mute hover:text-fog'}`}>{i.icon}<span className="max-w-full truncate">{i.name}</span></button>)}</div>;
}
/** Horizontal bar for a value between 0 and max, with an optional limit mark. */
export function Bar({ value, max = 100, limit, tone = 'torque' }: { value: number; max?: number; limit?: number; tone?: 'torque' | 'good' | 'bad' | 'oil' }) {
  const p = Math.min(100, Math.max(0, (value / max) * 100)), bg = { torque: 'bg-torque', good: 'bg-good', bad: 'bg-bad', oil: 'bg-oil' }[tone];
  return <div className="relative h-1.5 w-full rounded-full bg-ink"><div className={`h-full rounded-full ${bg}`} style={{ width: `${p}%` }} />{limit !== undefined && <div className="absolute -top-0.5 h-2.5 w-0.5 bg-fog" style={{ left: `${(limit / max) * 100}%` }} />}</div>;
}
export const Note = ({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' | 'error' }) => <p className={`my-1.5 rounded-r border-l-2 bg-ink/50 px-2.5 py-1.5 text-[13px] ${tone === 'error' ? 'border-bad' : tone === 'warning' ? 'border-torque' : 'border-oil'}`}>{children}</p>;
