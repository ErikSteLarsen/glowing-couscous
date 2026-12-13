import { clamp } from './encoders.ts';
import type { TrainerMode } from './control-point.ts';

/**
 * Rider and trainer physics shared by every simulated device. Deterministic for a seed, and
 * independent of wall-clock time: `step(dt)` advances it, so tests can drive it directly.
 *
 * Power
 *  - ERG: delivered power follows the target with a first-order lag (tau 1.5 s). Below 40 rpm the
 *    flywheel cannot hold the target, so the achievable target falls linearly with cadence.
 *  - Resistance: P = RESISTANCE_WATTS_PER_LEVEL * level * (cadence / 90), level = wire value / 10,
 *    so level 10.0 at 90 rpm is 200 W.
 *  - Simulation / free ride: P = rider effort (plus sprint), with a short 0.5 s lag.
 *  - Zero cadence always means zero power.
 *  - Reported power carries +/-2 % noise; the underlying state does not.
 * Speed: v' = (eta * P / max(v, 1) - Crr m g cos - m g sin - Cw (v + wind)|v + wind|) / m, with
 * m = 80 kg, Cw = 0.5 rho CdA (CdA 0.32 m2, rho 1.225 kg/m3 by default; a Set Indoor Bike Simulation
 * command overrides Crr, Cw, grade and wind). ERG and resistance modes ride a flat default road.
 * Heart rate: first-order toward rest + (max - rest) * clamp(0.8 * P / FTP, 0, 1), tau 30 s rising,
 * 45 s falling, +/-1 bpm noise.
 */

export const RESISTANCE_WATTS_PER_LEVEL = 20;
const MASS_KG = 80;
const GRAVITY = 9.80665;
const DRIVETRAIN_EFFICIENCY = 0.97;
const DEFAULT_CRR = 0.004;
const DEFAULT_CW = 0.5 * 1.225 * 0.32;
export const WHEEL_CIRCUMFERENCE_M = 2.105;

export type RiderSettings = {
  targetCadenceRpm: number;
  effortWatts: number;
  ftpWatts: number;
  restingHeartRate: number;
  maxHeartRate: number;
};

const DEFAULT_RIDER: RiderSettings = { targetCadenceRpm: 90, effortWatts: 150, ftpWatts: 250, restingHeartRate: 55, maxHeartRate: 185 };

export type ModelOptions = {
  seed?: number;
  rider?: Partial<RiderSettings>;
  /** Start the cumulative crank counter here (tests use it to cross the 16-bit wrap). */
  initialCrankRevolutions?: number;
  initialWheelRevolutions?: number;
  /** Seconds on the device clock at start; event times derive from it. */
  clockStartSec?: number;
};

export type ModelSnapshot = {
  cadenceRpm: number;
  powerWatts: number;
  speedKmh: number;
  distanceMeters: number;
  heartRateBpm: number;
  gradePercent: number;
  mode: TrainerMode['kind'];
  targetPowerWatts: number | null;
};

export type CumulativeEvent = { revolutions: number; eventTimeSec: number };

export function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RideModel {
  readonly rider: RiderSettings;
  mode: TrainerMode = { kind: 'free' };
  clockSec: number;

  private readonly random: () => number;
  private readonly seed: number;
  private cadenceDrift = 0;
  private pedalling = 1;
  private sprintLeftSec = 0;
  private deliveredPower = 0;
  private speedMps = 0;
  private distance = 0;
  private heartRate: number;
  private crankRevs: number;
  private wheelRevs: number;
  private crankEventSec: number;
  private wheelEventSec: number;
  private cadenceNow = 0;
  private noise = { power: 0, heart: 0 };

  constructor(options: ModelOptions = {}) {
    this.seed = options.seed ?? 1;
    this.random = mulberry32(this.seed);
    this.rider = { ...DEFAULT_RIDER, ...options.rider };
    this.heartRate = this.rider.restingHeartRate;
    this.clockSec = options.clockStartSec ?? 0;
    this.crankRevs = options.initialCrankRevolutions ?? 0;
    this.wheelRevs = options.initialWheelRevolutions ?? 0;
    this.crankEventSec = this.clockSec;
    this.wheelEventSec = this.clockSec;
    this.cadenceNow = this.rider.targetCadenceRpm;
  }

  /** Back to the defaults: rider settings, trainer mode and every lagged state. Cumulative counters keep counting, as on a real sensor. */
  reset() {
    Object.assign(this.rider, DEFAULT_RIDER);
    this.mode = { kind: 'free' };
    this.cadenceDrift = 0;
    this.pedalling = 1;
    this.wantsToPedal = true;
    this.sprintLeftSec = 0;
    this.deliveredPower = 0;
    this.speedMps = 0;
    this.distance = 0;
    this.heartRate = this.rider.restingHeartRate;
    this.cadenceNow = this.rider.targetCadenceRpm;
  }

  /** Rider asks to stop (true) or resume pedalling (false); cadence ramps over 2 s. */
  private wantsToPedal = true;
  stopPedalling(stop = true) { this.wantsToPedal = !stop; }
  sprint(seconds = 10) { this.sprintLeftSec = seconds; }

  private gauss() {
    return (this.random() + this.random() + this.random() - 1.5) * 2;
  }

  /** The achievable ERG target at this cadence (watts). */
  private ergCapacity(target: number) {
    const cadence = this.cadenceNow;
    return cadence >= 40 ? target : target * clamp(cadence / 40, 0, 1);
  }

  private demandedPower(): number {
    const effort = this.rider.effortWatts + (this.sprintLeftSec > 0 ? 400 : 0);
    switch (this.mode.kind) {
      case 'erg': return this.ergCapacity(this.mode.watts);
      case 'resistance': return RESISTANCE_WATTS_PER_LEVEL * (this.mode.level / 10) * (this.cadenceNow / 90);
      default: return effort;
    }
  }

  step(dt: number) {
    if (dt <= 0) return;
    // Sub-step so a throttled tab does not make the lags unstable.
    const parts = Math.ceil(dt / 0.25);
    for (let i = 0; i < parts; i += 1) this.substep(dt / parts);
  }

  private substep(dt: number) {
    this.clockSec += dt;
    if (this.sprintLeftSec > 0) this.sprintLeftSec = Math.max(0, this.sprintLeftSec - dt);

    // Cadence: target with a slow +/-3 rpm drift, ramped to zero over 2 s when the rider stops.
    this.cadenceDrift = clamp(this.cadenceDrift + (-this.cadenceDrift / 20) * dt + this.gauss() * 1.2 * Math.sqrt(dt), -3, 3);
    const direction = this.wantsToPedal ? 1 : -1;
    this.pedalling = clamp(this.pedalling + direction * (dt / 2), 0, 1);
    const previousCadence = this.cadenceNow;
    this.cadenceNow = Math.max(0, (this.rider.targetCadenceRpm + (this.rider.targetCadenceRpm > 0 ? this.cadenceDrift : 0)) * this.pedalling);

    // Power.
    const demand = this.cadenceNow <= 0.01 ? 0 : this.demandedPower();
    const tau = this.mode.kind === 'erg' ? 1.5 : 0.5;
    this.deliveredPower += (demand - this.deliveredPower) * (1 - Math.exp(-dt / tau));
    if (this.cadenceNow <= 0.01) this.deliveredPower = 0;

    // Speed from the bike physics.
    const sim = this.mode.kind === 'sim' ? this.mode : null;
    const grade = Math.atan((sim?.gradePercent ?? 0) / 100);
    const crr = sim?.crr ?? DEFAULT_CRR;
    const cw = sim ? sim.cwKgPerM : DEFAULT_CW;
    const wind = sim?.windMps ?? 0;
    const air = this.speedMps + wind;
    const drive = this.deliveredPower > 0 ? (DRIVETRAIN_EFFICIENCY * this.deliveredPower) / Math.max(this.speedMps, 1) : 0;
    const resist = crr * MASS_KG * GRAVITY * Math.cos(grade) + MASS_KG * GRAVITY * Math.sin(grade) + cw * air * Math.abs(air);
    this.speedMps = Math.max(0, this.speedMps + ((drive - resist) / MASS_KG) * dt);
    this.distance += this.speedMps * dt;

    // Heart rate.
    const { restingHeartRate: rest, maxHeartRate: max, ftpWatts } = this.rider;
    const heartTarget = rest + (max - rest) * clamp((this.deliveredPower / Math.max(1, ftpWatts)) * 0.8, 0, 1);
    const heartTau = heartTarget > this.heartRate ? 30 : 45;
    this.heartRate += (heartTarget - this.heartRate) * (1 - Math.exp(-dt / heartTau));

    // Cumulative crank and wheel events. An event time is when the last full revolution completed.
    const crankRate = (previousCadence + this.cadenceNow) / 2 / 60;
    this.crankFraction += crankRate * dt;
    if (this.crankFraction >= 1) {
      const whole = Math.floor(this.crankFraction);
      this.crankFraction -= whole;
      this.crankRevs += whole;
      this.crankEventSec = this.clockSec - (crankRate > 0 ? this.crankFraction / crankRate : 0);
    }
    this.wheelFraction += this.speedMps * dt / WHEEL_CIRCUMFERENCE_M;
    if (this.wheelFraction >= 1) {
      const whole = Math.floor(this.wheelFraction);
      this.wheelFraction -= whole;
      this.wheelRevs += whole;
      this.wheelEventSec = this.clockSec - (this.speedMps > 0 ? (this.wheelFraction * WHEEL_CIRCUMFERENCE_M) / this.speedMps : 0);
    }
    this.noise = { power: (this.random() * 2 - 1) * 0.02, heart: this.random() * 2 - 1 };
  }

  private crankFraction = 0;
  private wheelFraction = 0;

  get cadenceRpm() { return this.cadenceNow; }
  get powerWatts() { return Math.max(0, this.deliveredPower * (1 + this.noise.power)); }
  /** Power without noise, for assertions on the lag and the target. */
  get deliveredPowerWatts() { return this.deliveredPower; }
  get speedKmh() { return this.speedMps * 3.6; }
  get distanceMeters() { return this.distance; }
  get heartRateBpm() { return Math.round(this.heartRate + this.noise.heart); }
  get gradePercent() { return this.mode.kind === 'sim' ? this.mode.gradePercent : 0; }
  get crank(): CumulativeEvent { return { revolutions: this.crankRevs, eventTimeSec: this.crankEventSec }; }
  get wheel(): CumulativeEvent { return { revolutions: this.wheelRevs, eventTimeSec: this.wheelEventSec }; }

  snapshot(): ModelSnapshot {
    return {
      cadenceRpm: this.cadenceRpm,
      powerWatts: this.powerWatts,
      speedKmh: this.speedKmh,
      distanceMeters: this.distanceMeters,
      heartRateBpm: this.heartRateBpm,
      gradePercent: this.gradePercent,
      mode: this.mode.kind,
      targetPowerWatts: this.mode.kind === 'erg' ? this.mode.watts : null,
    };
  }
}
