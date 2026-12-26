import { engine } from '../store/store';

/** Synthetic mill sound: filtered noise (balls) and a gear tone. Loud and hard when empty, dull when full. */
let ctx: AudioContext | null = null, noiseGain: GainNode, tone: OscillatorNode, toneGain: GainNode, filter: BiquadFilterNode, master: GainNode, timer = 0, impacts = 0;
export function setSound(on: boolean) {
  if (!on) { clearInterval(timer); void ctx?.close(); ctx = null; return; }
  if (ctx) return;
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0);
  let burst = 0; for (let i = 0; i < d.length; i++) { if (Math.random() < 0.0012) burst = 1; burst *= 0.9965; d[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * burst); }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.6; noiseGain = ctx.createGain(); noiseGain.gain.value = 0; src.connect(filter).connect(noiseGain).connect(master); src.start();
  tone = ctx.createOscillator(); tone.type = 'triangle'; toneGain = ctx.createGain(); toneGain.gain.value = 0; tone.connect(toneGain).connect(master); tone.start();
  impacts = engine.impacts;
  timer = window.setInterval(() => {
    if (!ctx) return; const s = engine.sensors, now = ctx.currentTime, sp = Math.max(0, engine.omega / engine.nominalOmega);
    noiseGain.gain.setTargetAtTime((s.sound / 100) * 0.9, now, 0.2); filter.frequency.setTargetAtTime(280 + 900 * Math.min(1.2, s.sound / 100) ** 2, now, 0.2);
    tone.frequency.setTargetAtTime(Math.max(20, engine.design.girthMeshHz * sp), now, 0.1); toneGain.gain.setTargetAtTime(engine.design.geared && sp > 0.02 ? 0.05 + 0.03 * Math.min(6, s.vibration) : 0, now, 0.2);
    if (engine.impacts > impacts) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(70, now); o.frequency.exponentialRampToValueAtTime(24, now + 0.7); g.gain.setValueAtTime(1, now); g.gain.exponentialRampToValueAtTime(0.001, now + 1.1); o.connect(g).connect(master); o.start(); o.stop(now + 1.2); }
    impacts = engine.impacts;
  }, 120);
}
