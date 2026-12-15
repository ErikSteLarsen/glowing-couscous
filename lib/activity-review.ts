import { normalizedPowerFrom } from './measured-power-load.ts';
import type { ActivitySeriesPoint } from './activity-series.ts';
import { formatDurationExact } from './format-duration.ts';
import { stepTitle } from './workout-profile.ts';
import { recordedRideTitle, rideWorkoutResults, rideWorkoutVisits, type RideExecution, type RiddenStep } from './ride/ride-execution.ts';

/** Recorded values the review charts can show, keyed the way the timeline reads them. */
export type ReviewMetric = 'power' | 'heartRate' | 'cadence' | 'speed' | 'elevation';

/** Longest gap a reading is held across; longer gaps are drawn as no data. Matches recorded load. */
const MAX_HOLD_SEC = 15;
/** Upper bound on drawn columns, so a long ride stays light to render and hover. */
const MAX_TIMELINE_BUCKETS = 720;

const READERS: Record<ReviewMetric, (point: ActivitySeriesPoint) => number | null | undefined> = {
  power: (point) => point.powerWatts,
  heartRate: (point) => point.heartRateBpm,
  cadence: (point) => point.cadenceRpm,
  speed: (point) => point.speedMetersPerSecond,
  elevation: (point) => point.elevationMeters,
};

function finite(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** One value per second, each reading held until the next one for at most 15 s; null where nothing was recorded. */
function perSecond(points: ActivitySeriesPoint[], durationSec: number, read: (point: ActivitySeriesPoint) => number | null | undefined) {
  const length = Math.max(0, Math.round(durationSec));
  const values: Array<number | null> = new Array(length).fill(null);
  const sorted = points.filter((point) => Number.isFinite(point.elapsedSec)).sort((a, b) => a.elapsedSec - b.elapsedSec);
  for (let index = 0; index < sorted.length; index += 1) {
    const value = read(sorted[index]);
    if (!finite(value)) continue;
    const start = Math.max(0, Math.round(sorted[index].elapsedSec));
    const next = sorted[index + 1]?.elapsedSec ?? length;
    const end = Math.min(length, Math.max(start + 1, Math.round(next)), start + MAX_HOLD_SEC);
    for (let second = start; second < end; second += 1) values[second] = value;
  }
  return values;
}

function averageOf(values: Array<number | null>, from = 0, to = values.length) {
  let sum = 0;
  let count = 0;
  for (let index = Math.max(0, from); index < Math.min(values.length, to); index += 1) {
    const value = values[index];
    if (value === null) continue;
    sum += value;
    count += 1;
  }
  return count ? sum / count : null;
}

function maxOf(values: Array<number | null>) {
  let max: number | null = null;
  for (const value of values) if (value !== null && (max === null || value > max)) max = value;
  return max;
}

export type ReviewSeries = {
  /** Seconds per column. */
  bucketSec: number;
  durationSec: number;
  /** Column averages per metric; a metric that was never recorded is absent. */
  metrics: Partial<Record<ReviewMetric, Array<number | null>>>;
};

/** Even time columns for the review charts and the shared hover readout. */
export function buildReviewSeries(points: ActivitySeriesPoint[], durationSec: number): ReviewSeries {
  const length = Math.max(1, Math.round(durationSec));
  const bucketSec = Math.max(1, Math.ceil(length / MAX_TIMELINE_BUCKETS));
  const columns = Math.ceil(length / bucketSec);
  const metrics: ReviewSeries['metrics'] = {};
  for (const metric of Object.keys(READERS) as Array<keyof typeof READERS>) {
    const seconds = perSecond(points, length, READERS[metric]);
    if (!seconds.some((value) => value !== null)) continue;
    const buckets = Array.from({ length: columns }, (_, index) => averageOf(seconds, index * bucketSec, (index + 1) * bucketSec));
    metrics[metric] = buckets;
  }
  return { bucketSec, durationSec: length, metrics };
}

export type RecordingSummary = {
  averagePowerWatts: number | null;
  normalizedPowerWatts: number | null;
  maxPowerWatts: number | null;
  averageHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  averageCadenceRpm: number | null;
  maxCadenceRpm: number | null;
  averageSpeedMetersPerSecond: number | null;
};

/** Whole-activity averages from the recorded data; null for anything not recorded. */
export function summarizeRecording(points: ActivitySeriesPoint[], durationSec: number): RecordingSummary {
  const power = perSecond(points, durationSec, READERS.power);
  const heartRate = perSecond(points, durationSec, READERS.heartRate);
  const cadence = perSecond(points, durationSec, READERS.cadence);
  const speed = perSecond(points, durationSec, READERS.speed);
  const hasPower = power.some((value) => value !== null);
  return {
    averagePowerWatts: averageOf(power),
    normalizedPowerWatts: hasPower ? normalizedPowerFrom(power.length, (index) => power[index]) : null,
    maxPowerWatts: maxOf(power),
    averageHeartRateBpm: averageOf(heartRate),
    maxHeartRateBpm: maxOf(heartRate),
    // Average cadence only while pedalling.
    averageCadenceRpm: averageOf(cadence.map((value) => (value !== null && value > 0 ? value : null))),
    maxCadenceRpm: maxOf(cadence),
    averageSpeedMetersPerSecond: averageOf(speed),
  };
}

export type StretchResult = {
  key: string;
  kind: 'step' | 'free' | 'lap';
  title: string;
  zone: number | null;
  stepKind: string | null;
  riddenSec: number;
  averagePowerWatts: number | null;
  averageHeartRateBpm: number | null;
};

export type RideReviewBand = { startSec: number; endSec: number; title: string; sessionId: number | null };

export function rideReviewBands(execution: RideExecution): RideReviewBand[] {
  return execution.segments.map((segment) => ({
    startSec: segment.startSec,
    endSec: segment.endSec,
    title: segment.kind === 'workout' ? segment.title : 'Free ride',
    sessionId: segment.kind === 'workout' ? segment.sessionId : null,
  }));
}

export type RideWorkoutReview = ReturnType<typeof rideWorkoutResults>[number] & {
  /** At least half done, so it counts as done. */
  countedDone: boolean;
};

export type RideOverview = { workouts: RideWorkoutReview[]; freeRideSec: number; freeRideParts: number };

/**
 * A recording without a workout visit is a Free ride. A ride saved before workouts were tracked
 * has no execution: it is a Free ride when it was not matched to a planned or chosen workout (`unmatched`).
 */
export function isFreeRideRecording(activity: { recordedWith?: string | null }, execution: RideExecution | null, unmatched: boolean) {
  if (activity.recordedWith !== 'ride') return false;
  return execution ? !execution.segments.some((segment) => segment.kind === 'workout') : unmatched;
}

export function activityDisplayTitle(
  activity: { recordedWith?: string | null; importTitle?: string | null },
  execution: RideExecution | null,
  fallback: string,
) {
  if (activity.recordedWith === 'ride' && execution) {
    // Every workout started on the ride, the one ridden longest first.
    const workouts = [...rideWorkoutVisits(execution).values()]
      .map((visits) => ({ title: visits[0].title.trim() || 'Workout', riddenSec: visits.reduce((sum, visit) => sum + visit.endSec - visit.startSec, 0) }))
      .sort((a, b) => b.riddenSec - a.riddenSec);
    return recordedRideTitle(workouts.map(({ title }) => title));
  }
  return activity.importTitle?.trim() || fallback;
}

export function describeRideTime({ workouts, freeRideSec }: { workouts: readonly unknown[]; freeRideSec: number }) {
  if (!workouts.length || (workouts.length === 1 && freeRideSec === 0)) return null;
  const workoutCount = `${workouts.length} ${workouts.length === 1 ? 'workout' : 'workouts'}`;
  return freeRideSec ? `${workoutCount} + ${formatDurationExact(freeRideSec)} free ride` : workoutCount;
}

/** A ridden block with no step is free riding (`null`) or a lap recorded before steps were tracked (`undefined`). */
function stretchKind(step: RiddenStep | null | undefined): StretchResult['kind'] {
  if (step) return 'step';
  return step === null ? 'free' : 'lap';
}

type ReviewGroup = { sessionId: number | null; startSec: number; endSec: number; title: string; rows: StretchResult[] };

export function buildRideReview(execution: RideExecution, points: ActivitySeriesPoint[], durationSec: number, focusId: number | null) {
  const power = perSecond(points, durationSec, READERS.power);
  const heartRate = perSecond(points, durationSec, READERS.heartRate);
  const byStart = new Map<number, ReviewGroup>();

  function row(step: RiddenStep | null | undefined, startSec: number, endSec: number, again = false): StretchResult {
    return {
      key: `ridden-${startSec}`,
      kind: stretchKind(step),
      title: step ? `${stepTitle(step)}${again ? ' again' : ''}` : stretchKind(step) === 'free' ? 'Free ride' : 'Lap',
      zone: step?.zone ?? null,
      stepKind: step?.kind ?? null,
      riddenSec: endSec - startSec,
      averagePowerWatts: averageOf(power, startSec, endSec),
      averageHeartRateBpm: averageOf(heartRate, startSec, endSec),
    };
  }

  for (const [sessionId, visits] of rideWorkoutVisits(execution)) {
    const seen = new Map<string, Set<string>>();
    for (const visit of visits) {
      const { title, startSec, endSec } = visit;
      const visitedSteps = seen.get(visit.planSignature) ?? new Set<string>();
      const rows = visit.blocks.map((block) => {
        const id = block.step?.id;
        const again = id !== undefined && visitedSteps.has(id);
        if (id !== undefined) visitedSteps.add(id);
        return row(block.step, block.startSec, block.endSec, again);
      });
      seen.set(visit.planSignature, visitedSteps);
      byStart.set(startSec, { sessionId, title, startSec, endSec, rows });
    }

  }

  const groups = execution.segments.map(({ startSec, endSec }): ReviewGroup => byStart.get(startSec) ?? ({
    sessionId: null, title: 'Free ride', startSec, endSec, rows: [row(null, startSec, endSec)],
  }));
  if (focusId !== null) groups.sort((a, b) => Number(b.sessionId === focusId) - Number(a.sessionId === focusId));
  return { groups, bands: rideReviewBands(execution) };
}

/** A small recorded shape for Activity cards, saved with the activity so the list never loads full recordings. */
export type ActivityTrace = {
  version: 1;
  bucketSec: number;
  durationSec: number;
  power: Array<number | null> | null;
  heartRate: Array<number | null> | null;
  averagePowerWatts: number | null;
  averageHeartRateBpm: number | null;
};

const TRACE_BUCKETS = 96;

export function buildActivityTrace(points: ActivitySeriesPoint[], durationSec: number): ActivityTrace | null {
  const length = Math.round(durationSec);
  if (length <= 0) return null;
  const bucketSec = Math.max(1, Math.ceil(length / TRACE_BUCKETS));
  const columns = Math.ceil(length / bucketSec);
  const round = (value: number | null) => (value === null ? null : Math.round(value));
  const series = (seconds: Array<number | null>) => {
    if (!seconds.some((value) => value !== null)) return null;
    return Array.from({ length: columns }, (_, index) => round(averageOf(seconds, index * bucketSec, (index + 1) * bucketSec)));
  };
  const powerSeconds = perSecond(points, length, READERS.power);
  const heartRateSeconds = perSecond(points, length, READERS.heartRate);
  const power = series(powerSeconds);
  const heartRate = series(heartRateSeconds);
  if (!power && !heartRate) return null;
  return {
    version: 1,
    bucketSec,
    durationSec: length,
    power,
    heartRate,
    averagePowerWatts: round(averageOf(powerSeconds)),
    averageHeartRateBpm: round(averageOf(heartRateSeconds)),
  };
}

export function parseActivityTrace(value: string | null | undefined): ActivityTrace | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<ActivityTrace>;
    if (parsed?.version !== 1 || !Number.isFinite(parsed.bucketSec) || !Number.isFinite(parsed.durationSec)) return null;
    const list = (input: unknown) => (Array.isArray(input) ? input.map((item) => (finite(item) ? item : null)) : null);
    return {
      version: 1,
      bucketSec: parsed.bucketSec!,
      durationSec: parsed.durationSec!,
      power: list(parsed.power),
      heartRate: list(parsed.heartRate),
      averagePowerWatts: finite(parsed.averagePowerWatts) ? parsed.averagePowerWatts : null,
      averageHeartRateBpm: finite(parsed.averageHeartRateBpm) ? parsed.averageHeartRateBpm : null,
    };
  } catch {
    return null;
  }
}

/** Two to four round axis values that cover `min`–`max`, lowest first. */
export function axisTicks(min: number, max: number, count = 3): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (max <= min) return [Math.round(min)];
  const rough = (max - min) / Math.max(1, count - 1);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough) ?? 10 * magnitude;
  const first = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let value = first; value <= max + step * 1e-9; value += step) ticks.push(Math.round(value * 100) / 100);
  return ticks;
}

export function dominantRecordedZone(segments: Array<{ zone: number | null; durationSec: number }>) {
  const totals = new Map<number, number>();
  for (const { zone, durationSec } of segments) {
    if (zone !== null) totals.set(zone, (totals.get(zone) ?? 0) + durationSec);
  }
  return [...totals].reduce<{ zone: number; durationSec: number } | null>((best, [zone, durationSec]) =>
    !best || durationSec > best.durationSec ? { zone, durationSec } : best, null)?.zone ?? null;
}
