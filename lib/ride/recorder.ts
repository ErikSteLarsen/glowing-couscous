import {
  ACTIVITY_IMPORT_FINISH_TOLERANCE_SEC,
  MAX_ACTIVITY_IMPORT_DISTANCE_METERS,
  MAX_ACTIVITY_IMPORT_DURATION_SEC,
  MAX_ACTIVITY_IMPORT_POINTS,
  MAX_ACTIVITY_IMPORT_SPAN_SEC,
} from '../activity-import-limits.ts';
import { measuredPowerTss, normalizedPowerFrom } from '../measured-power-load.ts';
import { toDayKey } from '../training-load.ts';
import { longestRiddenWorkout, prescribedRideSteps, prescribedStepsSchema, riddenStepSchema, type RideExecution, type RiddenBlock, type RiddenSegment, type RiddenStep } from './ride-execution.ts';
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

/**
 * Laps follow plan steps inside a workout segment. A segment change always closes the lap, so a lap belongs to the
 * segment that contains its `startSec`. Free-ride laps carry `stepIndex` 0 and no step. In recordings from before
 * segments, `stepIndex === plan.steps.length` is free riding after the plan.
 */
export type RideLap = {
  stepIndex: number;
  startSec: number;
  endSec: number | null;
  /** Null for free ride, absent in checkpoints recorded before step snapshots. */
  step?: RiddenStep | null;
};

/**
 * One stretch of the ride: a workout followed block by block, or free riding. Segments are contiguous on the timer
 * (each starts where the previous ended); only the last one is open. ERG on or off is not a segment: every sample
 * carries the target that was in effect (`tgt`).
 */
export type RideSegment =
  | (Omit<Extract<RiddenSegment, { kind: 'workout' }>, 'endSec' | 'blocks'> & { endSec: number | null })
  | { kind: 'free'; startSec: number; endSec: number | null };

/** A workout the rider can start, or is riding, inside a ride. */
export type RideWorkoutRef = { sessionId: number; title: string; plan: RidePlan };

type Accumulator = { power: [number, number]; hr: [number, number]; cad: [number, number]; spd: [number, number] };

export type RideRecording = {
  version: 2;
  /** The workout the ride was opened for; null for a ride started as a free ride. Names the checkpoint, nothing else. */
  sessionId: number | null;
  /** The ride's name when it was opened: the workout's title, or "Free ride". */
  sessionTitle: string;
  /** Signature of the plan in the open workout segment; empty during free ride. */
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
  /** ERG target during free ride, before any bias. */
  freeWatts: number;
  distanceMeters: number;
  course?: RideCourse;
  samples: RideSample[];
  laps: RideLap[];
  segments: RideSegment[];
  pending: Accumulator;
};

const RIDE_CHECKPOINT_VERSION = 1;

export const FREE_RIDE_TITLE = 'Free ride';
export const MIN_FREE_WATTS = 50;
export const MAX_FREE_WATTS = 1000;
export const FREE_WATTS_STEP = 5;

/** A plan with no steps: the recorder treats every second as free riding. */
export function freeRidePlan(ftpWatts: number | null): RidePlan {
  return { steps: [], totalSec: 0, ftpWatts };
}

export function clampFreeWatts(watts: number): number {
  if (!Number.isFinite(watts)) return MIN_FREE_WATTS;
  return Math.min(MAX_FREE_WATTS, Math.max(MIN_FREE_WATTS, Math.round(watts)));
}

/** A steady endurance effort: 60% of FTP, rounded to 5 W, or 150 W without FTP. */
export function defaultFreeWatts(ftpWatts: number | null): number {
  return ftpWatts && ftpWatts > 0 ? clampFreeWatts(Math.round((ftpWatts * 0.6) / FREE_WATTS_STEP) * FREE_WATTS_STEP) : 150;
}

function emptyAccumulator(): Accumulator {
  return { power: [0, 0], hr: [0, 0], cad: [0, 0], spd: [0, 0] };
}

type RecordingOptions = { courseId?: CourseId; riderKg?: number | null; freeWatts?: number; ergEnabled?: boolean };

function workoutSegment({ sessionId, title, plan }: RideWorkoutRef, startSec: number): Extract<RideSegment, { kind: 'workout' }> {
  return { kind: 'workout', sessionId, title, planSignature: planSignature(plan), prescribed: prescribedRideSteps(plan), startSec, endSec: null };
}

/** A ride opened for a workout: it starts in that workout and can carry on in free ride or another workout. */
export function createRecording(sessionId: number, sessionTitle: string, plan: RidePlan, options: RecordingOptions = {}): RideRecording {
  const first = workoutSegment({ sessionId, title: sessionTitle, plan }, 0);
  return blankRecording(sessionId, sessionTitle, first.planSignature, first, plan.ftpWatts, options);
}

/** A ride opened without a workout. `ergEnabled` holds `freeWatts`; off leaves the trainer on its flat-road feel. */
export function createFreeRideRecording(ftpWatts: number | null, options: RecordingOptions = {}): RideRecording {
  return blankRecording(null, FREE_RIDE_TITLE, '', { kind: 'free', startSec: 0, endSec: null }, ftpWatts, { ergEnabled: false, ...options });
}

function blankRecording(
  sessionId: number | null,
  sessionTitle: string,
  signature: string,
  first: RideSegment,
  ftpWatts: number | null,
  { courseId = DEFAULT_COURSE_ID, riderKg = null, freeWatts, ergEnabled = true }: RecordingOptions,
): RideRecording {
  return {
    version: 2,
    sessionId,
    sessionTitle,
    planSignature: signature,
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
    ergEnabled,
    freeWatts: clampFreeWatts(freeWatts ?? defaultFreeWatts(ftpWatts)),
    distanceMeters: 0,
    course: { id: courseId, riderKg: riderPhysics(riderKg).massKg - BIKE_MASS_KG, speedMps: 0, powerSec: 0 },
    samples: [],
    laps: [],
    segments: [first],
    pending: emptyAccumulator(),
  };
}

/** The open (last) segment. */
export function currentSegment(recording: Pick<RideRecording, 'segments'>): RideSegment {
  return recording.segments[recording.segments.length - 1];
}

export function isFreeRiding(recording: Pick<RideRecording, 'segments'>): boolean {
  return currentSegment(recording).kind === 'free';
}

/** Closes the open segment at the current second; a segment that recorded nothing is dropped. */
function closeSegment(recording: RideRecording): RideRecording {
  const open = currentSegment(recording);
  const earlier = recording.segments.slice(0, -1);
  if (open.endSec !== null) return recording;
  const segments = open.startSec >= recording.timerSec ? earlier : [...earlier, { ...open, endSec: recording.timerSec }];
  return { ...recording, segments };
}

/** Drops a zero-length lap at the current second so a segment switch does not leave empty laps behind. */
function dropEmptyOpenLap(recording: RideRecording): RideRecording {
  const lap = recording.laps.at(-1);
  return lap && lap.endSec === null && lap.startSec >= recording.timerSec ? { ...recording, laps: recording.laps.slice(0, -1) } : recording;
}

/** Ends whatever is open and continues in free ride from this second. */
function beginFreeRide(recording: RideRecording, ergEnabled: boolean): RideRecording {
  const closed = closeSegment(closeLap(dropEmptyOpenLap(recording)));
  const next: RideRecording = {
    ...closed,
    segments: [...closed.segments, { kind: 'free', startSec: closed.timerSec, endSec: null }],
    planSignature: '',
    stepIndex: 0,
    stepElapsedSec: 0,
    ergEnabled,
  };
  return closed.status === 'ready' ? next : openLap(next);
}

function beginWorkout(recording: RideRecording, workout: RideWorkoutRef): RideRecording {
  const closed = closeSegment(closeLap(dropEmptyOpenLap(recording)));
  const segment = workoutSegment(workout, closed.timerSec);
  const next = skipZeroLengthSteps({
    ...closed,
    segments: [...closed.segments, segment],
    planSignature: segment.planSignature,
    stepIndex: 0,
    stepElapsedSec: 0,
    // A workout starts with its own targets: ERG on, as written.
    ergEnabled: true,
    biasPct: 0,
  }, workout.plan);
  return closed.status === 'ready' ? next : openLap(next, workout.plan);
}

/**
 * Starts `workout` from its first block at this second, ending the free ride or workout in progress. The recording
 * keeps every sample; only the plan it follows changes. Pass the plan that was being followed as `plan`.
 */
export function startWorkoutSegment(recording: RideRecording, plan: RidePlan, workout: RideWorkoutRef, nowMs: number, latest?: RideReading): RideRecording {
  const current = tick(recording, plan, nowMs, latest);
  if (current.status !== 'running' && current.status !== 'paused') return current;
  return beginWorkout(current, workout);
}

/** Leaves the workout in progress and keeps riding free, with ERG released. */
export function endWorkoutSegment(recording: RideRecording, plan: RidePlan, nowMs: number, latest?: RideReading): RideRecording {
  const current = tick(recording, plan, nowMs, latest);
  if ((current.status !== 'running' && current.status !== 'paused') || isFreeRiding(current)) return current;
  return beginFreeRide(current, false);
}

/** The free-ride ERG target, clamped to a range a trainer can hold. */
export function setFreeWatts(recording: RideRecording, watts: number): RideRecording {
  return { ...recording, freeWatts: clampFreeWatts(watts) };
}

export type RideSegmentSummary = RideSegment & { durationSec: number };

/** Every segment with its length so far. */
export function summarizeSegments(recording: Pick<RideRecording, 'segments' | 'timerSec'>): RideSegmentSummary[] {
  return recording.segments.map((segment) => ({ ...segment, durationSec: (segment.endSec ?? recording.timerSec) - segment.startSec }));
}

/**
 * The workout the saved activity counts as: the workout ridden longest (the first on a tie), or null when the ride
 * was all free riding. Saving marks only that workout done.
 */
export function rideSaveTarget(recording: Pick<RideRecording, 'segments' | 'timerSec'>): { sessionId: number; title: string } | null {
  return longestRiddenWorkout(summarizeSegments(recording));
}

/** The segment a lap belongs to. */
export function segmentOfLap(recording: Pick<RideRecording, 'segments'>, lap: Pick<RideLap, 'startSec'>): RideSegment | undefined {
  for (let index = recording.segments.length - 1; index >= 0; index -= 1) {
    if (recording.segments[index].startSec <= lap.startSec) return recording.segments[index];
  }
  return recording.segments[0];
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
  if (isFreeRiding(next)) return next;
  while (next.stepIndex < plan.steps.length && plan.steps[next.stepIndex].durationSec <= 0) {
    next = { ...next, stepIndex: next.stepIndex + 1 };
  }
  return next;
}

function openLap(recording: RideRecording, plan?: RidePlan): RideRecording {
  const { stepIndex, timerSec, laps } = recording;
  const current = isFreeRiding(recording) ? undefined : plan?.steps[stepIndex];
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

/**
 * Ends the current step (or lap) and moves to the next plan step. After the last step the workout segment ends and
 * the ride carries on in free ride with ERG released. Does nothing during free ride.
 */
export function advanceStep(recording: RideRecording, plan: RidePlan, nowMs?: number, latest?: RideReading): RideRecording {
  if (nowMs !== undefined) {
    const caughtUp = tick(recording, plan, nowMs, latest);
    const moved = caughtUp.stepIndex !== recording.stepIndex || caughtUp.segments.length !== recording.segments.length;
    return moved ? caughtUp : advanceStep(caughtUp, plan);
  }
  if (isFreeRiding(recording) || recording.stepIndex >= plan.steps.length || recording.status === 'finished') return recording;
  const following = skipZeroLengthSteps({ ...recording, stepIndex: recording.stepIndex + 1, stepElapsedSec: 0 }, plan);
  // Past the last step: free ride drops the lap if it is still empty, so a quick skip leaves no zero-length lap.
  if (following.stepIndex >= plan.steps.length) return beginFreeRide(following, false);
  const next = { ...closeLap(recording), stepIndex: following.stepIndex, stepElapsedSec: 0 };
  return recording.status === 'ready' ? next : openLap(next, plan);
}

/**
 * Ends the current lap and restarts the previous plan step from its beginning. In the free ride straight after a
 * workout that `plan` describes, it goes back into that workout's last step.
 */
export function previousStep(recording: RideRecording, plan: RidePlan, nowMs?: number, latest?: RideReading): RideRecording {
  const current = nowMs === undefined ? recording : tick(recording, plan, nowMs, latest);
  if (current.status !== 'running' && current.status !== 'paused') return current;
  const lastIndex = (before: number) => {
    let index = Math.min(before, plan.steps.length) - 1;
    while (index >= 0 && plan.steps[index].durationSec <= 0) index -= 1;
    return index;
  };
  if (isFreeRiding(current)) {
    const workout = current.segments.at(-2);
    const index = lastIndex(plan.steps.length);
    if (workout?.kind !== 'workout' || workout.planSignature !== planSignature(plan) || index < 0) return current;
    const base = closeSegment(closeLap(dropEmptyOpenLap(current)));
    const last = currentSegment(base);
    // Straight back from an empty free ride reopens the workout segment instead of starting a second one.
    const segments: RideSegment[] = last.kind === 'workout' && last.endSec === base.timerSec && last.planSignature === workout.planSignature
      ? [...base.segments.slice(0, -1), { ...last, endSec: null }]
      : [...base.segments, { ...workout, startSec: base.timerSec, endSec: null }];
    const ergEnabled = workoutErg(current, workout, plan);
    return openLap({ ...base, segments, planSignature: workout.planSignature, stepIndex: index, stepElapsedSec: 0, ergEnabled }, plan);
  }
  const index = lastIndex(current.stepIndex);
  if (index < 0) return current;
  return openLap({ ...closeLap(current), stepIndex: index, stepElapsedSec: 0 }, plan);
}

/**
 * Free ride released ERG; going back into a workout restores what the rider had there: whether the last second of a
 * block with a power target was held in ERG. On when nothing tells.
 */
function workoutErg(recording: RideRecording, workout: RideSegment, plan: RidePlan): boolean {
  const end = workout.endSec ?? recording.timerSec;
  for (let index = recording.laps.length - 1; index >= 0; index -= 1) {
    const lap = recording.laps[index];
    const lapEnd = Math.min(lap.endSec ?? recording.timerSec, end);
    if (lap.startSec < workout.startSec) break;
    if (lapEnd <= lap.startSec || targetWattsAt(plan.steps[lap.stepIndex], 0, 0) === null) continue;
    return recording.samples[lapEnd - 1]?.tgt != null;
  }
  return true;
}

export function startRecording(recording: RideRecording, plan: RidePlan, nowMs: number): RideRecording {
  if (recording.status !== 'ready') return recording;
  const started = skipZeroLengthSteps({ ...recording, status: 'running', startedAtMs: nowMs, lastTickAtMs: nowMs, elapsedTickAtMs: nowMs }, plan);
  return openLap(started, plan);
}

/** The watts ERG holds this second: none with ERG off, the free-ride power in free ride, else the step's target. */
function ergTarget(recording: RideRecording, step: RidePlan['steps'][number] | undefined): number | null {
  if (!recording.ergEnabled) return null;
  if (isFreeRiding(recording)) return recording.freeWatts;
  return targetWattsAt(step, recording.stepElapsedSec, recording.biasPct);
}

/**
 * A ride recorded before segments keeps free riding after the plan inside its workout (`stepIndex` past the last step).
 * Splits that tail off into a free-ride segment, so the ride carries on like one recorded today.
 */
function settleAfterPlan(recording: RideRecording, plan: RidePlan): RideRecording {
  const open = currentSegment(recording);
  if (open.kind !== 'workout' || plan.steps.length === 0 || recording.stepIndex < plan.steps.length) return recording;
  const tail = recording.laps.findIndex((lap) => lap.stepIndex >= plan.steps.length);
  const freeFrom = Math.max(open.startSec, tail < 0 ? recording.timerSec : recording.laps[tail].startSec);
  const earlier = recording.segments.slice(0, -1);
  const free: RideSegment = { kind: 'free', startSec: freeFrom, endSec: null };
  return {
    ...recording,
    segments: freeFrom > open.startSec ? [...earlier, { ...open, endSec: freeFrom }, free] : [...earlier, free],
    laps: recording.laps.map((lap) => lap.stepIndex >= plan.steps.length ? { ...lap, stepIndex: 0, step: null } : lap),
    planSignature: '',
    stepIndex: 0,
    stepElapsedSec: 0,
    ergEnabled: false,
  };
}

/** Advances the recording to `nowMs`, writing one sample per whole elapsed second. */
export function tick(recording: RideRecording, plan: RidePlan, nowMs: number, latest: RideReading = emptyReading): RideRecording {
  if (recording.status === 'ready' || recording.status === 'finished') return recording;
  recording = settleAfterPlan(recording, plan);
  const remaining = MAX_ACTIVITY_IMPORT_DURATION_SEC - recording.timerSec;
  const runningSince = recording.status === 'running' ? recording.lastTickAtMs : null;
  if (runningSince !== null && remaining <= 0) return finishAt(recording, nowMs);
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
    const step = isFreeRiding(next) ? undefined : plan.steps[next.stepIndex];
    const target = ergTarget(next, step);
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
  return next.timerSec === MAX_ACTIVITY_IMPORT_DURATION_SEC ? finishAt(next, next.lastTickAtMs) : next;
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
  return ticked.status === 'finished' ? ticked : finishAt(ticked, nowMs);
}

/** Seals the exact recorded portion. Recovery may no longer have the plan that produced it. */
export function finishRideCheckpoint(recording: RideRecording, savedAtMs: number): RideRecording {
  return recording.status === 'running' || recording.status === 'paused' ? finishAt(recording, savedAtMs) : recording;
}

function finishAt(recording: RideRecording, finishedAtMs: number | null): RideRecording {
  const open = currentSegment(recording);
  const segments = open.endSec === null ? [...recording.segments.slice(0, -1), { ...open, endSec: recording.timerSec }] : recording.segments;
  return { ...closeLap(recording), segments, status: 'finished', finishedAtMs };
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
  const blocks = recording.laps.flatMap(({ startSec, endSec, step }): RiddenBlock[] => {
    const end = endSec ?? recording.timerSec;
    return end > startSec ? [{ startSec, endSec: end, step }] : [];
  });
  if (!blocks.some(({ step }) => step !== undefined)) return null;
  let index = 0;
  const segments = recording.segments.flatMap((segment): RiddenSegment[] => {
    const endSec = segment.endSec ?? recording.timerSec;
    if (endSec <= segment.startSec) return [];
    const first = index;
    while (index < blocks.length && blocks[index].startSec < endSec) index += 1;
    return [{ ...segment, endSec, blocks: blocks.slice(first, index) }];
  });
  return { segments };
}

/**
 * The `/api/activity-imports` body for a finished ride: every segment in one activity, attached to the workout ridden
 * longest (`rideSaveTarget`). `standalone`, or a ride that was all free riding, files it as its own completed activity.
 */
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
  const target = rideSaveTarget(recording);
  const title = target?.title ?? (isFreeRidingOnly(recording) ? FREE_RIDE_TITLE : recording.sessionTitle);
  return {
    title: title.trim().slice(0, 140) || 'Indoor ride',
    sport: 'BIKING',
    startedAt: new Date(startedAtMs).toISOString(),
    localDay: toDayKey(new Date(startedAtMs)),
    ...(finishedAt ? { finishedAt } : {}),
    durationSec,
    distanceMeters: inRange(Math.round(recording.distanceMeters), 1, MAX_ACTIVITY_IMPORT_DISTANCE_METERS) ?? null,
    elevationGainMeters: recording.course ? elevationGain(recording.samples) : null,
    ...(distanceModel ? { distanceModel } : {}),
    ...(standalone || !target ? {} : { plannedSessionId: target.sessionId }),
    points,
    laps,
    ...(rideExecution ? { rideExecution } : {}),
    recorder: 'ride',
  };
}

function isFreeRidingOnly(recording: Pick<RideRecording, 'segments'>): boolean {
  return recording.segments.every((segment) => segment.kind === 'free');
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
const positiveInt = (value: unknown): value is number => nonNegativeInt(value) && value > 0;
const distance = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const timestamp = (value: unknown): value is number => nonNegativeInt(value) && value <= 8.64e15;
const nullableTimestamp = (value: unknown) => value === null || timestamp(value);
const nullableNumber = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value));

function validCourse(value: unknown): boolean {
  return isRecord(value) && isCourseId(value.id) && typeof value.riderKg === 'number' && value.riderKg >= 30 && value.riderKg <= 250 &&
    distance(value.speedMps) && value.speedMps <= 50 && nonNegativeInt(value.powerSec);
}

/** Returns the checkpoint when it is a structurally valid ride (recording version 1 or 2); otherwise null. */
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
  const v1 = r.version === 1;
  if (
    (r.version !== 1 && r.version !== 2) || !(v1 ? positiveInt(r.sessionId) : r.sessionId === null || positiveInt(r.sessionId)) ||
    typeof r.sessionTitle !== 'string' || typeof r.planSignature !== 'string' ||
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
  if (v1) {
    // Before segments a ride was one workout from start to finish; its free riding after the plan stays in it.
    const upgraded = r as unknown as Omit<RideRecording, 'version' | 'segments' | 'freeWatts'> & { sessionId: number };
    return {
      savedAtMs: value.savedAtMs,
      recording: {
        ...upgraded,
        version: 2,
        freeWatts: defaultFreeWatts(null),
        segments: [{ kind: 'workout', sessionId: upgraded.sessionId, title: upgraded.sessionTitle, planSignature: upgraded.planSignature, startSec: 0, endSec: r.status === 'finished' ? r.timerSec as number : null }],
        pending: emptyAccumulator(),
      },
    };
  }
  if (typeof r.freeWatts !== 'number' || clampFreeWatts(r.freeWatts) !== r.freeWatts || !validSegments(r.segments, r.status, r.timerSec as number)) return null;
  const parsed = r as unknown as RideRecording;
  // A segment change closes the lap, so no lap crosses a segment boundary.
  const crosses = parsed.laps.some((lap) => {
    const end = lap.endSec ?? parsed.timerSec;
    const segment = segmentOfLap(parsed, lap);
    return end > lap.startSec && segment !== undefined && (segment.endSec ?? parsed.timerSec) < end;
  });
  if (crosses) return null;
  return { savedAtMs: value.savedAtMs, recording: { ...(r as unknown as RideRecording), pending: emptyAccumulator() } };
}

function validSegments(value: unknown, status: unknown, timerSec: number): boolean {
  if (!Array.isArray(value) || value.length === 0) return false;
  let end = 0;
  for (const [index, segment] of value.entries()) {
    if (!isRecord(segment) || segment.startSec !== end) return false;
    if (segment.kind === 'workout') {
      if (!positiveInt(segment.sessionId) || typeof segment.title !== 'string' || typeof segment.planSignature !== 'string') return false;
      if (segment.prescribed !== undefined && !prescribedStepsSchema.safeParse(segment.prescribed).success) return false;
    } else if (segment.kind !== 'free') return false;
    const last = index === value.length - 1;
    if (segment.endSec === null) {
      if (!last || status === 'finished') return false;
      end = timerSec;
    } else {
      if (!nonNegativeInt(segment.endSec) || segment.endSec < end || segment.endSec > timerSec || (last && status !== 'finished')) return false;
      end = segment.endSec;
    }
  }
  return end === timerSec;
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
