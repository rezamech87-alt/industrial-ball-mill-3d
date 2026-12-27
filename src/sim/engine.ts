import type { Config } from '../config/types';
import { isTwoChamber, isWet } from '../config/defaults';
import { hasErrors, validate } from '../config/compatibility';
import { deriveDesign, type Design } from '../config/design';
import { segmentCentroid } from '../engineering/charge';
import { clamp, G, rad, smoothstep } from '../engineering/guard';
import { l, type L } from '../i18n';
import { buildLoop, regime, type LoopTable, type MotionState } from './ballMotion';
import { faultEffects, faultUnavailable, NEUTRAL, type FaultFx, type FaultId } from './faults';
import { MaterialCircuit } from './material';
import { noiseLevel, overallRms, vibrationLines } from './signals';

export type Phase = 'stopped' | 'lubeReady' | 'lifted' | 'starting' | 'lifting' | 'cascading' | 'feeding' | 'stable'
  | 'stopping' | 'rocking' | 'auxiliary' | 'auxHeld' | 'trip';
export type Goal = 'idle' | 'main' | 'aux' | 'stop';

/** The calculation always uses this step, whatever the screen refresh rate or time factor is. */
export const DT = 0.02;
/** Temperatures change this many times faster than in a real mill, so that they can be seen in a lesson. */
export const THERMAL_FACTOR = 10;
export const AUX_RPM = 0.15;
export const PROFILE_POINTS = 6;

export interface Interlock { id: string; name: L; value: string; ok: boolean }
export interface Alarm { id: string; time: number; level: 'alarm' | 'trip' | 'info'; text: L }
export interface Sensors {
  motorPower: number; motorLoad: number; current: number; millRpm: number; relSpeed: number; sound: number; elevator: number;
  bearingA: number; bearingB: number; oilPressure: number; oilFilm: number; vibration: number; pinionTemp: number[];
  pinionBearing: number; gearbox: number; winding: number; airOut: number; cement: number; dp: number; separatorRpm: number;
  product: number; returns: number; discharge: number; fresh: number; level: number; circulation: number; energy: number; millTorque: number; chargeTilt: number;
  airFlow: number; water: number; motor1: number; motor2: number;
}
export interface Sample { t: number; motorPower: number; millRpm: number; sound: number; elevator: number; bearingA: number; vibration: number; pinionMax: number; cement: number; airOut: number; oilPressure: number; product: number; returns: number; level: number; energy: number; torque: number; separatorRpm: number; dp: number }

export class Engine {
  config: Config; design: Design;
  time = 0;
  phase: Phase = 'stopped'; goal: Goal = 'idle';
  /** rad and rad/s, positive = normal running direction */
  angle = 0; omega = 0;
  /** tilt of the ball charge, rad */
  delta = 0;
  slipping = false;
  /** torques at the mill in kNm */
  driveTorque = 0; chargeTorque = 0; frictionTorque = 0; peakTorque = 0;
  loops = 0; flight = 0;
  /** What is drawn. It moves evenly from picture to picture, can run in slow motion and is never faster than the real machine. */
  readonly shown = { angle: 0, loops: 0, flight: 0, plant: 0, belt: 0, plantSpeed: 0, rate: 1 };
  private loopRate = 0; private flightRate = 0;
  /** user settings */
  speedSetpoint = 1; feedSetpoint = 1; protection = true; frozenMonitor = true; guardClosed = true; waterOn = true;
  faultId: FaultId | null = null; severity = 1; private faultLevel = 0;
  fx: FaultFx = { ...NEUTRAL };
  oilPressure = 0; film = 0; spray = 0; auxClutch = false; brake = false; feedOn = false;
  tripReason: L | null = null;
  /** counts how often a dropped frozen charge hit the shell */
  impacts = 0; lastImpact = -99;
  material!: MaterialCircuit; loop!: LoopTable;
  temps = { bearingA: 30, bearingB: 30, pinion: new Array<number>(PROFILE_POINTS).fill(30), pinionBearing: 30, gearbox: 30, winding: 30, cement: 60, airOut: 45 };
  energyUsed = 0;
  history: Sample[] = []; alarms: Alarm[] = [];
  sensors!: Sensors;
  private phaseTime = 0; private overload = 0; private lastSample = -1; private activeAlarms = new Set<string>();
  private refOmega = 0; private accumulator = 0; private alarmNo = 0; private loopJ = 0; private mission = 0; private oilWait = 0;

  constructor(config: Config) {
    this.config = config; this.design = deriveDesign(config);
    this.setConfig(config, true);
  }

  /** New configuration. Rejects impossible ones. running = start in steady operation. */
  setConfig(config: Config, running: boolean) {
    const errors = validate(config).filter((m) => m.level === 'error');
    if (errors.length) throw new Error(errors[0].text.en);
    this.config = config; this.design = deriveDesign(config);
    if (this.faultId && faultUnavailable(this.faultId, config)) this.faultId = null;
    this.reset(running);
  }
  /** Same machine, back to standstill or to steady running. */
  reset(running: boolean) {
    this.time = 0; this.angle = 0; this.omega = 0; this.delta = 0; this.slipping = false; this.loops = 0; this.flight = 0; this.loopRate = this.flightRate = 0;
    Object.assign(this.shown, { angle: 0, loops: 0, flight: 0, plantSpeed: running ? 1 : 0 });
    this.driveTorque = this.chargeTorque = this.frictionTorque = this.peakTorque = 0;
    this.phase = 'stopped'; this.goal = 'idle'; this.phaseTime = 0; this.overload = 0; this.mission = 0;
    this.oilPressure = this.film = this.spray = 0; this.auxClutch = false; this.brake = false; this.feedOn = false; this.tripReason = null;
    this.speedSetpoint = 1; this.feedSetpoint = 1; this.faultLevel = 0; this.fx = { ...NEUTRAL }; this.refOmega = 0; this.accumulator = 0;
    this.impacts = 0; this.lastImpact = -99; this.energyUsed = 0; this.history = []; this.alarms = []; this.activeAlarms.clear(); this.lastSample = -1;
    this.material = new MaterialCircuit(this.config, this.design, DT, running);
    this.rebuildLoop();
    const T = this.temps;
    Object.assign(T, { bearingA: 30, bearingB: 30, pinionBearing: 30, gearbox: 30, winding: 30, cement: 45, airOut: 35 }); T.pinion.fill(30);
    if (running) {
      this.omega = this.refOmega = this.nominalOmega; this.oilPressure = 1; this.film = 1; this.spray = 1; this.feedOn = true;
      this.phase = 'stable'; this.goal = 'main'; this.slipping = true; this.delta = this.runTilt();
      this.driveTorque = this.chargeTorque = this.torqueAt(this.delta);
      const t = this.thermalTargets();
      T.bearingA = t.bearingA; T.bearingB = t.bearingB; T.pinionBearing = t.pinionBearing; T.gearbox = t.gearbox; T.winding = t.winding; T.cement = t.cement; T.airOut = t.airOut;
      t.pinion.forEach((v, i) => { T.pinion[i] = v; });
    }
    this.sensors = this.measure();
    this.history.push(this.sample());
  }

  get nominalOmega() { return (this.design.millRpm * 2 * Math.PI) / 60; }
  get rpm() { return (this.omega * 60) / (2 * Math.PI); }
  get relSpeed() { return Math.abs(this.rpm) / this.design.criticalRpm; }
  /** Filling degree with the present ball mass (fault "low ball charge"). */
  get effectiveJ() { return clamp(this.config.J * this.fx.ballMass, 0.05, 0.5); }
  get ballMass() { return this.design.balls * this.fx.ballMass; }
  private get centroid() { return segmentCentroid(this.config.D, this.effectiveJ); }
  get motion(): MotionState {
    return {
      delta: this.delta, omega: Math.abs(this.omega), relSpeed: this.relSpeed, loops: this.shown.loops, flight: this.shown.flight, millAngle: this.shown.angle,
      lift: this.fx.lift * (1 - 0.7 * this.config.linerWear), moving: this.slipping && this.omega > 0.25 * this.nominalOmega ? 1 : 0,
    };
  }
  get regime() { const m = this.motion; return regime(this.relSpeed, this.slipping ? 1 : 0, m.lift); }

  private rebuildLoop() { this.loopJ = this.effectiveJ; this.loop = buildLoop(this.config.D, this.loopJ); }

  /** Charge torque in kNm at a tilt angle. */
  torqueAt(delta: number) { return this.ballMass * G * this.centroid * Math.sin(delta); }
  /** Factor on the empirical power: material level, liners, and speeds near the critical speed. */
  private powerFactor() {
    const level = this.material.level;
    const cushion = 1 - 0.38 * smoothstep(1.2, 2.6, level);
    const liner = 1 - 0.09 * this.config.linerWear;
    const fast = 1 - smoothstep(0.86, 1.12, this.relSpeed);
    return this.fx.torque * cushion * liner * fast;
  }
  /** Tilt of the cascading charge. It follows from the power formula: arm = torque / (mass x g). */
  runTilt() {
    const arm = 0.2846 * this.config.D * (1.073 - this.effectiveJ) * 60 / (2 * Math.PI) / G;
    return Math.asin(clamp((arm * this.powerFactor()) / this.centroid, 0, 0.98));
  }
  /** The resting charge must be lifted a little further before it breaks loose. */
  breakTilt() { return this.fx.frozen ? rad(105) : Math.min(this.runTilt() + rad(9), rad(75)); }

  /** t·m² at the mill */
  get inertia() {
    const R = this.config.D / 2, c = this.config;
    const mill = c.emptyMass * (1.12 * R) ** 2 * 0.85, charge = this.ballMass * (0.7 * R) ** 2;
    const drive = c.drive === 'gearless' ? 90 * (R + 0.9) ** 2 : 0.4 * (c.motorKW / 4500) * this.design.ratio ** 2;
    return mill + charge + drive;
  }
  /** Rated motor torque transferred to the mill shell, kNm. */
  get ratedTorque() { return (this.config.motorKW / this.nominalOmega) * (this.design.netkW / this.design.motorkW); }
  get torqueLimit() { return this.ratedTorque * (this.config.motor === 'vfd' ? 1.5 : 1.6); }

  // ---------------------------------------------------------------- commands
  interlocks(): Interlock[] {
    const c = this.config, p = (v: number) => `${Math.round(v * 100)} %`;
    const geared = this.design.geared;
    const list: Interlock[] = [
      { id: 'config', name: l('Configuration is valid', 'Konfiguration ist gültig'), value: '', ok: !hasErrors(validate(c)) },
      { id: 'oil', name: l('Mill bearing oil pressure', 'Öldruck Mühlenlager'), value: `${p(this.oilPressure)} (> 70 %)`, ok: this.oilPressure > 0.7 },
      { id: 'flow', name: l('Mill bearing oil flow', 'Ölstrom Mühlenlager'), value: `${p(this.oilPressure ** 0.5)} (> 80 %)`, ok: this.oilPressure ** 0.5 > 0.8 },
      { id: 'film', name: l('Mill is lifted on oil', 'Mühle ist auf Öl angehoben'), value: `${p(this.film)} (> 80 %)`, ok: this.film > 0.8 },
      { id: 'oilTemp', name: l('Bearing temperature', 'Lagertemperatur'), value: `${this.temps.bearingA.toFixed(0)} °C (< 75 °C)`, ok: Math.max(this.temps.bearingA, this.temps.bearingB) < 75 },
      { id: 'winding', name: l('Motor winding temperature', 'Wicklungstemperatur Motor'), value: `${this.temps.winding.toFixed(0)} °C (< 130 °C)`, ok: this.temps.winding < 130 },
      ...(geared ? [{ id: 'spray', name: l('Girth gear spray lubrication ready', 'Sprühschmierung Zahnkranz bereit'), value: p(this.spray), ok: this.spray > 0.6 }] : []),
      { id: 'aux', name: l('Auxiliary drive clutch open', 'Kupplung Hilfsantrieb offen'), value: '', ok: !this.auxClutch },
      { id: 'brake', name: l('Brake of the auxiliary drive released', 'Bremse des Hilfsantriebs gelüftet'), value: '', ok: !this.brake },
      { id: 'still', name: l('Mill stands still (no rocking)', 'Mühle steht still (kein Pendeln)'), value: `${Math.abs(this.rpm).toFixed(2)} rpm`, ok: Math.abs(this.omega) < 0.01 },
      { id: 'guard', name: l('Guards closed, local switch released', 'Schutzhauben zu, Vor-Ort-Schalter frei'), value: '', ok: this.guardClosed },
      { id: 'trip', name: l('No active trip', 'Keine aktive Abschaltung'), value: '', ok: !this.tripReason },
    ];
    return list;
  }
  /** Conditions that must be right before the start sequence may begin. Oil and film are made ready by the sequence itself. */
  private startBlock(): Interlock | null {
    const auto = new Set(['oil', 'flow', 'film', 'spray']);
    return this.interlocks().find((i) => !auto.has(i.id) && !i.ok) ?? null;
  }
  get running() { return ['starting', 'lifting', 'cascading', 'feeding', 'stable', 'stopping'].includes(this.phase); }

  /** Starts the main drive sequence. Returns the reason if it is blocked. */
  start(): L | null {
    if (this.running && this.phase !== 'stopping') return l('The mill is already running.', 'Die Mühle läuft bereits.');
    if (this.phase === 'stopping') { this.go('feeding'); this.goal = 'main'; this.feedOn = true; return null; }
    const b = this.startBlock();
    if (b) return l(`Start blocked: "${b.name.en}" is not fulfilled.`, `Start blockiert: „${b.name.de}“ ist nicht erfüllt.`);
    this.goal = 'main'; this.peakTorque = 0; return null;
  }
  stop() {
    if (this.phase === 'auxiliary') { this.omega = 0; this.brake = true; this.go('auxHeld'); this.goal = 'idle'; return; }
    if (this.running) { this.goal = 'stop'; this.feedOn = false; this.go('stopping'); } else this.goal = 'idle';
  }
  startAux(): L | null {
    if (this.config.drive === 'gearless') return l('A gearless drive needs no auxiliary drive. Its converter can turn the mill slowly.', 'Ein getriebeloser Antrieb braucht keinen Hilfsantrieb. Sein Umrichter kann die Mühle langsam drehen.');
    if (this.running) return l('Blocked: the main drive is running. Both drives must never turn the mill together.', 'Blockiert: Der Hauptantrieb läuft. Beide Antriebe dürfen die Mühle nie gemeinsam drehen.');
    if (this.phase === 'auxHeld') { this.brake = false; this.go('auxiliary'); this.goal = 'aux'; return null; }
    const b = this.startBlock();
    if (b) return l(`Start blocked: "${b.name.en}" is not fulfilled.`, `Start blockiert: „${b.name.de}“ ist nicht erfüllt.`);
    this.goal = 'aux'; return null;
  }
  /** Opens brake and clutch of the auxiliary drive: a lifted charge swings the mill back. */
  releaseBrake() {
    if (this.phase !== 'auxHeld') return;
    this.brake = false; this.auxClutch = false; this.go('rocking');
  }
  resetTrip() {
    if (!this.tripReason) return;
    this.tripReason = null; this.overload = 0; this.activeAlarms.clear(); this.goal = 'idle';
    this.go(Math.abs(this.omega) < 0.004 && Math.abs(this.delta) < rad(1.5) ? 'stopped' : 'rocking');
  }
  setFault(id: FaultId | null, severity = this.severity) {
    this.severity = clamp(severity, 0, 1);
    if (id !== this.faultId) { this.faultId = id && !faultUnavailable(id, this.config) ? id : null; this.faultLevel = 0; }
  }
  trip(reason: L) {
    if (this.tripReason) return;
    this.tripReason = reason; this.feedOn = false; this.auxClutch = false; this.goal = 'idle';
    this.log('trip', 'trip', reason); this.go('trip');
  }
  log(id: string, level: Alarm['level'], text: L) {
    this.alarms.unshift({ id: `${id}-${this.alarmNo++}`, time: this.time, level, text });
    if (this.alarms.length > 60) this.alarms.pop();
  }
  private go(p: Phase) { if (p !== this.phase) { this.phase = p; this.phaseTime = 0; } }

  // ---------------------------------------------------------------- time
  /** Called by the render loop. Runs whole fixed steps only. slow = slow motion of the picture, see display.ts */
  advance(realSeconds: number, factor: number, slow = 1) {
    this.accumulator += Math.min(realSeconds, 0.1) * factor;
    let n = Math.floor(this.accumulator / DT + 1e-9);
    this.accumulator -= n * DT;
    while (n-- > 0) this.step();
    this.sensors = this.measure();
    // fast time makes the process faster, but the machine is not drawn faster than its real nominal speed
    const s = this.shown, w = Math.abs(this.omega);
    s.rate = (factor <= 1 ? factor : Math.min(factor, Math.max(1, this.nominalOmega / Math.max(w, 1e-6)))) * slow;
    const dt = Math.min(realSeconds, 0.1) * s.rate;
    s.angle += this.omega * dt; s.loops += this.loopRate * dt; s.flight += this.flightRate * dt;
    // separator, fan and elevator run up and down with the plant. At fast time they keep their real speed.
    const plant = Math.min(realSeconds, 0.1) * Math.min(factor, 1) * slow;
    s.plantSpeed += clamp((this.running ? 1 : 0) - s.plantSpeed, -1, 1) * (1 - Math.exp((-Math.min(realSeconds, 0.1) * factor) / 3));
    s.plant += s.plantSpeed * plant; if (this.running) s.belt += plant;
  }

  step() {
    this.time += DT; this.phaseTime += DT;
    this.updateFault(); this.sequence(); this.auxiliaries(); this.dynamics();
    const net = this.netPower;
    // while the mill fills up after a start, a level controller gives extra feed
    const boost = this.phase === 'feeding' && !this.faultId ? 1 + clamp(1.6 * (0.99 - this.material.level), 0, 0.8) : 1;
    const u = { feed: this.feedOn ? (this.design.output / 3600) * this.feedSetpoint * this.fx.feed * boost : 0, speed: Math.max(0, this.omega) / this.nominalOmega, power: Math.max(0, net) / this.design.netkW, flow1: this.fx.flow1, flow2: this.fx.flow2, grind: this.fx.grind, separator: this.fx.separator };
    this.material.step(u);
    this.thermal();
    this.energyUsed += (this.plantPower().total * DT) / 3600;
    if (this.time - this.lastSample >= 1) {
      this.lastSample = this.time; this.sensors = this.measure(); this.supervise();
      this.history.push(this.sample()); if (this.history.length > 600) this.history.shift();
    }
  }
  /** kW given to the charge */
  get netPower() { return this.running || this.phase === 'auxiliary' ? this.chargeTorque * this.omega : 0; }
  get motorPower() {
    if (!(this.running || this.phase === 'auxiliary')) return 0;
    const eta = this.phase === 'auxiliary' ? 0.94 : 1;
    return Math.max(0, (this.driveTorque * this.omega) / (this.design.netkW / this.design.motorkW) / eta);
  }

  private updateFault() {
    const target = this.faultId ? this.severity : 0;
    this.faultLevel += clamp(target - this.faultLevel, -DT / 4, DT / 4);
    this.fx = faultEffects(this.faultId, this.faultLevel);
    if (Math.abs(this.effectiveJ - this.loopJ) > 0.004) this.rebuildLoop();
  }

  private sequence() {
    const want = this.goal === 'main' || this.goal === 'aux';
    const t = this.phaseTime;
    switch (this.phase) {
      case 'stopped':
        this.oilWait = want ? this.oilWait + DT : 0;
        if (want && this.oilPressure > 0.9) this.go('lubeReady');
        else if (this.oilWait > 12) { this.oilWait = 0; this.trip(l('Oil pressure too low: the drive stays blocked.', 'Öldruck zu niedrig: Der Antrieb bleibt blockiert.')); }
        break;
      case 'lubeReady':
        if (!want) { this.go('stopped'); break; }
        if (this.film > 0.9 && this.spray > 0.7) this.go('lifted');
        else if (t > 15) this.trip(l('Lubrication is not ready: the drive stays blocked.', 'Schmierung nicht bereit: Der Antrieb bleibt blockiert.'));
        break;
      case 'lifted':
        if (!want) { this.go('stopped'); break; }
        if (t < 1.5) break;
        if (this.goal === 'aux') { this.auxClutch = true; this.go('auxiliary'); }
        else if (this.interlocks().every((i) => i.ok)) { this.refOmega = 0; this.go('starting'); }
        else if (t > 6) this.trip(l('Start conditions not fulfilled.', 'Startbedingungen nicht erfüllt.'));
        break;
      case 'starting': if (this.delta > rad(4)) this.go('lifting'); break;
      case 'lifting': if (this.slipping) this.go('cascading'); else this.checkFrozen(); break;
      case 'cascading':
        if (this.omega > 0.97 * this.refTarget) { this.feedOn = true; this.go('feeding'); } break;
      case 'feeding': {
        const p = this.material.flows.product / this.design.output;
        this.mission = Math.abs(p - this.feedSetpoint * this.fx.feed) < 0.08 && Math.abs(this.material.level - 1) < 0.25 ? this.mission + DT : 0;
        if (this.mission > 15) { this.mission = 0; this.go('stable'); } break;
      }
      case 'stopping': if (t > 12) { this.goal = 'idle'; this.go('rocking'); } break;
      case 'rocking': if (Math.abs(this.omega) < 0.004 && Math.abs(this.delta) < rad(1.5)) { this.omega = 0; this.go('stopped'); } break;
    }
  }
  private get refTarget() { return this.nominalOmega * (this.config.motor === 'vfd' ? this.speedSetpoint : 1); }

  private auxiliaries() {
    const moving = Math.abs(this.omega) > 0.004;
    const pump = this.goal !== 'idle' || this.running || moving || this.phase === 'auxHeld' || this.phase === 'trip' || this.phase === 'rocking';
    const to = (v: number, target: number, tau: number) => v + ((target - v) * DT) / tau;
    this.oilPressure = to(this.oilPressure, pump ? this.fx.oilPressure : 0, pump ? 0.9 : 1.5);
    // hydrostatic lift at standstill, hydrodynamic film in motion; both need oil
    const speedFilm = 0.75 * smoothstep(0.05, 0.6, Math.abs(this.omega) / this.nominalOmega);
    this.film = to(this.film, clamp(this.oilPressure, speedFilm * smoothstep(0.1, 0.4, this.oilPressure), 1), 1.4);
    this.spray = to(this.spray, this.goal !== 'idle' || this.running ? this.fx.spray : 0, 1);
  }

  private dynamics() {
    const I = this.inertia;
    this.chargeTorque = this.torqueAt(this.delta);
    // Bearing and seal friction: small with an oil film, large without.
    // With the main drive on, the normal losses are already part of the efficiencies, so they are not counted twice.
    const fr = ((this.running ? 0 : 0.012) + 0.05 * (1 - clamp(this.film, 0, 1))) * this.design.torque;
    this.frictionTorque = fr * Math.tanh(this.omega / 0.02) + this.omega * 0.12 * this.design.torque * (this.slipping ? (this.running ? 0 : 0.05) : 1);

    this.loopRate = this.flightRate = 0;
    if (this.brake) { this.omega = 0; this.driveTorque = 0; return; }
    if (this.phase === 'auxiliary') {
      // slow turning: speed is fixed by the auxiliary gearbox
      this.omega += clamp((AUX_RPM * 2 * Math.PI) / 60 - this.omega, -0.05 * DT, 0.05 * DT);
      this.driveTorque = Math.max(0, this.chargeTorque + this.frictionTorque);
    } else {
      if (this.running) {
        const ramp = this.nominalOmega / (this.config.motor === 'vfd' ? 14 : 9);
        this.refOmega += clamp(this.refTarget - this.refOmega, -ramp * DT, ramp * DT);
        const need = this.chargeTorque + this.frictionTorque + (this.refOmega - this.omega) * I * 1.5;
        this.driveTorque = clamp(need, 0, this.torqueLimit);
      } else this.driveTorque = 0;
      this.omega += ((this.driveTorque - this.chargeTorque - this.frictionTorque) / I) * DT;
    }
    this.peakTorque = Math.max(this.peakTorque, this.driveTorque);
    this.angle += this.omega * DT;

    // The charge moves with the liner until it breaks loose, then it cascades.
    const run = this.runTilt(), brk = this.breakTilt();
    if (!this.slipping) {
      this.delta += this.omega * DT;
      if (this.delta >= brk) {
        this.slipping = true;
        if (this.fx.frozen) { // the frozen block falls from high up
          this.delta = rad(18); this.impacts++; this.lastImpact = this.time;
          this.log('impact', 'alarm', l('Frozen charge has fallen onto the liner. Risk of heavy damage to shell, bearings and gears.', 'Die festgebackene Füllung ist auf die Panzerung gestürzt. Gefahr schwerer Schäden an Mantel, Lagern und Verzahnung.'));
        }
      } else if (this.delta < -brk) this.delta = -brk;
    } else {
      const v = ((run - this.delta) / 0.8) * DT, max = Math.max(0, this.omega) * DT;
      const change = Math.min(v, max);
      this.delta += change;
      this.loopRate = (this.omega - change / DT) * this.loop.rate; this.loops += this.loopRate * DT;
      this.flightRate = clamp(this.omega / this.nominalOmega, 0, 1); this.flight += this.flightRate * DT;
      if (this.omega <= 1e-4 || (change >= max && this.delta < run - rad(2) && !this.running)) this.slipping = false;
    }
  }

  // ---------------------------------------------------------------- temperatures
  private load() { return clamp(this.motorPower / this.design.motorkW, 0, 1.6); }
  private thermalTargets() {
    const fx = this.fx, load = this.load(), sp = clamp(Math.abs(this.omega) / this.nominalOmega, 0, 1.4);
    const amb = 28;
    const pinion = Array.from({ length: PROFILE_POINTS }, (_, i) => {
      const x = i / (PROFILE_POINTS - 1);
      const nozzle = Math.exp(-(((x - 0.7) / 0.17) ** 2)) * 34 * fx.nozzleBlocked;
      return amb + sp * (34 * load ** 0.7 + 3 * Math.sin(Math.PI * x) + fx.pinionTilt * (x - 0.35) + fx.pinionHeat + nozzle);
    });
    const c = this.config, d = this.design;
    const vent = fx.ventilation, water = this.waterOn ? fx.water : 0, net = Math.max(0, this.netPower);
    // heat balance of the mill, kW/K and kW
    const air = isWet(c.millType) ? 0 : (d.airFlow / 3600) * 1.0 * vent * sp, solid = (this.material.flows.fresh / 3.6) * 0.82 * (isWet(c.millType) ? 3 : 1);
    const loss = 5 + (d.closed ? 8 : 0), cool = Math.min(net * 0.7, (isWet(c.millType) ? 0 : c.waterHeat) * water * clamp(solid / 28, 0, 1));
    const feedT = isWet(c.millType) ? 25 : 70;
    const cement = clamp((net * 0.95 - cool + solid * feedT + (air + loss) * amb) / (air + solid + loss), amb, 190);
    return {
      bearingA: amb + 20 * sp + fx.bearingHeat * (0.3 + 0.7 * sp), bearingB: amb + 19 * sp + 0.25 * fx.bearingHeat * sp,
      pinion, pinionBearing: amb + 27 * sp * (0.5 + 0.5 * load) + fx.pinionBearingHeat * sp, gearbox: amb + 36 * sp * (0.4 + 0.6 * load) + fx.gearboxHeat * sp,
      winding: amb + 68 * load * load * (1 + 0.6 * Math.max(0, fx.loadShare - 0.5)), cement, airOut: amb + (cement - amb) * 0.88,
    };
  }
  private thermal() {
    const t = this.thermalTargets(), T = this.temps;
    const k = (tau: number) => (DT * THERMAL_FACTOR) / tau;
    T.bearingA += (t.bearingA - T.bearingA) * k(500); T.bearingB += (t.bearingB - T.bearingB) * k(500);
    T.pinionBearing += (t.pinionBearing - T.pinionBearing) * k(400); T.gearbox += (t.gearbox - T.gearbox) * k(700); T.winding += (t.winding - T.winding) * k(700);
    T.cement += (t.cement - T.cement) * k(900); T.airOut += (t.airOut - T.airOut) * k(800);
    for (let i = 0; i < T.pinion.length; i++) T.pinion[i] += (t.pinion[i] - T.pinion[i]) * k(350);
  }

  // ---------------------------------------------------------------- measurement and protection
  plantPower() {
    const d = this.design, m = this.motorPower, on = this.running || this.feedOn;
    const f = d.sepFeed > 0 ? this.material.flows.discharge / d.sepFeed : 0;
    const fan = on ? d.fankW * this.fx.ventilation : 0;
    const separator = on ? d.separatorkW * (0.6 + 0.4 * f) + d.separatorFankW : 0;
    const elevator = on ? d.elevatorkW * (0.2 + 0.8 * f) : 0;
    return { mill: m, fan, separator, elevator, total: m + fan + separator + elevator };
  }
  measure(): Sensors {
    const d = this.design, fl = this.material.flows, sp = Math.abs(this.omega) / this.nominalOmega, load = this.load(), p = this.plantPower();
    const lines = vibrationLines(this.config, d, this.fx, sp, load);
    const level = this.material.level, noise = 0.6 * Math.sin(this.time * 1.7) + 0.4 * Math.sin(this.time * 0.61);
    const sound = sp < 0.02 ? 0 : clamp((76 - 26 * (level - 1) - (level > 1 ? 12 * (level - 1) : 0) + this.fx.soundAdd) * clamp(sp, 0, 1.15) + noise, 2, 120);
    const share = this.config.drive === 'dual' ? this.fx.loadShare : 1;
    return {
      motorPower: this.motorPower, motorLoad: this.motorPower / this.config.motorKW,
      // starting current: torque based, so it is high although the power is still low
      current: this.running || this.phase === 'auxiliary' ? (this.phase === 'auxiliary' ? 0 : (this.driveTorque / this.ratedTorque) * 100) : 0,
      millRpm: this.rpm, relSpeed: this.relSpeed, sound, elevator: p.elevator,
      bearingA: this.temps.bearingA, bearingB: this.temps.bearingB, oilPressure: this.oilPressure * 100, oilFilm: this.film * 100,
      vibration: overallRms(lines, noiseLevel(this.fx, load)), pinionTemp: [...this.temps.pinion], pinionBearing: this.temps.pinionBearing, gearbox: this.temps.gearbox, winding: this.temps.winding,
      airOut: this.temps.airOut, cement: this.temps.cement,
      dp: isWet(this.config.millType) ? 0 : (this.running ? 1 : 0) * 14 * (0.6 + 0.4 * level) * this.fx.dp, separatorRpm: d.closed && this.running ? 160 : 0,
      product: fl.product, returns: fl.returns, discharge: fl.discharge, fresh: fl.fresh, level, circulation: fl.product > 1 ? fl.discharge / fl.product : 0,
      energy: fl.product > 5 ? p.total / fl.product : 0, millTorque: this.driveTorque, chargeTilt: (this.delta * 180) / Math.PI,
      airFlow: isWet(this.config.millType) || !this.running ? 0 : d.airFlow * this.fx.ventilation, water: this.running && this.waterOn ? d.water * this.fx.water : 0,
      motor1: this.motorPower * share, motor2: this.config.drive === 'dual' ? this.motorPower * (1 - share) : 0,
    };
  }
  private sample(): Sample {
    const s = this.sensors;
    return { t: this.time, motorPower: s.motorPower, millRpm: s.millRpm, sound: s.sound, elevator: s.elevator, bearingA: s.bearingA, vibration: s.vibration, pinionMax: Math.max(...s.pinionTemp), cement: s.cement, airOut: s.airOut, oilPressure: s.oilPressure, product: s.product, returns: s.returns, level: s.level * 100, energy: s.energy, torque: s.millTorque, separatorRpm: s.separatorRpm, dp: s.dp };
  }
  /** Once per simulated second: alarms and the virtual protective response. */
  private supervise() {
    const s = this.sensors, T = this.temps, main = this.running;
    const alarm = (id: string, on: boolean, text: L) => {
      if (on && !this.activeAlarms.has(id)) { this.activeAlarms.add(id); this.log(id, 'alarm', text); }
      if (!on) this.activeAlarms.delete(id);
    };
    const guard = (on: boolean, text: L) => { if (on && this.protection && !this.tripReason) this.trip(text); };
    const pMax = Math.max(...T.pinion), pMin = Math.min(...T.pinion);
    alarm('level', this.material.level > 1.5, l('Mill is filling up: sound falls, power falls.', 'Die Mühle läuft voll: Geräusch und Leistung fallen.'));
    alarm('empty', main && this.phase !== 'cascading' && this.phase !== 'lifting' && this.phase !== 'starting' && this.material.level < 0.5, l('Too little material: balls hit the liners.', 'Zu wenig Material: Kugeln treffen die Panzerung.'));
    alarm('vib', s.vibration > 4.5, l('Pinion vibration is high.', 'Schwingung am Ritzel ist hoch.'));
    alarm('pinion', pMax > 85, l('Pinion temperature is high.', 'Ritzeltemperatur ist hoch.'));
    alarm('profile', pMax - pMin > 15, l('Pinion temperature is uneven over the face width.', 'Ritzeltemperatur ist über die Zahnbreite ungleichmäßig.'));
    alarm('bearing', Math.max(T.bearingA, T.bearingB) > 65, l('Main bearing temperature is high.', 'Hauptlagertemperatur ist hoch.'));
    alarm('pbrg', T.pinionBearing > 80, l('Pinion bearing temperature is high.', 'Ritzellagertemperatur ist hoch.'));
    alarm('gbx', T.gearbox > 72, l('Gearbox temperature is high.', 'Getriebetemperatur ist hoch.'));
    alarm('cement', !isWet(this.config.millType) && T.cement > 120, l('Cement temperature is too high.', 'Zementtemperatur ist zu hoch.'));
    alarm('dp', s.dp > 24, l('Differential pressure of the mill is high.', 'Differenzdruck der Mühle ist hoch.'));
    alarm('circ', this.design.closed && s.circulation > 1.5 * this.design.circulation, l('Circulation factor is high.', 'Umlaufzahl ist hoch.'));
    alarm('share', this.config.drive === 'dual' && main && Math.abs(this.fx.loadShare - 0.5) > 0.08, l('The two pinions do not share the load equally.', 'Die beiden Ritzel teilen sich die Last nicht gleichmäßig.'));
    alarm('high', this.relSpeed > 0.85, l('Speed is close to the critical speed: balls hit the liner.', 'Drehzahl nahe der kritischen Drehzahl: Kugeln treffen die Panzerung.'));

    guard(main && this.oilPressure < 0.5, l('Bearing oil pressure lost.', 'Öldruck im Lager ausgefallen.'));
    guard(main && Math.max(T.bearingA, T.bearingB) > 80, l('Main bearing too hot.', 'Hauptlager zu heiß.'));
    guard(main && s.vibration > 9, l('Vibration above the trip limit.', 'Schwingung über dem Abschaltgrenzwert.'));
    guard(main && pMax > 100, l('Pinion too hot.', 'Ritzel zu heiß.'));
    if (this.protection && this.material.level > 2.2 && this.feedOn && main) { this.feedOn = false; this.log('feedstop', 'info', l('Feed stopped automatically: mill is overfilled.', 'Aufgabe automatisch gestoppt: Mühle ist überfüllt.')); }
    if (!this.feedOn && this.phase !== 'stopping' && (this.phase === 'feeding' || this.phase === 'stable') && this.material.level < 1.2) this.feedOn = true;
    // overload and stall
    const over = main && (this.driveTorque > 1.15 * this.ratedTorque);
    this.overload = over ? this.overload + 1 : Math.max(0, this.overload - 2);
    if (this.overload > 25 && !this.tripReason) this.trip(l('Motor overload: the drive cannot turn this charge.', 'Motorüberlast: Der Antrieb kann diese Füllung nicht drehen.'));
  }
  /** Checked every step while the charge is lifted: a healthy charge must have started to slide by now. */
  private checkFrozen() {
    if (this.frozenMonitor && this.phase === 'lifting' && !this.slipping && this.delta > Math.min(rad(80), this.runTilt() + rad(17)))
      this.trip(l('Frozen charge detected: torque keeps rising although the charge should already cascade.', 'Festgebackene Füllung erkannt: Das Drehmoment steigt weiter, obwohl die Füllung schon abrollen müsste.'));
  }
  /** Values for JSON export. */
  snapshot() {
    return {
      time: this.time, phase: this.phase, angle: this.angle, omega: this.omega, chargeTilt: this.delta, sensors: this.sensors,
      material: { chamber1: this.material.chamber1, chamber2: this.material.chamber2, inventory: this.material.inventory, fed: this.material.fed, produced: this.material.produced, balanceError: this.material.balanceError },
      energy: { kWh: this.energyUsed, plant: this.plantPower() }, fault: this.faultId, severity: this.severity,
      health: this.health(),
    };
  }
  /** Educational health indicators 0..100. */
  health() {
    const s = this.sensors, T = this.temps, c = (v: number) => Math.round(clamp(v, 0, 100));
    const pMax = Math.max(...T.pinion), pMin = Math.min(...T.pinion);
    return {
      girthGear: this.design.geared ? c(100 - 9 * Math.max(0, s.vibration - 1.8) - 1.6 * Math.max(0, pMax - pMin - 8) - 1.5 * Math.max(0, pMax - 75)) : 100,
      pinionBearing: this.design.geared ? c(100 - 55 * this.fx.pinionBearing - 1.2 * Math.max(0, T.pinionBearing - 65)) : 100,
      gearbox: this.config.drive === 'gearless' ? 100 : c(100 - 50 * this.fx.gearboxMesh - 45 * this.fx.gearboxBearing - 1.5 * Math.max(0, T.gearbox - 70)),
      mainBearings: c(100 - 2.2 * Math.max(0, T.bearingA - 55) - 60 * (this.running ? Math.max(0, 0.9 - this.oilPressure) : 0)),
      liners: c(100 - 70 * this.config.linerWear - 55 * (1 - this.fx.lift) - 45 * this.fx.soundBang),
      balls: c(100 - 190 * (1 - this.fx.ballMass) - 130 * Math.max(0, 1 - this.fx.grind)),
      diaphragm: isTwoChamber(this.config.millType) || this.config.millType === 'D' ? c(100 - 70 * Math.max(0, 1 - this.fx.flow1) - 75 * this.fx.ballLeak) : 100,
    };
  }
}
