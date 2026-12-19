/**
 * How the course rider sits and pedals: the riding position chosen from actual speed, gradient and
 * power, and a virtual drivetrain that sets cadence when no cadence sensor is connected.
 * Pure module (no DOM); the course view owns timing and drawing. Positions share their thresholds
 * with the drag model in `virtual-course.ts`, so what you see matches the physics.
 */
import { POSITION_THRESHOLDS as T } from './virtual-course.ts';

/** `tops`: sitting up, hands on the tops. `climbing`: seated climb, hands on the tops. `sprint`: out of the saddle on the drops. */
export type RiderPosition = 'tops' | 'hoods' | 'drops' | 'tuck' | 'climbing' | 'standing' | 'sprint';

export type PoseInput = {
  speedMps: number;
  /** Gradient as a fraction (0.06 is 6 %). */
  gradient: number;
  powerWatts: number;
  /** Body weight, kg. */
  riderKg: number;
};

export type Gear = { chainring: number; cog: number; ratio: number };

const CHAINRINGS = [34, 50] as const;
const COGS = [34, 30, 27, 24, 21, 19, 17, 15, 14, 13, 12, 11] as const;
/** A 50/34 chainset with an 11–34 cassette, in shifting order: small ring up to the 14, then the big ring from the 19. */
export const GEARS: ReadonlyArray<Gear> = [
  ...COGS.filter((cog) => cog >= 14).map((cog) => ({ chainring: CHAINRINGS[0], cog, ratio: CHAINRINGS[0] / cog })),
  ...COGS.filter((cog) => cog <= 19).map((cog) => ({ chainring: CHAINRINGS[1], cog, ratio: CHAINRINGS[1] / cog })),
];
/** 700×25c tyre. */
const WHEEL_CIRCUMFERENCE_M = 2.1;
/** Below 25 km/h at an easy effort, the rider sits up on the tops. */
const EASY_SPEED_MPS = 25 / 3.6;
const EASY_WATTS_PER_KG = 1.5;
/** A surge on a climb: this much above the recent average power. */
const SURGE_RATIO = 1.3;
const SURGE_MIN_WATTS_PER_KG = 3;
/** Pulling away under real power happens out of the saddle: from a standstill anywhere, or below this on flatter roads. */
const PULL_AWAY_SPEED_MPS = 3;
const STANDSTILL_MPS = 1;
const PULL_AWAY_WATTS_PER_KG = 3;
/** The average that surges are measured against follows power over about this many seconds. */
const AVERAGE_WINDOW_SEC = 20;
/**
 * Dead band around every threshold: a new position counts only when it would still be chosen with
 * speed, power and gradient nudged by these margins. The drops use the speed margin on exit only.
 */
const MARGIN = { speedMps: 1 / 3.6, powerShare: 0.07, powerWatts: 3, gradient: 0.003 } as const;

/** A new position must hold this long before the rider moves; standing up is quicker. */
const HOLD_SEC = 0.6;
const STAND_HOLD_SEC = 0.3;
const SHIFT_SEC = 0.35;
/** Cadence the rider shifts to stay within, rpm. */
const CADENCE_BANDS = {
  seated: [78, 100],
  standing: [62, 82],
  sprint: [90, 118],
} as const;
const PREFERRED_CADENCE_RPM = 90;
const MAX_CADENCE_RPM = 125;
/** Cadence while pulling away from a standstill, before the gear has any speed to work with. */
const START_CADENCE_RPM = 45;

export type RiderPose = {
  position: RiderPosition;
  /** The position being waited on, and for how long it has held. */
  pending: RiderPosition;
  pendingSec: number;
  /** Index into GEARS; -1 until the first update picks one. */
  gear: number;
  shiftCooldownSec: number;
  /** Virtual cadence, rpm. */
  cadenceRpm: number;
  /** Slow average of power, to spot surges. Null before the first update. */
  averageWatts: number | null;
};

export function createRiderPose(): RiderPose {
  return { position: 'hoods', pending: 'hoods', pendingSec: 0, gear: -1, shiftCooldownSec: 0, cadenceRpm: 0, averageWatts: null };
}

/** Cadence in rpm at a speed in a gear. */
export function cadenceInGear(speedMps: number, gear: Gear): number {
  return (Math.max(0, speedMps) / (WHEEL_CIRCUMFERENCE_M * gear.ratio)) * 60;
}

/** The position a rider would take right now, before any settling delay. */
export function positionFor(input: PoseInput, averageWatts: number | null = null): RiderPosition {
  const { speedMps, gradient } = input;
  const power = Math.max(0, input.powerWatts);
  const wattsPerKg = power / input.riderKg;
  if (wattsPerKg >= T.sprintWattsPerKg) return 'sprint';
  if (power < T.pedallingWatts) {
    if (speedMps >= T.tuckSpeedMps && gradient <= T.tuckGradient) return 'tuck';
    return speedMps < EASY_SPEED_MPS ? 'tops' : 'hoods';
  }
  const surging = averageWatts !== null && power > averageWatts * SURGE_RATIO && wattsPerKg >= SURGE_MIN_WATTS_PER_KG;
  if (gradient >= T.standGradient && (wattsPerKg >= T.standWattsPerKg || surging)) return 'standing';
  // A slow, steady climber stays seated; only getting going from a standstill stands them up on a climb.
  const pullingAway = speedMps < STANDSTILL_MPS || (speedMps < PULL_AWAY_SPEED_MPS && gradient < T.climbGradient);
  if (pullingAway && wattsPerKg >= PULL_AWAY_WATTS_PER_KG) return 'standing';
  if (gradient >= T.climbGradient && speedMps < T.climbMaxSpeedMps) return 'climbing';
  if (speedMps >= T.dropsSpeedMps) return 'drops';
  if (speedMps < EASY_SPEED_MPS && wattsPerKg < EASY_WATTS_PER_KG) return 'tops';
  return 'hoods';
}

/** The position for this input, or the current one while the input sits inside a threshold's dead band. */
function settledPosition(current: RiderPosition, input: PoseInput, averageWatts: number | null): RiderPosition {
  const wanted = positionFor(input, averageWatts);
  if (wanted === current) return current;
  // Coasting ends the drops even when speed hovers between the tops and hoods.
  if (current === 'drops' && input.powerWatts < T.pedallingWatts && (wanted === 'tops' || wanted === 'hoods')) return wanted;
  // Enter at exactly 25 km/h while preserving the speed margin at the climbing threshold.
  const speedFloor = wanted === 'drops' ? T.dropsSpeedMps : 0;
  const powerMargin = input.powerWatts * MARGIN.powerShare + MARGIN.powerWatts;
  const nudged: ReadonlyArray<PoseInput> = [
    { ...input, speedMps: input.speedMps + MARGIN.speedMps },
    { ...input, speedMps: Math.max(speedFloor, input.speedMps - MARGIN.speedMps) },
    { ...input, powerWatts: input.powerWatts + powerMargin },
    { ...input, powerWatts: Math.max(0, input.powerWatts - powerMargin) },
    { ...input, gradient: input.gradient + MARGIN.gradient },
    { ...input, gradient: input.gradient - MARGIN.gradient },
  ];
  return nudged.every((near) => positionFor(near, averageWatts) === wanted) ? wanted : current;
}

function closestGear(speedMps: number): number {
  let best = 0;
  for (let i = 1; i < GEARS.length; i++) {
    if (Math.abs(cadenceInGear(speedMps, GEARS[i]) - PREFERRED_CADENCE_RPM) < Math.abs(cadenceInGear(speedMps, GEARS[best]) - PREFERRED_CADENCE_RPM)) best = i;
  }
  return best;
}

/**
 * Advances the pose by `dtSec`: settles into a new position once it has held for a moment, shifts
 * gear to keep cadence in a realistic band for that position, and eases cadence toward the gear's.
 * Freewheeling stops the pedals and holds the gear (a derailleur only shifts while pedalling).
 * Mutates and returns `pose`.
 */
export function updateRiderPose(pose: RiderPose, input: PoseInput, dtSec: number): RiderPose {
  const dt = Math.min(1, Math.max(0, Number.isFinite(dtSec) ? dtSec : 0));
  const power = Math.max(0, Number.isFinite(input.powerWatts) ? input.powerWatts : 0);
  const speed = Math.max(0, input.speedMps);

  const wanted = settledPosition(pose.position, { ...input, powerWatts: power, speedMps: speed }, pose.averageWatts);
  if (wanted === pose.position) {
    pose.pending = wanted;
    pose.pendingSec = 0;
  } else {
    pose.pendingSec = wanted === pose.pending ? pose.pendingSec + dt : 0;
    pose.pending = wanted;
    if (pose.pendingSec >= (wanted === 'standing' || wanted === 'sprint' ? STAND_HOLD_SEC : HOLD_SEC)) {
      pose.position = wanted;
      pose.pendingSec = 0;
    }
  }
  pose.averageWatts = pose.averageWatts === null ? power : pose.averageWatts + (power - pose.averageWatts) * Math.min(1, dt / AVERAGE_WINDOW_SEC);

  if (pose.gear < 0) pose.gear = closestGear(speed);
  const pedalling = power >= T.pedallingWatts;
  const [low, high] = pose.position === 'sprint' ? CADENCE_BANDS.sprint : pose.position === 'standing' ? CADENCE_BANDS.standing : CADENCE_BANDS.seated;
  pose.shiftCooldownSec = Math.max(0, pose.shiftCooldownSec - dt);
  if (pedalling && pose.shiftCooldownSec === 0) {
    const cadence = cadenceInGear(speed, GEARS[pose.gear]);
    if (cadence > high && pose.gear < GEARS.length - 1) {
      pose.gear++;
      pose.shiftCooldownSec = SHIFT_SEC;
    } else if (cadence < low && pose.gear > 0) {
      pose.gear--;
      pose.shiftCooldownSec = SHIFT_SEC;
    }
  }
  const target = pedalling ? Math.min(MAX_CADENCE_RPM, Math.max(START_CADENCE_RPM, cadenceInGear(speed, GEARS[pose.gear]))) : 0;
  pose.cadenceRpm += (target - pose.cadenceRpm) * Math.min(1, dt * 6);
  if (pose.cadenceRpm < 1 && target === 0) pose.cadenceRpm = 0;
  return pose;
}
