import { Circle, Maximize, Pause, Play, Square, Video, Volume2, VolumeX, PanelLeft, PanelRight, PanelBottom, Blend, Rotate3d } from 'lucide-react';
import { l } from '../i18n';
import { engine, useStore, type Quality } from '../store/store';
import { recorder } from '../scene/recorder';
import { driveBlocked, hasErrors, motorBlocked, validate } from '../config/compatibility';
import { presetForMill } from '../config/defaults';
import type { DriveType, MillType } from '../config/types';
import { APP, DRIVES, MILLS } from './text';
import { Button, Select, useT } from './kit';

const FACTORS = [0.1, 0.25, 1, 5, 20, 60];
export function toggleRecording(tour: boolean) {
  const s = useStore.getState();
  if (s.recording) { void recorder.stop().then((n) => s.notify(n > 0 ? l('Video saved in your download folder.', 'Video im Download-Ordner gespeichert.') : l('The browser recorded no picture. Please try again.', 'Der Browser hat kein Bild aufgenommen. Bitte noch einmal versuchen.'))); s.set({ recording: false, tour: false }); return; }
  if (!recorder.start()) return s.notify(l('This browser cannot record the 3D view. Try a current version of Chrome, Edge or Safari.', 'Dieser Browser kann die 3D-Ansicht nicht aufnehmen. Nutze eine aktuelle Version von Chrome, Edge oder Safari.'));
  s.set({ recording: true, tour });
}
export function Header() {
  const t = useT(), s = useStore();
  const changeMill = (m: MillType) => {
    const c = presetForMill(m, s.config);
    if (c.motor === 'slipring' && c.drive === 'gearless') c.motor = 'vfd';
    if (!hasErrors(validate(c))) s.applyConfig(c); else s.notify(validate(c).find((x) => x.level === 'error')!.text);
  };
  const changeDrive = (d: DriveType) => {
    const why = driveBlocked(s.config.millType, d); if (why) return s.notify(why);
    const c = { ...s.config, drive: d }; if (motorBlocked(d, c.motor)) { c.motor = 'vfd'; s.notify(l('Motor changed to frequency converter: a ring motor cannot run with a liquid starter.', 'Motor auf Frequenzumrichter geändert: Ein Ringmotor läuft nicht mit Flüssigkeitsanlasser.')); }
    if (!s.applyConfig(c)) s.notify(validate(c).find((x) => x.level === 'error')!.text);
  };
  return (
    <header className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line bg-panel px-3 py-2">
      <h1 className="mr-2 text-[16px] font-semibold leading-tight">{t(APP)}</h1>
      <Select hideLabel label={t(l('Mill type', 'Mühlentyp'))} value={s.config.millType} onChange={changeMill} options={(Object.keys(MILLS) as MillType[]).map((m) => ({ id: m, name: `${m}: ${t(MILLS[m].short)}` }))} />
      <Select hideLabel label={t(l('Drive type', 'Antriebsart'))} value={s.config.drive} onChange={changeDrive} options={(Object.keys(DRIVES) as DriveType[]).map((d, i) => ({ id: d, name: `${i + 1}: ${t(DRIVES[d].short)}` }))} />
      <div className="flex items-center gap-1" role="group" aria-label={t(l('Simulation time', 'Simulationszeit'))}>
        <Button onClick={() => s.set({ paused: !s.paused })} title={s.paused ? t(l('Continue simulation', 'Simulation fortsetzen')) : t(l('Pause simulation', 'Simulation anhalten'))} active={s.paused}>{s.paused ? <Play size={16} /> : <Pause size={16} />}</Button>
        <Select hideLabel label={t(l('Time speed', 'Zeitfaktor'))} value={String(s.timeFactor)} onChange={(v) => s.set({ timeFactor: Number(v) })} options={FACTORS.map((f) => ({ id: String(f), name: f < 1 ? `${t(l('Slow motion', 'Zeitlupe'))} ${f}×` : f === 1 ? t(l('Real time 1×', 'Echtzeit 1×')) : `${t(l('Fast', 'Schnell'))} ${f}×` }))} />
      </div>
      <Button active={s.transparent} onClick={() => s.set({ transparent: !s.transparent })}><Blend size={16} />{t(l('Transparent view', 'Transparente Ansicht'))}</Button>
      <Button kind={s.recording ? 'danger' : 'plain'} onClick={() => toggleRecording(false)}>{s.recording ? <Square size={15} /> : <Video size={16} />}{s.recording ? t(l('Stop and save', 'Stoppen und speichern')) : t(l('Record video', 'Video aufnehmen'))}</Button>
      {!s.recording && <Button onClick={() => toggleRecording(true)} title={t(l('Record a video with a slow 360° camera tour', 'Video mit langsamer 360°-Kamerafahrt aufnehmen'))}><Circle size={9} className="fill-bad text-bad" /><Rotate3d size={16} />360°</Button>}
      <div className="ml-auto flex flex-wrap items-center gap-1">
        <Select hideLabel label={t(l('3D quality', '3D-Qualität'))} value={s.quality} onChange={(q: Quality) => s.set({ quality: q })} options={[{ id: 'low', name: t(l('Low quality', 'Niedrige Qualität')) }, { id: 'medium', name: t(l('Medium quality', 'Mittlere Qualität')) }, { id: 'high', name: t(l('High quality', 'Hohe Qualität')) }]} />
        <Button active={s.sound} onClick={() => s.set({ sound: !s.sound })} title={s.sound ? t(l('Mute mill sound', 'Mühlengeräusch ausschalten')) : t(l('Switch mill sound on', 'Mühlengeräusch einschalten'))}>{s.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</Button>
        <Button active={s.leftOpen} onClick={() => s.set({ leftOpen: !s.leftOpen })} title={t(l('Left panel', 'Linkes Feld'))}><PanelLeft size={16} /></Button>
        <Button active={s.bottomOpen} onClick={() => s.set({ bottomOpen: !s.bottomOpen })} title={t(l('Trends and alarms', 'Trends und Alarme'))}><PanelBottom size={16} /></Button>
        <Button active={s.rightOpen} onClick={() => s.set({ rightOpen: !s.rightOpen })} title={t(l('Right panel', 'Rechtes Feld'))}><PanelRight size={16} /></Button>
        <Button onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => undefined); }} title={t(l('Full screen', 'Vollbild'))}><Maximize size={16} /></Button>
        <div className="flex overflow-hidden rounded ring-1 ring-line" role="group" aria-label={t(l('Language', 'Sprache'))}>
          {(['en', 'de'] as const).map((g) => <button key={g} type="button" lang={g} aria-pressed={s.lang === g} onClick={() => { s.set({ lang: g }); document.documentElement.lang = g; try { localStorage.setItem('mill-lang', g); } catch { /* storage may be blocked */ } }} className={`min-h-8 px-2.5 text-[13px] ${s.lang === g ? 'bg-torque font-semibold text-ink' : 'bg-raise hover:bg-line'}`}>{g.toUpperCase()}<span className="sr-only"> {g === 'en' ? 'English' : 'Deutsch'}</span></button>)}
        </div>
      </div>
      <span className="sr-only">{engine.phase}</span>
    </header>
  );
}
