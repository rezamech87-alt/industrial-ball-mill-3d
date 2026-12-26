import { useMemo } from 'react';
import { fmt, l, type L } from '../i18n';
import { engine, useStore } from '../store/store';
import { FS, marks, N, noiseLevel, spectrum, synthesise, vibrationLines } from '../sim/signals';
import { clamp } from '../engineering/guard';
import { Bar, Note, Row, Section, useT } from './kit';
import { Bars, Spectrum, Wave } from './charts';

export default function Monitoring() {
  const t = useT(), lang = useStore((s) => s.lang), e = engine, d = e.design, c = e.config;
  const speed = Math.abs(e.omega) / e.nominalOmega, load = clamp(e.motorPower / d.motorkW, 0, 1.6);
  // signals are renewed once per second of screen time
  const stamp = `${Math.round(speed * 100)}|${Math.round(load * 25)}|${e.faultId}|${Math.round(e.severity * 20)}|${Math.round(e.time)}|${c.drive}`;
  const { wave, fft } = useMemo(() => {
    const lines = vibrationLines(c, d, e.fx, speed, load), x = synthesise(lines, lines.length ? noiseLevel(e.fx, load) : 0, 7 + Math.round(e.time)), s = spectrum(x), out: { x: number; y: number }[] = [];
    for (let i = 0; i * (FS / N) <= 400; i += 1) out.push({ x: (i * FS) / N, y: s[i] });
    return { wave: Array.from({ length: 820 }, (_, i) => ({ x: i / FS, y: x[i] })), fft: out };
  }, [stamp]);
  const m = marks(c, d, speed), T = e.temps, h = e.health();
  const names: [number, L][] = d.geared ? [[m.pinion, l('Pinion rotation', 'Ritzeldrehung')], [m.girth, l('Girth gear mesh', 'Eingriff Zahnkranz')], [m.mesh2, l('Gearbox stage 2', 'Getriebe Stufe 2')], [m.mesh1, l('Gearbox stage 1', 'Getriebe Stufe 1')]] : c.drive === 'central' ? [[m.mesh2, l('Planetary stage 2', 'Planetenstufe 2')], [m.mesh1, l('Planetary stage 1', 'Planetenstufe 1')]] : [];
  const shown = names.filter(([f]) => f > 0.1), HEALTH: [L, number][] = [[l('Girth gear and pinion', 'Zahnkranz und Ritzel'), h.girthGear], [l('Pinion bearings', 'Ritzellager'), h.pinionBearing], [l('Gearbox', 'Getriebe'), h.gearbox], [l('Main bearings', 'Hauptlager'), h.mainBearings], [l('Liners', 'Panzerung'), h.liners], [l('Ball charge', 'Kugelfüllung'), h.balls], [l('Diaphragms', 'Trennwände'), h.diaphragm]];
  return <>
    <Note tone="warning">{t(l('All signals are fictional and made for learning. They are not a real diagnosis.', 'Alle Signale sind erfunden und dienen dem Lernen. Sie sind keine echte Diagnose.'))}</Note>
    <Section title={t(l('Health indicators', 'Zustandsanzeigen'))}>{HEALTH.map(([n, v]) => <div key={n.en} className="py-1"><div className="flex justify-between"><span className="text-mute">{t(n)}</span><span className="num font-semibold">{v} %, {v >= 75 ? t(l('good', 'gut')) : v >= 45 ? t(l('watch', 'beobachten')) : t(l('critical', 'kritisch'))}</span></div><Bar value={v} tone={v >= 75 ? 'good' : v >= 45 ? 'torque' : 'bad'} /></div>)}</Section>
    <Section title={t(l('Vibration at the pinion bearing', 'Schwingung am Ritzellager'))} aside={<span className="num font-semibold text-torque">{fmt(e.sensors.vibration, 2, lang)} mm/s RMS</span>}>
      <p className="text-[13px] text-mute">{t(l('Waveform, mm/s over 0.8 s', 'Zeitsignal, mm/s über 0,8 s'))}</p><Wave data={wave} lang={lang} x="s" y="mm/s" />
      <p className="mt-2 text-[13px] text-mute">{t(l('Frequency spectrum (FFT), mm/s peak', 'Frequenzspektrum (FFT), mm/s Spitze'))}</p><Spectrum data={fft} lang={lang} marks={shown.map(([f, n]) => ({ f, name: t(n) }))} />
      {shown.map(([f, n]) => <Row key={n.en} name={t(n)} value={`${fmt(f, 2, lang)} Hz`} />)}
    </Section>
    {d.geared && <>
      <Section title={t(l('Pinion temperature over the face width', 'Ritzeltemperatur über die Zahnbreite'))}><Bars lang={lang} unit="°C" digits={0} limit={85} data={T.pinion.map((v, i) => ({ name: `${Math.round((c.faceWidth * (i + 0.5)) / 6)}`, v }))} /><p className="text-[13px] text-mute">{t(l('Position in mm from the inlet side. Dashed line: alarm at 85 °C. An even profile means even contact.', 'Position in mm von der Einlaufseite. Gestrichelt: Alarm bei 85 °C. Ein gleichmäßiges Profil bedeutet gleichmäßiges Tragen.'))}</p></Section>
      <Section title={t(l('Contact pattern on the pinion tooth', 'Tragbild am Ritzelzahn'))}><ContactPattern /></Section>
    </>}
    <Section title={t(l('Bearing temperatures', 'Lagertemperaturen'))}><Bars lang={lang} unit="°C" digits={0} height={140} data={[{ name: t(l('Outlet', 'Auslauf')), v: T.bearingA }, { name: t(l('Inlet', 'Einlauf')), v: T.bearingB }, ...(d.geared ? [{ name: t(l('Pinion', 'Ritzel')), v: T.pinionBearing }] : []), ...(c.drive !== 'gearless' ? [{ name: t(l('Gearbox', 'Getriebe')), v: T.gearbox }] : [])]} /></Section>
    <Section title={t(l('Wear', 'Verschleiß'))}>
      <Row name={t(l('Liner profile left', 'Restprofil der Panzerung'))} value={`${fmt(100 * (1 - c.linerWear) * (0.3 + 0.7 * e.fx.lift), 0, lang)} %`} /><Row name={t(l('Ball mass compared with plan', 'Kugelmasse gegenüber Plan'))} value={`${fmt(e.fx.ballMass * 100, 0, lang)} %`} /><Row name={t(l('Balls to add per day', 'Kugeln pro Tag nachzugeben'))} value={`${fmt(d.ballUse * 24, 0, lang)} kg`} /><Row name={t(l('Used up since start', 'Seit Start verbraucht'))} value={`${fmt((e.material.produced * c.ballWear) / 1000, 1, lang)} kg`} />
    </Section>
  </>;
}
/** Where the tooth flank carries. It follows the same fault values as temperature and vibration. */
function ContactPattern() {
  const t = useT(), fx = engine.fx, x = fx.misalign, W = 300, H = 84, from = 14 + x * 150, to = W - 14, rough = Math.max(fx.mesh && engine.faultId === 'scuffing' ? 1 : 0, 0);
  const pts = Array.from({ length: 28 }, (_, i) => { const a = (i * 137.5) % 360, r = Math.sqrt((i + 0.5) / 28); return [from + (to - from) * (0.5 + 0.46 * r * Math.cos(a)), H * (0.55 + 0.14 * r * Math.sin(a))]; });
  const share = Math.round(((to - from) / (W - 8)) * 100);
  return <figure><svg viewBox={`-6 -6 ${W + 12} ${H + 30}`} role="img" aria-label={t(l(`Contact over ${share} percent of the face width`, `Tragen über ${share} Prozent der Zahnbreite`))} className="w-full">
    <rect x={0} y={0} width={W} height={H} fill="#7d868b" stroke="#a0acb3" /><line x1={0} x2={W} y1={H * 0.5} y2={H * 0.5} stroke="#4a545b" strokeDasharray="5 4" />
    <path d={`M${from} ${H * 0.2} L${to} ${H * (0.14 - 0.06 * x)} L${to} ${H * (0.88 + 0.08 * x)} L${from} ${H * (0.8 - 0.2 * x)} Z`} fill="#d9e2e6" opacity={0.85} />
    {engine.faultId === 'pitting' && pts.map(([a, b], i) => <circle key={i} cx={a} cy={b} r={1.4 + (i % 3)} fill="#2a2f33" />)}
    {rough > 0 && Array.from({ length: 26 }, (_, i) => <line key={i} x1={24 + i * 10} x2={24 + i * 10} y1={H * 0.12} y2={H * (0.7 + 0.2 * ((i * 7) % 3) / 3)} stroke="#3a3230" strokeWidth={1.6} />)}
    {fx.nozzleBlocked > 0.3 && <rect x={W * 0.58} y={0} width={W * 0.22} height={H} fill="#d0452f" opacity={0.45} />}
    <text x={0} y={H + 16} fill="#a0acb3" fontSize={11}>{t(l('Inlet side', 'Einlaufseite'))}</text><text x={W} y={H + 16} textAnchor="end" fill="#a0acb3" fontSize={11}>{t(l('Outlet side', 'Auslaufseite'))}</text>
  </svg><figcaption className="text-[13px] text-mute">{t(l(`Bright area: carrying surface, ${share} % of the face width. Dashed: pitch line.`, `Helle Fläche: tragender Bereich, ${share} % der Zahnbreite. Gestrichelt: Wälzlinie.`))} {fx.nozzleBlocked > 0.3 && t(l('Red: no lubricant.', 'Rot: kein Schmierstoff.'))}</figcaption></figure>;
}
