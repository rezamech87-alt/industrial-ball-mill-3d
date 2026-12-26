import { Check, X, Play, Square, RotateCcw, Power, Cog, Unlock } from 'lucide-react';
import { l, type L } from '../i18n';
import { engine, useStore } from '../store/store';
import { PHASES } from './text';
import { Button, Note, Section, Slider, Toggle, useT } from './kit';

export function Operate() {
  const t = useT(), s = useStore(); const e = engine, locks = e.interlocks(), vfd = e.config.motor === 'vfd';
  const act = (f: () => L | null | void) => { const why = f(); if (why) s.notify(why); s.set({ paused: false }); s.refresh(); };
  const canStop = e.running || e.phase === 'auxiliary' || e.goal !== 'idle';
  return <>
    <Section title={t(l('Operating state', 'Betriebszustand'))}>
      <p className="text-[17px] font-semibold text-torque">{t(PHASES[e.phase].name)}</p>
      <p className="mb-2 text-mute">{t(PHASES[e.phase].text)}</p>
      {e.tripReason && <Note tone="error">{t(e.tripReason)}</Note>}
      <div className="grid grid-cols-2 gap-1.5">
        <Button kind="main" disabled={!!e.tripReason || (e.running && e.phase !== 'stopping')} onClick={() => act(() => e.start())}><Play size={15} />{t(l('Start mill', 'Mühle starten'))}</Button>
        <Button disabled={!canStop} onClick={() => act(() => e.stop())}><Square size={14} />{t(l('Stop', 'Stoppen'))}</Button>
        <Button disabled={e.phase === 'auxiliary'} onClick={() => act(() => e.startAux())}><Cog size={15} />{t(l('Auxiliary drive', 'Hilfsantrieb'))}</Button>
        <Button disabled={e.phase !== 'auxHeld'} onClick={() => act(() => e.releaseBrake())}><Unlock size={15} />{t(l('Release brake', 'Bremse lösen'))}</Button>
        <Button kind={e.tripReason ? 'main' : 'plain'} disabled={!e.tripReason} onClick={() => act(() => e.resetTrip())}><RotateCcw size={15} />{t(l('Reset trip', 'Abschaltung quittieren'))}</Button>
        <Button onClick={() => act(() => e.reset(false))}><Power size={15} />{t(l('To standstill', 'In den Stillstand'))}</Button>
        <Button className="col-span-2" onClick={() => { e.setFault(null); act(() => e.reset(true)); }}><RotateCcw size={15} />{t(l('Reset to stable grinding', 'Zurück zu stabilem Mahlbetrieb'))}</Button>
      </div>
    </Section>
    <Section title={t(l('Set points', 'Sollwerte'))}>
      <Slider label={t(l('Fresh feed', 'Frischgutaufgabe'))} min={0} max={150} step={5} unit="%" value={Math.round(e.feedSetpoint * 100)} onChange={(v) => { e.feedSetpoint = v / 100; s.refresh(); }} />
      <Slider label={t(l('Mill speed (needs VFD)', 'Mühlendrehzahl (braucht Umrichter)'))} min={30} max={140} step={1} unit="%" disabled={!vfd} value={Math.round(e.speedSetpoint * 100)} onChange={(v) => { e.speedSetpoint = v / 100; s.refresh(); }} />
      <p className="text-[13px] text-mute">{vfd ? t(l('Raise the speed above 135 % to see centrifuging: the balls stick to the liner and the power falls.', 'Über 135 % sieht man das Zentrifugieren: Die Kugeln haften an der Panzerung und die Leistung fällt.')) : t(l('This motor runs at fixed speed. Choose the VFD motor under Configure to change the speed.', 'Dieser Motor läuft mit fester Drehzahl. Unter „Auslegen“ den Umrichtermotor wählen, um die Drehzahl zu ändern.'))}</p>
    </Section>
    <Section title={t(l('Interlocks', 'Verriegelungen'))} aside={<span className="num text-mute">{locks.filter((x) => x.ok).length}/{locks.length}</span>}>
      <ul data-testid="interlocks">{locks.map((k) => <li key={k.id} className="flex items-start gap-2 border-b border-line/50 py-1 last:border-0">{k.ok ? <Check size={16} className="mt-0.5 shrink-0 text-good" aria-label={t(l('fulfilled', 'erfüllt'))} /> : <X size={16} className="mt-0.5 shrink-0 text-bad" aria-label={t(l('not fulfilled', 'nicht erfüllt'))} />}<span className="min-w-0 flex-1">{t(k.name)}</span><span className="num shrink-0 text-[13px] text-mute">{k.value}</span></li>)}</ul>
      <p className="mt-2 text-[13px] text-mute">{t(l('Teaching logic, not a real plant sequence. "Mill stands still" is only needed for a start.', 'Lehrlogik, keine echte Anlagensteuerung. „Mühle steht still“ wird nur für einen Start gebraucht.'))}</p>
    </Section>
    <Section title={t(l('Protections', 'Schutzfunktionen'))}>
      <Toggle label={t(l('Automatic protective trips', 'Automatische Schutzabschaltungen'))} checked={e.protection} onChange={(v) => { e.protection = v; s.refresh(); }} />
      <Toggle label={t(l('Frozen charge monitoring', 'Überwachung auf festgebackene Füllung'))} checked={e.frozenMonitor} onChange={(v) => { e.frozenMonitor = v; s.refresh(); }} />
      <Toggle label={t(l('Guards closed', 'Schutzhauben geschlossen'))} checked={e.guardClosed} onChange={(v) => { e.guardClosed = v; if (!v && (e.running || e.phase === 'auxiliary')) e.trip(l('Guard opened while running.', 'Schutzhaube im Betrieb geöffnet.')); s.refresh(); }} />
      <Toggle label={t(l('Water injection', 'Wassereindüsung'))} checked={e.waterOn} onChange={(v) => { e.waterOn = v; s.refresh(); }} />
    </Section>
  </>;
}
