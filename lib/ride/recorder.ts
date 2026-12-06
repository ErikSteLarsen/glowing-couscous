import {
  ACTIVITY_IMPORT_FINISH_TOLERANCE_SEC,
  MAX_ACTIVITY_IMPORT_DISTANCE_METERS,
  MAX_ACTIVITY_IMPORT_DURATION_SEC,
  MAX_ACTIVITY_IMPORT_POINTS,
  MAX_ACTIVITY_IMPORT_SPAN_SEC,
} from '../activity-import-limits.ts';
import { measuredPowerTss, normalizedPowerFrom } from '../measured-power-load.ts';
import { toDayKey } from '../training-load.ts';
import { riddenStepSchema, type RideExecution, type RiddenBlock, type RiddenStep } from './ride-execution.ts';
import { planSignature, targetWattsAt, type RidePlan } from './ride-plan.ts';
import type { RideDistanceModel } from './distance-model.ts';
import { BIKE_MASS_KG, COURSES, DEFAULT_COURSE_ID, createRiderState, elevationAt, isCourseId, riderPhysics, step as stepRider, type CourseId } from './virtual-course.ts';

/** The latest value each sensor reported; null when absent or stale. */
export type RideReading = {
  powerWatts: number | null;
  heartRateBpm: number | null;
  cadenceRpm: number | null;
  speedMetersPerSecond: number | null;
};

export const emptyReading: RideReading = { powerWatts: null, heartRateBpm: null, cadenceRpm: null, speedMetersPerSecond: null };

/** One recorded timer second. Short keys keep multi-hour checkpoints small. */
export type RideSample = {
  t: number;
  p: number | null;
  hr: number | null;
  cad: number | null;
  spd: number | null;
  /** Cumulative distance in meters at the end of this second. */
  d: number;
  /** ERG target in effect (after bias), or null during free ride. */
  tgt: number | null;
  /** Elevation on the ride's course at the end of this second; absent in rides recorded before courses. */
  e?: number;
};

/**
 * The virtual route every ride is ridden on. Distance, speed and elevation come from the rider's
 * measured power through the bike model on this course, so they agree with each other and with
 * what the course view shows. Absent in checkpoints from before courses, which keep trainer speed.
 */
export type RideCourse = {
  id: CourseId;
  /** Body weight used by the model, kg (the bike is added on top). */
  riderKg: number;
  /** Model speed at the end of the last recorded second. */
  speedMps: number;
  /** Seconds with measured power, so labels say whether power set the distance. */
  powerSec: number;
};

/** Laps follow plan steps; `stepIndex === plan.steps.length` is free riding after the plan. */
export type RideLap = {
  stepIndex: number;
  startSec: number;
  endSec: number | null;
  /** Null for free ride, absent in checkpoints recorded before step snapshots. */
  step?: RiddenStep | null;
};

type Accumulator = { power: [number, number]; hr: [number, number]; cad: [number, number]; spd: [number, number] };

export type RideRecording = {
  version: 1;
  sessionId: number;
  sessionTitle: string;
  planSignature: string;
  status: 'ready' | 'running' | 'paused' | 'finished';
  startedAtMs: number | null;
  finishedAtMs: number | null;
  lastTickAtMs: number | null;
  /** Elapsed and active time have independent phases after a pause. Optional in older v1 checkpoints. */
  elapsedTickAtMs?: number | null;
  activeRemainderMs?: number;
  /** Wall-clock seconds since start, including pauses. */
  elapsedSec: number;
  /** Unpaused seconds; equals the number of samples. */
  timerSec: number;
  /** Unpaused seconds with pedalling, or every unpaused second when no sensor reported. */
  movingSec: number;
  stepIndex: number;
  stepElapsedSec: number;
  biasPct: number;
  ergEnabled: boolean;
  distanceMeters: number;
  course?: RideCourse;
  samples: RideSample[];
  laps: RideLap[];
  pending: Accumulator;
};

const RIDE_CHECKPOINT_VERSION = 1;

function emptyAccumulator(): Accumulator {
  return { power: [0, 0], hr: [0, 0], cad: [0, 0], spd: [0, 0] };
}

export function createRecording(
  sessionId: number,
  sessionTitle: string,
  plan: RidePlan,
  { courseId = DEFAULT_COURSE_ID, riderKg = null }: { courseId?: CourseId; riderKg?: number | null } = {},
): RideRecording {
  return {
    version: 1,
    sessionId,
    sessionTitle,
    planSignature: planSignature(plan),
    status: 'ready',
    startedAtMs: null,
    finishedAtMs: null,
    lastTickAtMs: null,
    elapsedSec: 0,
    timerSec: 0,
    movingSec: 0,
    stepIndex: 0,
    stepElapsedSec: 0,
    biasPct: 0,
    ergEnabled: true,
    distanceMeters: 0,
    course: { id: courseId, riderKg: riderPhysics(riderKg).massKg - BIKE_MASS_KG, speedMps: 0, powerSec: 0 },
    samples: [],
    laps: [],
    pending: emptyAccumulator(),
  };
}

/** Chooses the route before the ride starts. */
export function setCourse(recording: RideRecording, courseId: CourseId): RideRecording {
  if (recording.status !== 'ready' || !recording.course) return recording;
  return { ...recording, course: { ...recording.course, id: courseId } };
}

/** Adds an instantaneous reading to the current second's average. */
export function addReading(recording: RideRecording, reading: RideReading): RideRecording {
  if (recording.status !== 'running') return recording;
  const add = ([sum, count]: [number, number], value: number | null): [number, number] => value === null || !Number.isFinite(value) ? [sum, count] : [sum + value, count + 1];
  return {
    ...recording,
    pending: {
      power: add(recording.pending.power, reading.powerWatts),
      hr: add(recording.pending.hr, reading.heartRateBpm),
      cad: add(recording.pending.cad, reading.cadenceRpm),
      spd: add(recording.pending.spd, reading.speedMetersPerSecond),
    },
  };
}

/** Closes earlier sample windows before adding a newly arrived sensor reading. */
export function recordReading(recording: RideRecording, plan: RidePlan, nowMs: number, reading: RideReading): RideRecording {
  return addReading(tick(recording, plan, nowMs), reading);
}

function average([sum, count]: [number, number], fallback: number | null): number | null {
  return count > 0 ? sum / count : fallback;
}

function round(value: number | null, digits = 0): number | null {
  if (value === null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function skipZeroLengthSteps(recording: RideRecording, plan: RidePlan): RideRecording {
  let next = recording;
  while (next.stepIndex < plan.steps.length && plan.steps[next.stepIndex].durationSec <= 0) {
    next = { ...next, stepIndex: next.stepIndex + 1 };
  }
  return next;
}

function openLap(recording: RideRecording, plan: RidePlan): RideRecording {
  const { stepIndex, timerSec, laps } = recording;
  const current = plan.steps[stepIndex];
  const step = current ? {
    id: current.id,
    kind: current.kind,
    zone: current.zone,
    plannedDurationSec: current.durationSec,
    startWatts: current.startWatts,
    endWatts: current.endWatts,
  } : null;
  return { ...recording, laps: [...laps, { stepIndex, startSec: timerSec, endSec: null, step }] };
}

function closeLap(recording: RideRecording): RideRecording {
  const laps = recording.laps.map((lap, index) => index === recording.laps.length - 1 && lap.endSec === null ? { ...lap, endSec: recording.timerSec } : lap);
  return { ...recording, laps };
}

/** Ends the current step (or lap) and moves to the next plan step. */
export function advanceStep(recording: RideRecording, plan: RidePlan, nowMs?: number, latest?: RideReading): RideRecording {
  if (nowMs !== undefined) {
    const caughtUp = tick(recording, plan, nowMs, latest);
    return caughtUp.stepIndex === recording.stepIndex ? advanceStep(caughtUp, plan) : caughtUp;
  }
  if (recording.stepIndex >= plan.steps.length || recording.status === 'finished') return recording;
  let next = closeLap(recording);
  next = skipZeroLengthSteps({ ...next, stepIndex: next.stepIndex + 1, stepElapsedSec: 0 }, plan);
  return recording.status === 'ready' ? next : openLap(next, plan);
}

/** Ends the current lap and restarts the previous plan step from its beginning. From free ride it returns to the last step. */
export function previousStep(recording: RideRecording, plan: RidePlan, nowMs?: number, latest?: RideReading): RideRecording {
  const current = nowMs === undefined ? recording : tick(recording, plan, nowMs, latest);
  if (current.status !== 'running' && current.status !== 'paused') return current;
  let index = Math.min(current.stepIndex, plan.steps.length) - 1;
  while (index >= 0 && plan.steps[index].durationSec <= 0) index -= 1;
  if (index < 0) return current;
  return openLap({ ...closeLap(current), stepIndex: index, stepElapsedSec: 0 }, plan);
}

export function startRecording(recording: RideRecording, plan: RidePlan, nowMs: number): RideRecording {
  if (recording.status !== 'ready') return recording;
  const started = skipZeroLengthSteps({ ...recording, status: 'running', startedAtMs: nowMs, lastTickAtMs: nowMs, elapsedTickAtMs: nowMs }, plan);
  return openLap(started, plan);
}

/** Advances the recording to `nowMs`, writing one sample per whole elapsed second. */
export function tick(recording: RideRecording, plan: RidePlan, nowMs: number, latest: RideReading = emptyReading): RideRecording {
  if (recording.status === 'ready' || recording.status === 'finished') return recording;
  const remaining = MAX_ACTIVITY_IMPORT_DURATION_SEC - recording.timerSec;
  const runningSince = recording.status === 'running' ? recording.lastTickAtMs : null;
  if (runningSince !== null && remaining <= 0) return { ...closeLap(recording), status: 'finished', finishedAtMs: nowMs };
  const activeLimit = runningSince === null ? Infinity : runningSince + remaining * 1000;
  const clockNow = Math.min(nowMs, activeLimit);
  const elapsedAnchor = recording.elapsedTickAtMs ?? recording.lastTickAtMs ?? nowMs;
  const elapsed = Math.max(0, Math.floor((clockNow - elapsedAnchor) / 1000));
  const elapsedUpdate = elapsed > 0 || recording.elapsedTickAtMs === null ? {
    elapsedSec: recording.elapsedSec + elapsed,
    elapsedTickAtMs: elapsedAnchor + elapsed * 1000,
  } : null;
  if (recording.status === 'paused' || recording.lastTickAtMs === null) {
    return elapsedUpdate ? { ...recording, ...elapsedUpdate } : recording;
  }

  const whole = Math.floor((clockNow - recording.lastTickAtMs) / 1000);
  if (whole <= 0) return elapsedUpdate ? { ...recording, ...elapsedUpdate } : recording;
  const lastReading = clockNow === nowMs ? latest : emptyReading;
  const fallback = whole === 1 ? lastReading : emptyReading;
  const first: RideReading = {
    powerWatts: average(recording.pending.power, fallback.powerWatts),
    heartRateBpm: average(recording.pending.hr, fallback.heartRateBpm),
    cadenceRpm: average(recording.pending.cad, fallback.cadenceRpm),
    speedMetersPerSecond: average(recording.pending.spd, fallback.speedMetersPerSecond),
  };
  let next: RideRecording = {
    ...recording,
    ...elapsedUpdate,
    lastTickAtMs: recording.lastTickAtMs + whole * 1000,
    pending: emptyAccumulator(),
  };
  const samples = [...recording.samples];
  for (let second = 0; second < whole; second += 1) {
    const reading = second === 0 ? first : second === whole - 1 ? lastReading : emptyReading;
    const step = plan.steps[next.stepIndex];
    const target = next.ergEnabled ? targetWattsAt(step, next.stepElapsedSec, next.biasPct) : null;
    const trainerSpeed = reading.speedMetersPerSecond;
    const anySensor = reading.powerWatts !== null || reading.cadenceRpm !== null || trainerSpeed !== null;
    const moving = !anySensor || (reading.powerWatts ?? 0) > 0 || (reading.cadenceRpm ?? 0) > 0 || (trainerSpeed ?? 0) > 0.3;
    const moved = next.course ? rideCourseSecond(next.course, next.distanceMeters, reading) : null;
    // Capped at the importer's limit, so the saved total, every point and the TCX keep the same distance.
    const distanceMeters = Math.min(MAX_ACTIVITY_IMPORT_DISTANCE_METERS, moved ? moved.distanceMeters : next.distanceMeters + (trainerSpeed ?? 0));
    samples.push({
      t: next.timerSec,
      p: round(reading.powerWatts),
      hr: round(reading.heartRateBpm),
      cad: round(reading.cadenceRpm),
      spd: round(moved ? moved.course.speedMps : trainerSpeed, 2),
      d: Math.round(distanceMeters * 10) / 10,
      tgt: target,
      ...(moved ? { e: Math.round(moved.elevationM * 10) / 10 } : {}),
    });
    next = {
      ...next,
      timerSec: next.timerSec + 1,
      movingSec: next.movingSec + (moving ? 1 : 0),
      stepElapsedSec: next.stepElapsedSec + 1,
      distanceMeters,
      ...(moved ? { course: moved.course } : {}),
    };
    if (step && next.stepElapsedSec >= step.durationSec) next = advanceStep(next, plan);
  }
  next = { ...next, samples };
  return next.timerSec === MAX_ACTIVITY_IMPORT_DURATION_SEC
    ? { ...closeLap(next), status: 'finished', finishedAtMs: next.lastTickAtMs }
    : next;
}

/**
 * One second on the course. Measured power drives the bike model; without power the trainer's
 * speed moves the rider instead; with neither the rider coasts to a stop.
 */
function rideCourseSecond(course: RideCourse, distanceMeters: number, reading: RideReading) {
  const route = COURSES[course.id];
  let speedMps: number;
  let nextDistance: number;
  if (reading.powerWatts === null && reading.speedMetersPerSecond !== null) {
    speedMps = Math.max(0, reading.speedMetersPerSecond);
    nextDistance = distanceMeters + speedMps;
  } else {
    const state = stepRider(createRiderState(distanceMeters, course.speedMps), reading.powerWatts ?? 0, 1, route, riderPhysics(course.riderKg));
    speedMps = state.speedMps;
    nextDistance = state.distanceM;
  }
  const elevationM = elevationAt(nextDistance, route);
  return {
    distanceMeters: nextDistance,
    elevationM,
    course: {
      ...course,
      speedMps,
      powerSec: course.powerSec + (reading.powerWatts !== null ? 1 : 0),
    },
  };
}

export function pauseRecording(recording: RideRecording, plan: RidePlan, nowMs: number, latest?: RideReading): RideRecording {
  if (recording.status !== 'running') return recording;
  const ticked = tick(recording, plan, nowMs, latest);
  if (ticked.status === 'finished') return ticked;
  return {
    ...ticked,
    status: 'paused',
    activeRemainderMs: Math.max(0, nowMs - (ticked.lastTickAtMs ?? nowMs)) % 1000,
  };
}

export function resumeRecording(recording: RideRecording, plan: RidePlan, nowMs: number): RideRecording {
  if (recording.status !== 'paused') return recording;
  const ticked = tick(recording, plan, nowMs);
  return {
    ...ticked,
    status: 'running',
    lastTickAtMs: nowMs - (recording.activeRemainderMs ?? 0),
    elapsedTickAtMs: ticked.elapsedTickAtMs ?? ticked.lastTickAtMs ?? nowMs,
  };
}

export function finishRecording(recording: RideRecording, plan: RidePlan, nowMs: number, latest?: RideReading): RideRecording {
  if (recording.status === 'finished' || recording.status === 'ready') return recording;
  const ticked = tick(recording, plan, nowMs, latest);
  return ticked.status === 'finished' ? ticked : { ...closeLap(ticked), status: 'finished', finishedAtMs: nowMs };
}

export function setBias(recording: RideRecording, biasPct: number): RideRecording {
  return { ...recording, biasPct: Math.min(50, Math.max(-50, Math.round(biasPct))) };
}

export function setErg(recording: RideRecording, ergEnabled: boolean): RideRecording {
  return { ...recording, ergEnabled };
}

/** A recording restored after a crash or reload resumes paused, without counting the gap. */
export function restoreRecording(recording: RideRecording): RideRecording {
  if (recording.status === 'ready' || recording.status === 'finished') return recording;
  return { ...recording, status: 'paused', lastTickAtMs: null, elapsedTickAtMs: null, activeRemainderMs: 0, pending: emptyAccumulator() };
}

export type RideSummary = {
  timerSec: number;
  elapsedSec: number;
  movingSec: number;
  distanceMeters: number;
  /** Climbing on the ride's course; null for rides recorded before courses. */
  elevationGainMeters: number | null;
  distanceModel: RideDistanceModel | null;
  averagePowerWatts: number | null;
  normalizedPowerWatts: number | null;
  maxPowerWatts: number | null;
  averageHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  averageCadenceRpm: number | null;
  workKj: number | null;
  intensityFactor: number | null;
  tss: number | null;
};

function measure(
  samples: RideSample[],
  field: 'p' | 'hr' | 'cad' | 'tgt',
  start = 0,
  end = samples.length,
) {
  let sum = 0;
  let count = 0;
  let max: number | null = null;
  for (let index = start; index < end; index += 1) {
    const value = samples[index][field];
    if (value === null || ((field === 'hr' || field === 'cad') && value <= 0)) continue;
    sum += value;
    count += 1;
    max = max === null ? value : Math.max(max, value);
  }
  return { sum, count, max, average: count > 0 ? sum / count : null };
}

export type { RideDistanceModel };

function distanceModelFor(recording: Pick<RideRecording, 'course' | 'timerSec'>): RideDistanceModel | null {
  const { course } = recording;
  if (!course || recording.timerSec === 0) return null;
  const source = course.powerSec > 0 ? 'power' : 'trainer';
  return { source, courseId: course.id, riderKg: course.riderKg };
}

export function summarizeRecording(recording: RideRecording, ftpWatts: number | null): RideSummary {
  const { samples } = recording;
  const power = measure(samples, 'p');
  const heartRate = measure(samples, 'hr');
  const cadence = measure(samples, 'cad');
  const np = normalizedPowerFrom(samples.length, (index) => samples[index].p);
  const load = measuredPowerTss(recording.timerSec, np, ftpWatts);
  const intensityFactor = load?.intensityFactor ?? null;
  const tss = load?.tss ?? null;
  return {
    timerSec: recording.timerSec,
    elapsedSec: recording.elapsedSec,
    movingSec: recording.movingSec,
    distanceMeters: Math.round(recording.distanceMeters),
    elevationGainMeters: recording.course ? elevationGain(recording.samples) : null,
    distanceModel: distanceModelFor(recording),
    averagePowerWatts: round(power.average),
    normalizedPowerWatts: round(np),
    maxPowerWatts: power.max,
    averageHeartRateBpm: round(heartRate.average),
    maxHeartRateBpm: heartRate.max,
    averageCadenceRpm: round(cadence.average),
    workKj: power.count > 0 ? round(power.sum / 1000, 1) : null,
    intensityFactor: round(intensityFactor, 2),
    tss: round(tss),
  };
}

export type RideImportPoint = {
  elapsedSec: number;
  heartRateBpm?: number;
  powerWatts?: number;
  cadenceRpm?: number;
  speedMetersPerSecond?: number;
  distanceMeters?: number;
  elevationMeters?: number;
};

export type RideImportPayload = {
  title: string;
  sport: 'BIKING';
  startedAt: string;
  finishedAt?: string;
  durationSec: number;
  distanceMeters: number | null;
  elevationGainMeters: number | null;
  /** Present for rides on a course: how distance and elevation were worked out. */
  distanceModel?: RideDistanceModel;
  plannedSessionId?: number;
  localDay: string;
  points: RideImportPoint[];
  laps: Array<{ startSec: number; endSec: number; timerSec: number; origin: 'device' }>;
  rideExecution?: RideExecution;
  /** Marks the activity as recorded in TempoBuilder, not imported. */
  recorder: 'ride';
};

function inRange(value: number | null | undefined, min: number, max: number): number | undefined {
  return value === null || value === undefined || !Number.isFinite(value) || value < min || value > max ? undefined : value;
}

function toPoint(samples: RideSample[]): RideImportPoint {
  const avg = (pick: (sample: RideSample) => number | null) => {
    const values = samples.map(pick).filter((value): value is number => value !== null);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  };
  const last = samples[samples.length - 1];
  const point: RideImportPoint = { elapsedSec: samples[0].t };
  const power = inRange(round(avg((sample) => sample.p)), 0, 5000);
  const heartRate = inRange(round(avg((sample) => sample.hr)), 20, 260);
  const cadence = inRange(round(avg((sample) => sample.cad)), 0, 300);
  const speed = inRange(round(avg((sample) => sample.spd), 2), 0, 50);
  const distance = inRange(last.d, 0, MAX_ACTIVITY_IMPORT_DISTANCE_METERS);
  if (power !== undefined) point.powerWatts = power;
  if (heartRate !== undefined) point.heartRateBpm = heartRate;
  if (cadence !== undefined) point.cadenceRpm = cadence;
  if (speed !== undefined) point.speedMetersPerSecond = speed;
  if (distance !== undefined && distance > 0) point.distanceMeters = distance;
  const elevation = inRange(last.e, -1000, 10000);
  if (elevation !== undefined) point.elevationMeters = elevation;
  return point;
}

/**
 * Climbing in metres, summed over exactly the elevations the saved activity and its TCX carry
 * (the last sample of each downsampling bucket), so TempoBuilder and Strava's file agree.
 */
function elevationGain(samples: RideSample[], maxPoints = MAX_ACTIVITY_IMPORT_POINTS): number {
  const bucket = Math.max(1, Math.ceil(samples.length / maxPoints));
  let gain = 0;
  let previous: number | null = null;
  for (let start = 0; start < samples.length; start += bucket) {
    const elevation = samples[Math.min(start + bucket, samples.length) - 1].e;
    if (elevation === undefined || !Number.isFinite(elevation)) continue;
    if (previous !== null && elevation > previous) gain += elevation - previous;
    previous = elevation;
  }
  return Math.round(gain);
}

/** Averages consecutive samples into buckets so the import stays within the point limit. */
export function downsampleSamples(samples: RideSample[], maxPoints = MAX_ACTIVITY_IMPORT_POINTS): RideImportPoint[] {
  const bucket = Math.max(1, Math.ceil(samples.length / maxPoints));
  const points: RideImportPoint[] = [];
  for (let index = 0; index < samples.length; index += bucket) points.push(toPoint(samples.slice(index, index + bucket)));
  return points;
}

export function recordedRideExecution(recording: RideRecording): RideExecution | null {
  const blocks: RiddenBlock[] = [];
  for (const { startSec, endSec, step } of recording.laps) {
    const end = endSec ?? recording.timerSec;
    if (end <= startSec) continue;
    if (step === undefined) return null;
    blocks.push({ startSec, endSec: end, step });
  }
  return blocks.length ? { planSignature: recording.planSignature, blocks } : null;
}

/** The `/api/activity-imports` body for a finished ride attached to its planned session. */
/** `standalone` drops the planned session so the importer files the ride as its own completed activity. */
export function toImportPayload(recording: RideRecording, { standalone = false }: { standalone?: boolean } = {}): RideImportPayload {
  const durationSec = Math.max(1, recording.timerSec);
  const points = recording.samples.length ? downsampleSamples(recording.samples) : [{ elapsedSec: 0 }];
  const laps = recording.laps
    .map((lap) => ({ startSec: lap.startSec, endSec: Math.min(durationSec, lap.endSec ?? recording.timerSec) }))
    .filter((lap) => lap.endSec > lap.startSec)
    .slice(0, 500)
    .map((lap) => ({ ...lap, timerSec: lap.endSec - lap.startSec, origin: 'device' as const }));
  const startedAtMs = recording.startedAtMs ?? recording.finishedAtMs ?? 0;
  const distanceModel = distanceModelFor(recording);
  const rideExecution = recordedRideExecution(recording);
  const spanSec = recording.finishedAtMs === null ? null : (recording.finishedAtMs - startedAtMs) / 1000;
  // A finish outside the importer's bounds (e.g. a checkpoint recovered days later) falls back to start + duration.
  const finishedAt = spanSec !== null && spanSec >= durationSec - ACTIVITY_IMPORT_FINISH_TOLERANCE_SEC && spanSec <= MAX_ACTIVITY_IMPORT_SPAN_SEC
    ? new Date(recording.finishedAtMs!).toISOString()
    : undefined;
  return {
    title: recording.sessionTitle.trim().slice(0, 140) || 'Indoor ride',
    sport: 'BIKING',
    startedAt: new Date(startedAtMs).toISOString(),
    localDay: toDayKey(new Date(startedAtMs)),
    ...(finishedAt ? { finishedAt } : {}),
    durationSec,
    distanceMeters: inRange(Math.round(recording.distanceMeters), 1, MAX_ACTIVITY_IMPORT_DISTANCE_METERS) ?? null,
    elevationGainMeters: recording.course ? elevationGain(recording.samples) : null,
    ...(distanceModel ? { distanceModel } : {}),
    ...(standalone ? {} : { plannedSessionId: recording.sessionId }),
    points,
    laps,
    ...(rideExecution ? { rideExecution } : {}),
    recorder: 'ride',
  };
}

type RideCheckpoint = { kind: 'tempo-ride'; version: number; savedAtMs: number; recording: RideRecording };

export function serializeCheckpoint(recording: RideRecording, savedAtMs: number): string {
  const checkpoint: RideCheckpoint = { kind: 'tempo-ride', version: RIDE_CHECKPOINT_VERSION, savedAtMs, recording };
  return JSON.stringify(checkpoint);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const nonNegativeInt = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const distance = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const timestamp = (value: unknown): value is number => nonNegativeInt(value) && value <= 8.64e15;
const nullableTimestamp = (value: unknown) => value === null || timestamp(value);
const nullableNumber = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value));

function validCourse(value: unknown): boolean {
  return isRecord(value) && isCourseId(value.id) && typeof value.riderKg === 'number' && value.riderKg >= 30 && value.riderKg <= 250 &&
    distance(value.speedMps) && value.speedMps <= 50 && nonNegativeInt(value.powerSec);
}

/** Returns the checkpoint when it is a structurally valid version-1 ride; otherwise null. */
export function parseCheckpoint(serialized: string | null): { savedAtMs: number; recording: RideRecording } | null {
  if (!serialized) return null;
  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.kind !== 'tempo-ride' || value.version !== RIDE_CHECKPOINT_VERSION || !timestamp(value.savedAtMs) || !isRecord(value.recording)) return null;
  const r = value.recording;
  if (
    r.version !== 1 || !nonNegativeInt(r.sessionId) || r.sessionId === 0 || typeof r.sessionTitle !== 'string' || typeof r.planSignature !== 'string' ||
    (r.status !== 'ready' && r.status !== 'running' && r.status !== 'paused' && r.status !== 'finished') ||
    !(r.status === 'ready' ? r.startedAtMs === null : timestamp(r.startedAtMs)) ||
    !(r.status === 'finished' ? timestamp(r.finishedAtMs) : r.finishedAtMs === null) ||
    !nullableTimestamp(r.lastTickAtMs) || (r.elapsedTickAtMs !== undefined && !nullableTimestamp(r.elapsedTickAtMs)) ||
    (r.activeRemainderMs !== undefined && (!nonNegativeInt(r.activeRemainderMs) || r.activeRemainderMs >= 1000)) ||
    !nonNegativeInt(r.elapsedSec) || !nonNegativeInt(r.timerSec) || !nonNegativeInt(r.movingSec) || r.movingSec > r.timerSec || r.timerSec > r.elapsedSec ||
    !nonNegativeInt(r.stepIndex) || !nonNegativeInt(r.stepElapsedSec) ||
    typeof r.biasPct !== 'number' || !Number.isInteger(r.biasPct) || r.biasPct < -50 || r.biasPct > 50 ||
    typeof r.ergEnabled !== 'boolean' || !distance(r.distanceMeters) || !Array.isArray(r.samples) || !Array.isArray(r.laps) ||
    r.samples.length !== r.timerSec || !isRecord(r.pending) || (r.course !== undefined && (!validCourse(r.course) || (r.distanceMeters as number) > MAX_ACTIVITY_IMPORT_DISTANCE_METERS))
  ) return null;
  if (!r.samples.every((sample: unknown, index) => isRecord(sample) && sample.t === index && nullableNumber(sample.p) &&
    nullableNumber(sample.hr) && nullableNumber(sample.cad) && nullableNumber(sample.spd) && distance(sample.d) && nullableNumber(sample.tgt) &&
    (sample.e === undefined || (typeof sample.e === 'number' && Number.isFinite(sample.e))))) return null;

  let lapEnd = 0;
  for (const [index, lap] of r.laps.entries()) {
    if (!isRecord(lap) || !nonNegativeInt(lap.stepIndex) || lap.startSec !== lapEnd) return null;
    if (lap.step !== undefined && lap.step !== null && !riddenStepSchema.safeParse(lap.step).success) return null;
    if (lap.endSec === null) {
      if (index !== r.laps.length - 1 || r.status === 'ready' || r.status === 'finished') return null;
      lapEnd = r.timerSec;
    } else {
      if (!nonNegativeInt(lap.endSec) || lap.endSec < lapEnd || lap.endSec > r.timerSec) return null;
      lapEnd = lap.endSec;
    }
  }
  if (lapEnd !== r.timerSec) return null;
  return { savedAtMs: value.savedAtMs, recording: { ...(r as unknown as RideRecording), pending: emptyAccumulator() } };
}

/** Whether a recording holds anything worth recovering. */
export function hasRecordedData(recording: RideRecording): boolean {
  return recording.timerSec > 0;
}

export type RideLapStats = {
  stepIndex: number;
  startSec: number;
  durationSec: number;
  averagePowerWatts: number | null;
  maxPowerWatts: number | null;
  averageTargetWatts: number | null;
  averageHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  averageCadenceRpm: number | null;
};

function lapStatsFor(lap: RideLap, samples: RideSample[]): RideLapStats {
  const start = Math.min(lap.startSec, samples.length);
  const end = Math.min(lap.endSec ?? samples.length, samples.length);
  const power = measure(samples, 'p', start, end);
  const heartRate = measure(samples, 'hr', start, end);
  return {
    stepIndex: lap.stepIndex,
    startSec: lap.startSec,
    durationSec: end - start,
    averagePowerWatts: round(power.average),
    maxPowerWatts: power.max,
    averageTargetWatts: round(measure(samples, 'tgt', start, end).average),
    averageHeartRateBpm: round(heartRate.average),
    maxHeartRateBpm: heartRate.max,
    averageCadenceRpm: round(measure(samples, 'cad', start, end).average),
  };
}

/** Per-lap (per plan step) averages and maxima, including the open lap. */
export function summarizeLaps(recording: Pick<RideRecording, 'laps' | 'samples'>): RideLapStats[] {
  return recording.laps.map((lap) => lapStatsFor(lap, recording.samples));
}

/** Stats for the lap in progress, or null before the ride starts. */
export function currentLapStats(recording: Pick<RideRecording, 'laps' | 'samples'>): RideLapStats | null {
  const lap = recording.laps.at(-1);
  return lap ? lapStatsFor(lap, recording.samples) : null;
}
