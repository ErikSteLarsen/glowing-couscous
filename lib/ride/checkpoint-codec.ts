import { MAX_ACTIVITY_IMPORT_DISTANCE_METERS } from '../activity-import-limits.ts';
import { MAX_RIDE_SPEED_MPS } from './ble-parsers.ts';
import { clampFreeGrade, clampFreeWatts, defaultFreeWatts, emptyAccumulator, isFreeTrainerMode, MAX_CLIMB_SHIFT_M, MAX_ROAD_SHIFT_M, segmentOfLap, type FreeTrainerMode, type RideRecording } from './recorder.ts';
import { prescribedStepsSchema, riddenStepSchema } from './ride-execution.ts';
import { isCourseId } from './virtual-course.ts';

const RIDE_CHECKPOINT_VERSION = 1;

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

/** Absent in rides recorded before riding in groups, and until the rider's place on the road first moves. */
const shift = (value: unknown, max: number) => value === undefined || (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max);

function validCourse(value: unknown): boolean {
  return isRecord(value) && isCourseId(value.id) && (value.revision === undefined || value.revision === 2) &&
    typeof value.riderKg === 'number' && value.riderKg >= 30 && value.riderKg <= 250 &&
    distance(value.speedMps) && value.speedMps <= MAX_RIDE_SPEED_MPS && nonNegativeInt(value.powerSec) &&
    shift(value.roadShiftM, MAX_ROAD_SHIFT_M) && shift(value.climbShiftM, MAX_CLIMB_SHIFT_M);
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
  return parseCheckpointValue(value);
}

/** One recorded second as the checkpoint stores it. */
export function isValidSample(sample: unknown, index: number): sample is RideRecording['samples'][number] {
  return isRecord(sample) && sample.t === index && nullableNumber(sample.p) &&
    nullableNumber(sample.hr) && nullableNumber(sample.cad) && nullableNumber(sample.spd) && distance(sample.d) && nullableNumber(sample.tgt) &&
    (sample.e === undefined || (typeof sample.e === 'number' && Number.isFinite(sample.e)));
}

/**
 * Checks everything but the samples of a version 2 recording whose `timerSec` seconds are held elsewhere: the server
 * copy of a ride keeps its seconds in separately validated chunks. Returns the recording without samples, or null.
 */
export function parseRecordingWithoutSamples(recording: unknown): Omit<RideRecording, 'samples'> | null {
  if (!isRecord(recording) || recording.version !== 2) return null;
  const parsed = parseCheckpointValue(
    { kind: 'tempo-ride', version: RIDE_CHECKPOINT_VERSION, savedAtMs: 0, recording: { ...recording, samples: [] } },
    { samplesHeldElsewhere: true },
  );
  if (!parsed) return null;
  const { samples: _samples, ...rest } = parsed.recording;
  return rest;
}

function parseCheckpointValue(value: unknown, { samplesHeldElsewhere = false } = {}): { savedAtMs: number; recording: RideRecording } | null {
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
    (!samplesHeldElsewhere && r.samples.length !== r.timerSec) || !isRecord(r.pending) || (r.course !== undefined && (!validCourse(r.course) || (r.distanceMeters as number) > MAX_ACTIVITY_IMPORT_DISTANCE_METERS))
  ) return null;
  let freeTrainerMode: FreeTrainerMode = r.ergEnabled ? 'erg' : 'free';
  let freeGradePct = 0;
  if (r.freeTrainerMode !== undefined || r.freeGradePct !== undefined) {
    if (!isFreeTrainerMode(r.freeTrainerMode) || typeof r.freeGradePct !== 'number' || clampFreeGrade(r.freeGradePct) !== r.freeGradePct) return null;
    freeTrainerMode = r.freeTrainerMode;
    freeGradePct = r.freeGradePct;
  }
  if (!r.samples.every(isValidSample)) return null;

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
        freeTrainerMode,
        freeGradePct,
        segments: [{ kind: 'workout', sessionId: upgraded.sessionId, title: upgraded.sessionTitle, planSignature: upgraded.planSignature, startSec: 0, endSec: r.status === 'finished' ? r.timerSec as number : null }],
        pending: emptyAccumulator(),
      },
    };
  }
  if (typeof r.freeWatts !== 'number' || clampFreeWatts(r.freeWatts) !== r.freeWatts || !validSegments(r.segments, r.status, r.timerSec as number)) return null;
  const parsed = { ...(r as unknown as RideRecording), freeTrainerMode, freeGradePct, pending: emptyAccumulator() };
  if (parsed.segments.at(-1)?.kind === 'free' && parsed.ergEnabled !== (freeTrainerMode === 'erg')) return null;
  // A segment change closes the lap, so no lap crosses a segment boundary.
  const crosses = parsed.laps.some((lap) => {
    const end = lap.endSec ?? parsed.timerSec;
    const segment = segmentOfLap(parsed, lap);
    return end > lap.startSec && segment !== undefined && (segment.endSec ?? parsed.timerSec) < end;
  });
  if (crosses) return null;
  return { savedAtMs: value.savedAtMs, recording: parsed };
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
