import type { Design } from '../config/design';
import type { Config } from '../config/types';
import { clamp } from '../engineering/guard';

/**
 * Material circuit with two size classes: coarse and fine (fine = passes the test sieve).
 * Masses in t, flows in t/s. Both chambers are mixed tanks, elevator and return line are true transport delays.
 */
export const DELAY_ELEVATOR = 30;
export const DELAY_RETURN = 40;

class DelayLine {
  private c: Float64Array; private f: Float64Array; private i = 0;
  sum = 0;
  constructor(seconds: number, dt: number, coarse: number, fine: number) {
    const n = Math.max(1, Math.round(seconds / dt));
    this.c = new Float64Array(n).fill(coarse * dt); this.f = new Float64Array(n).fill(fine * dt);
    this.sum = n * (coarse + fine) * dt;
  }
  /** masses in, masses out after the delay */
  push(c: number, f: number): [number, number] {
    const out: [number, number] = [this.c[this.i], this.f[this.i]];
    this.c[this.i] = c; this.f[this.i] = f; this.i = (this.i + 1) % this.c.length;
    this.sum += c + f - out[0] - out[1];
    return out;
  }
}

export interface MaterialInput {
  /** fresh feed t/s */ feed: number;
  /** mill speed / nominal speed, 0 when standing */ speed: number;
  /** net power / nominal net power */ power: number;
  flow1: number; flow2: number; grind: number; separator: number;
}

export class MaterialCircuit {
  c1 = 0; f1 = 0; c2 = 0; f2 = 0;
  fed = 0; produced = 0; initial = 0;
  /** last flows in t/h */
  flows = { fresh: 0, returns: 0, millFeed: 0, between: 0, discharge: 0, product: 0, fineShare: 0 };
  readonly nominal1: number; readonly nominal2: number;
  private tau1: number; private tau2: number; private g1: number; private g2: number; private c1n: number; private c2n: number;
  private rFine: number; private rCoarse: number;
  private elevator: DelayLine; private returns: DelayLine;
  readonly single: boolean;

  constructor(private cfg: Config, d: Design, private dt: number, running: boolean) {
    const L = d.L; this.single = cfg.L2 <= 0;
    // hold-up: a third of the material is in chamber 1
    this.nominal1 = this.single ? cfg.materialMass : cfg.materialMass * clamp((cfg.L1 / L) * 1.13, 0.2, 0.7);
    this.nominal2 = this.single ? 0 : cfg.materialMass - this.nominal1;
    const A = d.sepFeed / 3600, P = d.output / 3600, R = d.returns / 3600;
    const f = d.closed ? cfg.sieveF / 100 : 0.95, g = d.closed ? cfg.sieveG / 100 : 0;
    const fineIn = R * g, made = P * f;
    this.tau1 = this.nominal1 / A; this.tau2 = this.single ? 1 : this.nominal2 / A;
    const share1 = this.single ? 1 : 0.4;
    this.g1 = made * share1; this.g2 = made * (1 - share1);
    this.c1n = this.nominal1 * (1 - (fineIn + this.g1) / A);
    this.c2n = this.nominal2 * (1 - (fineIn + made) / A);
    // separator: which part of fine and coarse goes to the product
    const aFine = (fineIn + made) / A;
    this.rFine = d.closed ? (P * f) / (A * aFine) : 1;
    this.rCoarse = d.closed ? (P * (1 - f)) / (A * (1 - aFine)) : 1;
    const run = running ? 1 : 0.35;
    this.c1 = this.c1n * run; this.f1 = (this.nominal1 - this.c1n) * run;
    this.c2 = this.c2n * run; this.f2 = (this.nominal2 - this.c2n) * run;
    const q = running ? 1 : 0;
    this.elevator = new DelayLine(DELAY_ELEVATOR, dt, q * A * (1 - aFine), q * A * aFine);
    this.returns = new DelayLine(DELAY_RETURN, dt, q * R * (1 - g), q * R * g);
    if (running) this.flows = { fresh: d.output, returns: d.returns, millFeed: d.sepFeed, between: d.sepFeed, discharge: d.sepFeed, product: d.output, fineShare: f };
    this.initial = this.inventory;
  }
  get chamber1() { return this.c1 + this.f1; }
  get chamber2() { return this.c2 + this.f2; }
  get inMill() { return this.chamber1 + this.chamber2; }
  /** material in the mill compared with normal running */
  get level() { return this.inMill / this.cfg.materialMass; }
  get level1() { return this.chamber1 / this.nominal1; }
  get level2() { return this.single ? this.level1 : this.chamber2 / this.nominal2; }
  get inventory() { return this.inMill + this.elevator.sum + this.returns.sum + this.pendingC + this.pendingF; }
  /** must stay zero: input - output - change of inventory */
  get balanceError() { return this.initial + this.fed - this.produced - this.inventory; }

  step(u: MaterialInput) {
    const dt = this.dt, sp = clamp(u.speed, 0, 1.4);
    // a full mill cannot take more feed
    const fresh = Math.max(0, u.feed) * dt * clamp((3.4 - this.level) / 0.4, 0, 1);
    const [rc, rf] = this.returns.push(this.pendingC, this.pendingF);
    this.c1 += fresh + rc; this.f1 += rf; this.fed += fresh;

    // Grinding needs power and coarse material. More material helps less and less.
    const rate = (c: number, cn: number) => { const x = cn > 0 ? c / cn : 0; return (3 * x) / (1 + 2 * x); };
    const g1 = Math.min(this.c1, this.g1 * dt * u.power * u.grind * rate(this.c1, this.c1n));
    this.c1 -= g1; this.f1 += g1;
    const q1 = Math.min(1, (dt / this.tau1) * sp * u.flow1);
    let dc = this.c1 * q1, df = this.f1 * q1;
    this.c1 -= dc; this.f1 -= df;
    const between = dc + df;
    if (!this.single) {
      this.c2 += dc; this.f2 += df;
      const g2 = Math.min(this.c2, this.g2 * dt * u.power * u.grind * rate(this.c2, this.c2n));
      this.c2 -= g2; this.f2 += g2;
      const q2 = Math.min(1, (dt / this.tau2) * sp * u.flow2);
      dc = this.c2 * q2; df = this.f2 * q2;
      this.c2 -= dc; this.f2 -= df;
    }
    const [ec, ef] = this.elevator.push(dc, df);
    const pf = ef * clamp(this.rFine * u.separator, 0, 1), pc = ec * this.rCoarse;
    this.pendingC = ec - pc; this.pendingF = ef - pf;
    this.produced += pf + pc;
    const h = 3600 / dt, fl = this.flows;
    fl.fresh = fresh * h; fl.returns = (rc + rf) * h; fl.millFeed = fl.fresh + fl.returns; fl.between = between * h;
    fl.discharge = (dc + df) * h; fl.product = (pc + pf) * h; fl.fineShare = pc + pf > 1e-12 ? pf / (pc + pf) : 0;
  }
  /** material leaving the separator enters the return line in the next step */
  private pendingC = 0; private pendingF = 0;
}
