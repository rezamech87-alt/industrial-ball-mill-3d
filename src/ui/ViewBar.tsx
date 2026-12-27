import { Footprints, Tag, Timer } from 'lucide-react';
import { fmt, l } from '../i18n';
import { engine, useStore } from '../store/store';
import { applyView } from '../store/actions';
import { VIEW_IDS, VIEW_NAMES } from '../scene/views';
import { enlargement } from '../scene/Charge';
import { STAGES } from '../scene/Flows';
import { temperatureColor } from '../scene/materials';
import { trainSpeeds } from './trainSpeeds';
import { REGIMES, PHASES, DISCLAIMER } from './text';
import { Button, Select, useT } from './kit';

export function ViewBar() {
  const t = useT(), s = useStore(); const o = s.overlays, set = (p: Partial<typeof o>) => s.set({ overlays: { ...o, ...p } });
  return <>
    <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start gap-1.5 p-2 [&>*]:pointer-events-auto">
      <div className="hidden flex-wrap gap-1 rounded bg-ink/70 p-1 xl:flex [&>button]:!min-h-6 [&>button]:!px-1.5 [&>button]:!text-[12px]">{VIEW_IDS.map((v) => <Button key={v} active={s.view === v} onClick={() => applyView(v)}>{t(VIEW_NAMES[v])}</Button>)}</div>
      <div className="xl:hidden"><Select hideLabel label={t(l('View', 'Ansicht'))} value={s.view} onChange={applyView} options={VIEW_IDS.map((v) => ({ id: v, name: t(VIEW_NAMES[v]) }))} /></div>
      <div className="flex flex-wrap gap-1 rounded bg-ink/70 p-1 [&>button]:!min-h-6 [&>button]:!px-2 [&>button]:!text-[12px]" role="group" aria-label={t(l('Overlays', 'Einblendungen'))}>
        <Button active={o.torque} onClick={() => set({ torque: !o.torque })}>{t(l('Torque', 'Drehmoment'))}</Button>
        <Button active={o.material} onClick={() => set({ material: !o.material })}>{t(l('Material', 'Material'))}</Button>
        <Button active={o.air} onClick={() => set({ air: !o.air })} disabled={engine.design.airFlow === 0}>{t(l('Air', 'Luft'))}</Button>
        <Button active={o.labels} onClick={() => set({ labels: !o.labels })}><Tag size={14} />{t(l('Names', 'Namen'))}</Button>
        <Button name={t(l('Slow shafts', 'Wellen langsam'))} active={s.slowShafts} onClick={() => s.set({ slowShafts: !s.slowShafts })} title={t(l('Draws mill, gears and shafts in slow motion. The process runs on at normal speed.', 'Zeichnet Mühle, Zahnräder und Wellen in Zeitlupe. Der Prozess läuft normal weiter.'))}><Timer size={14} />{t(l('Slow shafts', 'Wellen langsam'))}</Button>
        <Button active={s.follow} onClick={() => { if (s.follow) return s.set({ follow: false }); applyView('material'); s.set({ follow: true }); }}><Footprints size={14} />{t(l('Follow one particle', 'Einem Korn folgen'))}</Button>
      </div>
    </div>
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 p-2">
      {s.follow && <p className="max-w-md rounded bg-ink/85 px-2.5 py-1.5 text-[13px]"><b className="text-torque">{s.followStage + 1}/{STAGES.length}</b> {t(STAGES[s.followStage])}{s.timeFactor < 5 && <span className="text-mute"> {t(l('Tip: set the time speed to 5× or 20×, a full trip takes some minutes.', 'Tipp: Zeitfaktor 5× oder 20× wählen, ein ganzer Umlauf dauert einige Minuten.'))}</span>}</p>}
      {s.temperature && <div className="rounded bg-ink/85 px-2.5 py-1.5 text-xs"><div className="h-2 w-52 rounded-sm" style={{ background: `linear-gradient(90deg, ${[25, 54, 82, 111, 140].map((x) => `#${temperatureColor(x).getHexString()}`).join(',')})` }} /><div className="num flex justify-between text-mute"><span>25 °C</span><span>82 °C</span><span>140 °C</span></div></div>}
      {s.anatomy && <p className="rounded bg-ink/85 px-2.5 py-1.5 text-xs">{t(l('Condition of wear parts: green = good, yellow = worn, red = critical (fictional values)', 'Zustand der Verschleißteile: grün = gut, gelb = abgenutzt, rot = kritisch (erfundene Werte)'))}</p>}
      {s.slowShafts && engine.shown.rate < 0.9 && <p data-testid="slow-note" className="max-w-xl rounded bg-ink/85 px-2.5 py-1.5 text-[13px]"><b className="text-torque">{t(l('Slow motion', 'Zeitlupe'))} {fmt(1 / engine.shown.rate, 0, s.lang)}×.</b> {t(l('Real speeds now:', 'Echte Drehzahlen jetzt:'))} <span className="num">{trainSpeeds(s.config, engine.rpm).map(([name, rpm]) => `${t(name)} ${fmt(rpm, rpm < 100 ? 1 : 0, s.lang)} rpm`).join(', ')}</span>. <span className="text-mute">{t(l('Parts on one shaft turn together: compare the orange marks.', 'Teile auf einer Welle drehen gemeinsam: Vergleiche die orangen Marken.'))}</span></p>}
      {!s.slowShafts && ['drive', 'mesh', 'torque', 'exploded'].includes(s.view) && Math.abs(engine.relSpeed) > 0.05 && <p className="rounded bg-ink/80 px-2.5 py-1 text-xs text-mute">{t(l('Fast shafts look blurred, as in reality. Press "Slow shafts" to see each tooth and blade.', 'Schnelle Wellen sehen wie in Wirklichkeit unscharf aus. Mit „Wellen langsam“ siehst du jeden Zahn und Flügel.'))}</p>}
      <div className="flex flex-wrap items-center gap-x-3 rounded bg-ink/80 px-2.5 py-1 text-[13px]">
        <span className="font-semibold text-torque">{t(PHASES[engine.phase].name)}</span>
        <span className="num">{fmt(engine.rpm, 2, s.lang)} rpm, {fmt(engine.relSpeed * 100, 0, s.lang)} % nc</span>
        <span className="text-mute">{t(engine.regime === 'rest' && Math.abs(engine.rpm) > 0.05 ? l('Charge moves with the shell', 'Füllung bewegt sich mit dem Mantel') : REGIMES[engine.regime])}</span>
        {['chamber1', 'chamber2', 'cross', 'section', 'diaphragm'].includes(s.view) && <span className="text-mute">{t(l('Balls drawn', 'Kugeln'))} {fmt(enlargement.value, 1, s.lang)}× {t(l('larger and fewer. Educational motion model, not a DEM simulation.', 'größer und weniger gezeichnet. Bewegungsmodell zum Lernen, keine DEM-Simulation.'))}</span>}
      </div>
      <p className="rounded bg-ink/80 px-2.5 py-1 text-xs text-mute">{t(DISCLAIMER)}</p>
    </div>
  </>;
}
