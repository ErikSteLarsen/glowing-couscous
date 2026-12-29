import { createHash } from 'node:crypto';
import type { Session } from './generated/prisma/client.ts';
import { format } from 'date-fns';
import { isUnsavedStartedWorkout, STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { dayKeyInZone, parseDateKey } from './user-time.ts';
import { prisma } from './prisma.ts';
import { getTempoZoneMeta } from './tempo-blocks.ts';
import { calculateOlympiatoppenHeartRateZones } from './profile-training-zones.ts';
import { parseActivityTelemetry } from './activity-metrics.ts';
import { parsePerformanceProfileJson } from './performance-profile.ts';
import { activityDisplayTitle } from './activity-review.ts';
import type { ActivitySeriesPoint } from './activity-series.ts';
import { validateActivityLaps, type ActivityLap } from './activity-laps.ts';
import {
  ACTIVITY_IMPORT_FINISH_TOLERANCE_SEC,
  MAX_ACTIVITY_IMPORT_DISTANCE_METERS,
  MAX_ACTIVITY_IMPORT_DURATION_SEC,
  MAX_ACTIVITY_IMPORT_POINTS,
  MAX_ACTIVITY_IMPORT_SPAN_SEC,
} from './activity-import-limits.ts';
import { measuredPowerTssFromPoints } from './measured-power-load.ts';
import { parseRideDistanceModel, type RideDistanceModel } from './ride/distance-model.ts';
import { parseRideExecution, readRideExecution, ridePlanSnapshot, rideWorkoutVisits, workoutCompletion, type RideExecution } from './ride/ride-execution.ts';
import { zoneForPct } from './workout-catalog/metrics.ts';
import { createRidePlan, planSignature, type RidePlan } from './ride/ride-plan.ts';
import { buildActivityTrace } from './activity-review.ts';
import { logRideSaveFailure } from './ride-save-log.ts';
import { createSessionEditorDraftFromPersisted, type PersistedSessionBlock } from './session-editor.ts';

const MAX_TITLE_LENGTH = 140;
export const RIDE_SAVED_SHORTER = 'A shorter copy of this ride is already saved. Download a backup to keep the full recording.';
export const RIDE_LONGER_ONLINE = 'A longer copy of this ride is kept online. Save that one from your unsaved rides, or discard it first.';

export type ActivityImportInput = {
  title: string;
  recorder: 'ride';
  startedAt: string;
  /** Wall-clock finish when the recorder knows it; otherwise completion is start + duration. */
  finishedAt?: string;
  durationSec: number;
  distanceMeters: number | null;
  elevationGainMeters: number | null;
  points: ActivitySeriesPoint[];
  plannedSessionId?: number | null;
  /** The athlete's local day, for a started workout that gets its date from this activity. */
  localDay?: string;
  laps?: ActivityLap[];
  /** A recovery save without claiming the original workout. */
  standalone?: true;
  /** How distance and elevation were worked out. */
  distanceModel?: RideDistanceModel;
  rideExecution?: RideExecution;
};

type WorkoutCandidate = Pick<Session, 'id' | 'status' | 'source' | 'date'> & {
  title?: string;
  updatedAt?: Date;
  blocks?: PersistedSessionBlock[];
  activity?: { id: number } | null;
  rideWorkoutLink?: { sessionId: number } | null;
  catalogWorkoutSlug?: string | null;
};

type ImportDatabase = {
  user: { findUnique(args: unknown): Promise<{ performanceProfileJson: string | null } | null> };
  session: {
    findMany(args: unknown): Promise<Array<WorkoutCandidate & { title: string }>>;
    findFirst(args: unknown): Promise<WorkoutCandidate | null>;
    create(args: unknown): Promise<{ id: number; activity: { id: number } }>;
    updateMany(args: unknown): Promise<{ count: number }>;
    delete(args: unknown): Promise<unknown>;
    deleteMany(args: unknown): Promise<{ count: number }>;
  };
  activity: {
    findFirst(args: unknown): Promise<Record<string, unknown> | null>;
    create(args: unknown): Promise<{ id: number }>;
  };
  /** The server copy of rides in progress; absent in test doubles that don't cover it. */
  rideDraft?: { updateMany(args: unknown): Promise<{ count: number }>; count(args: unknown): Promise<number> };
  rideDraftChunk?: { deleteMany(args: unknown): Promise<{ count: number }> };
  $transaction<T>(operation: (transaction: Omit<ImportDatabase, 'user' | 'rideDraftChunk' | '$transaction'>) => Promise<T>): Promise<T>;
};

type ActivityImportTransaction = Omit<ImportDatabase, 'user' | 'rideDraftChunk' | '$transaction'>;

const openDraftOf = (athleteId: number, startedAtMs: number) => ({ athleteId, startedAtMs: BigInt(startedAtMs), status: { in: ['running', 'paused', 'finished'] } });
const CLOSED_DRAFT = { status: 'saved', stateJson: '', structureJson: '' };

/** `title`: the saved entry's name, e.g. "Short A + Short B" for a ride that credited two workouts. */
export type ActivityImportResult =
  | { ok: true; activityId: number; sessionId: number; duplicate: boolean; title?: string }
  | { ok: false; status: 400 | 404 | 409; error: string };

class PlannedWorkoutChanged extends Error {}

export function validateActivityImport(input: unknown): { ok: true; value: ActivityImportInput } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Activity data is missing.' };
  const value = input as Record<string, unknown>;
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  const startedAt = typeof value.startedAt === 'string' ? value.startedAt : '';
  const startedAtDate = new Date(startedAt);
  const durationSec = value.durationSec;
  const points = value.points;
  if (!title || title.length > MAX_TITLE_LENGTH) return { ok: false, error: 'Enter a title up to 140 characters.' };
  if (value.recorder !== 'ride') return { ok: false, error: 'This ride can’t be read.' };
  if (!Number.isFinite(startedAtDate.getTime())) return { ok: false, error: 'This activity’s start time can’t be read.' };
  if (!Number.isInteger(durationSec) || (durationSec as number) < 1 || (durationSec as number) > MAX_ACTIVITY_IMPORT_DURATION_SEC) {
    return { ok: false, error: 'Activities must last between 1 second and 36 hours.' };
  }
  let finishedAt: string | undefined;
  if (value.finishedAt !== undefined && value.finishedAt !== null) {
    const finishedAtDate = typeof value.finishedAt === 'string' ? new Date(value.finishedAt) : new Date(Number.NaN);
    const spanSec = (finishedAtDate.getTime() - startedAtDate.getTime()) / 1000;
    if (!Number.isFinite(spanSec) || spanSec < (durationSec as number) - ACTIVITY_IMPORT_FINISH_TOLERANCE_SEC || spanSec > MAX_ACTIVITY_IMPORT_SPAN_SEC) {
      return { ok: false, error: 'This activity’s start and finish times don’t match its duration.' };
    }
    finishedAt = finishedAtDate.toISOString();
  }
  if (!Array.isArray(points) || points.length < 1 || points.length > MAX_ACTIVITY_IMPORT_POINTS) {
    return { ok: false, error: `This activity must have between 1 and ${MAX_ACTIVITY_IMPORT_POINTS.toLocaleString()} recorded data points.` };
  }
  const cleanPoints: ActivitySeriesPoint[] = [];
  let previousElapsed = -1;
  for (const point of points) {
    if (!point || typeof point !== 'object') return { ok: false, error: 'This activity has recorded data Tempo can’t read.' };
    const sample = point as Record<string, unknown>;
    const elapsedSec = sample.elapsedSec;
    if (!Number.isInteger(elapsedSec) || (elapsedSec as number) < 0 || (elapsedSec as number) > MAX_ACTIVITY_IMPORT_DURATION_SEC || (elapsedSec as number) < previousElapsed) {
      return { ok: false, error: 'This activity’s recorded data is out of order.' };
    }
    previousElapsed = elapsedSec as number;
    const cleaned: ActivitySeriesPoint = { elapsedSec: elapsedSec as number };
    const allowedValues: Array<[keyof ActivitySeriesPoint, number, number]> = [
      ['distanceMeters', 0, MAX_ACTIVITY_IMPORT_DISTANCE_METERS],
      ['heartRateBpm', 20, 260],
      ['speedMetersPerSecond', 0, 50],
      ['powerWatts', 0, 5000],
      ['cadenceRpm', 0, 300],
      ['elevationMeters', -1000, 10000],
      ['gradePercent', -100, 100],
      ['temperatureCelsius', -100, 100],
    ];
    for (const [key, min, max] of allowedValues) {
      const candidate = sample[key];
      if (candidate === null || candidate === undefined) continue;
      if (typeof candidate !== 'number' || !Number.isFinite(candidate) || candidate < min || candidate > max) {
        return { ok: false, error: 'This activity has a sensor reading that is out of range.' };
      }
      Object.assign(cleaned, { [key]: candidate });
    }
    cleanPoints.push(cleaned);
  }
  const distanceMeters = optionalBoundedNumber(value.distanceMeters, 0, MAX_ACTIVITY_IMPORT_DISTANCE_METERS);
  const elevationGainMeters = optionalBoundedNumber(value.elevationGainMeters, 0, 100000);
  if (distanceMeters === 'invalid' || elevationGainMeters === 'invalid') {
    return { ok: false, error: 'This activity’s distance or elevation is out of range.' };
  }
  const plannedSessionId = value.plannedSessionId === null || value.plannedSessionId === undefined
    ? null
    : Number.isInteger(value.plannedSessionId) && (value.plannedSessionId as number) > 0
      ? value.plannedSessionId as number
      : 'invalid';
  if (plannedSessionId === 'invalid') return { ok: false, error: 'Choose a workout from the list.' };
  const localDay = parseDateKey(value.localDay);
  const laps = validateActivityLaps(value.laps, durationSec as number);
  if (!laps) return { ok: false, error: 'This activity’s laps can’t be read.' };
  const distanceModel = value.distanceModel === undefined ? undefined : parseRideDistanceModel(value.distanceModel);
  if (distanceModel === null) return { ok: false, error: 'This activity can’t be read.' };
  const rideExecution = value.rideExecution === undefined ? undefined : parseRideExecution(value.rideExecution, Number(durationSec));
  if (rideExecution === null) {
    return { ok: false, error: 'This ride’s blocks can’t be read.' };
  }
  return {
    ok: true,
    value: {
      title,
      recorder: value.recorder,
      startedAt: startedAtDate.toISOString(),
      ...(finishedAt ? { finishedAt } : {}),
      durationSec: durationSec as number,
      laps,
      ...(value.standalone === true ? { standalone: true as const } : {}),
      ...(distanceModel ? { distanceModel } : {}),
      ...(rideExecution ? { rideExecution } : {}),
      distanceMeters,
      elevationGainMeters,
      points: cleanPoints,
      plannedSessionId,
      ...(localDay ? { localDay } : {}),
    },
  };
}

export function createActivityImportService({ db = prisma as unknown as ImportDatabase }: { db?: ImportDatabase } = {}) {
  return {
    async loadTelemetry(userId: number, activityId: number) {
      if (!Number.isInteger(activityId) || activityId <= 0) return null;
      const activity = await db.activity.findFirst({
        where: { id: activityId, athleteId: userId, recordedWith: 'ride', session: { athleteId: userId } },
        select: { telemetryJson: true },
      });
      return activity ? parseActivityTelemetry(activity.telemetryJson) : null;
    },

    async deleteActivityForUser(userId: number, activityId: number) {
      if (!Number.isInteger(activityId) || activityId <= 0) {
        return { ok: false as const, status: 404 as const, error: 'Activity not found.' };
      }
      return db.$transaction((transaction) => deleteActivityInTransaction(transaction, userId, activityId));
    },

    async importForUser(
      userId: number,
      input: unknown,
      options: { timeZone?: string } = {},
    ): Promise<ActivityImportResult> {
      const result = await importRide(userId, input, options);
      // A ride is saved once, so its server copy has done its job: its seconds go, and the closed draft refuses
      // later writes. A new save closed the draft already; this also covers a ride saved before. A failure here leaves
      // a draft that the next listing closes.
      if (result.ok && db.rideDraft && input && typeof input === 'object' && 'startedAt' in input) {
        const startedAtMs = Date.parse(String(input.startedAt));
        if (Number.isSafeInteger(startedAtMs)) {
          await db.rideDraft.updateMany({ where: openDraftOf(userId, startedAtMs), data: CLOSED_DRAFT })
            .then(() => db.rideDraftChunk?.deleteMany({ where: { draft: { athleteId: userId, startedAtMs: BigInt(startedAtMs), status: 'saved' } } }))
            .catch((error: unknown) => logRideSaveFailure(error, { step: 'close-draft' }));
        }
      }
      return result;
    },
  };

  async function importRide(
    userId: number,
    input: unknown,
    { timeZone }: { timeZone?: string } = {},
  ): Promise<ActivityImportResult> {
    const validated = validateActivityImport(input);
    if (!validated.ok) return { ok: false, status: 400, error: validated.error };
    const value = validated.value;
    const fingerprint = createImportFingerprint(value);
    const user = await db.user.findUnique({ where: { id: userId }, select: { performanceProfileJson: true } });
    if (!user) return { ok: false, status: 404, error: 'Account not found.' };
    const profile = parsePerformanceProfileJson(user.performanceProfileJson);
    const summary = summarizeTelemetry(value.points, value.durationSec, profile.heartRateMaxBpm);
    const powerLoad = measuredPowerTssFromPoints(value.points, value.durationSec, profile.cycling.ftpWatts);
    const { rideExecution } = value;
    const startedAt = new Date(value.startedAt);
    // The athlete's day for this activity: what the recorder reported, else its start in their zone.
    const activityDay = value.localDay ?? (timeZone ? dayKeyInZone(startedAt, timeZone) : null);
    const rideDay = activityDay ?? value.startedAt.slice(0, 10);
    const trace = buildActivityTrace(value.points, value.durationSec);
    const ftp = profile.cycling.ftpWatts;
    const powerSegments = ftp
      ? telemetrySegments(value.points, value.durationSec, (point) => point.powerWatts == null ? null : zoneForPct(100 * point.powerWatts / ftp)).segments
      : [];
    const activityData = {
      athleteId: userId,
      startedAt,
      completedAt: value.finishedAt ? new Date(value.finishedAt) : new Date(startedAt.getTime() + value.durationSec * 1000),
      durationSec: value.durationSec,
      tss: powerLoad ? Math.round(powerLoad.tss) : null,
      zoneDistributionJson: JSON.stringify(summary.zoneDistributionSec),
      segmentsJson: JSON.stringify(powerSegments.length ? powerSegments : summary.segments),
      // Ride recordings use the existing recorded-outcome metrics source.
      metricsSource: 'file-import',
      notes: null,
      traceJson: JSON.stringify(trace),
      distanceMeters: value.distanceMeters,
      elevationGainMeters: value.elevationGainMeters,
      telemetryJson: JSON.stringify({
        version: value.laps?.length ? 2 : 1,
        ...(value.laps?.length ? { laps: value.laps } : {}),
        distanceMeters: value.distanceMeters,
        elevationGainMeters: value.elevationGainMeters,
        ...(value.distanceModel ? { distanceModel: value.distanceModel } : {}),
        points: value.points,
      }),
      importFingerprint: fingerprint,
      recordedWith: 'ride',
    };

    const findDuplicate = async (): Promise<ActivityImportResult | null> => {
      const select = { id: true, sessionId: true, durationSec: true, importTitle: true, rideExecutionJson: true };
      const existing = await db.activity.findFirst({ where: { athleteId: userId, recordedWith: 'ride', importFingerprint: fingerprint }, select })
        // Rides saved before Ride imports had a start-instant fingerprint carry a sample-based one; match them by start.
        ?? await db.activity.findFirst({
          where: { athleteId: userId, startedAt: new Date(value.startedAt), recordedWith: 'ride', importFingerprint: { not: null } },
          select,
        });
      if (!existing) return null;
      // A longer device copy of a ride already saved must not be thrown away as a duplicate.
      if (typeof existing.durationSec === 'number' && existing.durationSec < value.durationSec) {
        return { ok: false, status: 409, error: RIDE_SAVED_SHORTER };
      }
      return {
        ok: true, activityId: existing.id as number, sessionId: existing.sessionId as number, duplicate: true,
        ...(typeof existing.importTitle === 'string' ? { title: activityDisplayTitle({ recordedWith: 'ride', importTitle: existing.importTitle }, readRideExecution(typeof existing.rideExecutionJson === 'string' ? existing.rideExecutionJson : null, typeof existing.durationSec === 'number' ? existing.durationSec : undefined), value.title) } : {}),
      };
    };
    const existing = await findDuplicate();
    if (existing) return existing;

    try {
      const result = await db.$transaction(async (transaction) => {
        // Recovered recordings without a ridden timeline can still claim the workout they were opened for.
        const singleClaim = !rideExecution && !value.standalone;
        const planned = singleClaim && value.plannedSessionId ? await transaction.session.findFirst({
          where: { id: value.plannedSessionId, athleteId: userId, date: null, source: STARTED_WORKOUT_SOURCE, status: 'planned', activity: { is: null }, rideWorkoutLink: { is: null } },
          select: {
            id: true, title: true, status: true, source: true, date: true, updatedAt: true,
          },
        }) : null;
        if (singleClaim && value.plannedSessionId && !planned) {
          return { ok: false as const, status: 409 as const, error: 'That workout is no longer available. Choose another one.' };
        }
        // Saving closes the copy kept online, so one that restores more than this recording refuses the save. It is
        // closed along with making the activity, so a write can't lengthen it in between.
        const online = openDraftOf(userId, startedAt.getTime());
        await transaction.rideDraft?.updateMany({ where: { ...online, stateSec: { lte: value.durationSec } }, data: CLOSED_DRAFT });
        if (await transaction.rideDraft?.count({ where: { ...online, stateSec: { gt: value.durationSec } } })) {
          return { ok: false as const, status: 409 as const, error: RIDE_LONGER_ONLINE };
        }
        const workouts = rideWorkoutVisits(rideExecution ?? { segments: [] });
        const candidates = workouts.size ? await transaction.session.findMany({
          where: { id: { in: [...workouts.keys()] }, athleteId: userId },
          select: {
            id: true, title: true, status: true, source: true, date: true, updatedAt: true,
            blocks: { orderBy: { sortOrder: 'asc' } }, activity: { select: { id: true } }, rideWorkoutLink: { select: { sessionId: true } },
          },
        }) : [];
        const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
        const ridePlans = new Map<number, RidePlan>();
        const counting = [];
        for (const [id, visits] of workouts) {
          const candidate = byId.get(id);
          if (!candidate?.blocks) continue;
          const plan = createRidePlan(createSessionEditorDraftFromPersisted('planned', candidate).blocks, profile);
          ridePlans.set(id, plan);
          const result = workoutCompletion(visits, plan);
          if (result.qualifies && result.completionPct !== null) {
            counting.push({ candidate, riddenSec: result.riddenSec, compliancePct: result.completionPct });
          }
        }
        if (planned && !await claimStartedWorkout(transaction, userId, planned, rideDay)) {
          throw new PlannedWorkoutChanged();
        }
        const credited = [];
        // Claim in session order when two recordings contain the same workouts.
        for (const result of [...counting].sort((a, b) => a.candidate.id - b.candidate.id)) {
          const started = result.candidate;
          if (!isUnsavedStartedWorkout(started) || started.status !== 'planned' || started.activity || started.rideWorkoutLink) continue;
          if (await claimStartedWorkout(transaction, userId, started, rideDay)) credited.push(result);
        }
        // The longest completed workout owns the activity; additional workouts link to it.
        credited.sort((a, b) => b.riddenSec - a.riddenSec);
        const [lead, ...linked] = credited;
        const primary = lead?.candidate ?? planned;
        const workoutLinks = linked.map(({ candidate, riddenSec, compliancePct }) => ({
          sessionId: candidate.id, riddenSec, compliancePct,
          previousStatus: candidate.status,
        }));
        const countedIds = new Set(credited.map(({ candidate }) => candidate.id));
        const snapshots = new Set<number>();
        let remainingSteps = 20_000;
        const execution = rideExecution && { segments: rideExecution.segments.map((visit) => {
          if (visit.kind === 'free') return visit;
          const plan = ridePlans.get(visit.sessionId);
          // The supplied timeline describes visits. Only the server adds credit and plan snapshots.
          const counted = countedIds.has(visit.sessionId);
          const plannedSteps = plan && !snapshots.has(visit.sessionId) && planSignature(plan) === visit.planSignature
            ? ridePlanSnapshot(plan) : undefined;
          if (plannedSteps && plannedSteps.length <= remainingSteps) {
            snapshots.add(visit.sessionId);
            remainingSteps -= plannedSteps.length;
            return { ...visit, counted, plannedSteps };
          }
          return { ...visit, counted, plannedSteps: undefined };
        }) };
        const title = activityDisplayTitle({ recordedWith: 'ride' }, execution || null, planned?.title || value.title);
        const storedActivity = {
          ...activityData, importTitle: title, rideExecutionJson: execution ? JSON.stringify(execution) : null,
          ...(workoutLinks.length ? { workoutLinks: { create: workoutLinks } } : {}),
        };
        if (primary) {
          const activity = await transaction.activity.create({
            data: {
              ...storedActivity, sessionId: primary.id, compliancePct: lead?.compliancePct ?? null,
            },
          });
          return { ok: true as const, activityId: activity.id, sessionId: primary.id, title };
        }

        const session = await transaction.session.create({
          data: {
            athleteId: userId,
            date: new Date(`${rideDay}T00:00:00.000Z`),
            timeLabel: format(startedAt, 'HH:mm'),
            title,
            status: 'completed',
            source: 'activity-import',
            activity: { create: storedActivity },
          },
          select: { id: true, activity: { select: { id: true } } },
        });
        return { ok: true as const, activityId: session.activity.id, sessionId: session.id, title };
      });
      if (result.ok) return { ...result, duplicate: false };
      if (result.status === 409) return await findDuplicate() ?? result;
      return result;
    } catch (error) {
      if (error instanceof PlannedWorkoutChanged || hasPrismaErrorCode(error, 'P2034')) {
        const duplicate = await findDuplicate();
        return duplicate ?? { ok: false, status: 409, error: 'That workout changed. Reload and choose it again.' };
      }
      if (hasPrismaErrorCode(error, 'P2002')) {
        const duplicate = await findDuplicate();
        return duplicate ?? { ok: false, status: 409, error: 'This ride has already been saved.' };
      }
      throw error;
    }
  }
}

async function claimStartedWorkout(transaction: ActivityImportTransaction, userId: number, workout: WorkoutCandidate, day: string) {
  const claim = await transaction.session.updateMany({
    where: {
      id: workout.id, athleteId: userId, source: STARTED_WORKOUT_SOURCE,
      status: 'planned', date: null,
      ...(workout.updatedAt ? { updatedAt: workout.updatedAt } : {}),
      activity: { is: null }, rideWorkoutLink: { is: null },
    },
    data: { status: 'completed', date: new Date(`${day}T00:00:00.000Z`) },
  });
  return claim.count === 1;
}

function telemetrySegments(points: ActivitySeriesPoint[], durationSec: number, zoneFor: (point: ActivitySeriesPoint) => number | null) {
  const zoneDistributionSec = [0, 0, 0, 0, 0];
  const segments: Array<{ key: string; zone: number; durationSec: number; label: string; color: string; tint: string }> = [];
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const zone = zoneFor(point);
    if (zone === null) continue;
    const next = points[index + 1]?.elapsedSec ?? durationSec;
    const seconds = Math.max(0, Math.min(15, next - point.elapsedSec));
    if (!seconds) continue;
    zoneDistributionSec[zone - 1] += seconds;
    const previous = segments.at(-1);
    if (previous?.zone === zone) previous.durationSec += seconds;
    else {
      const meta = getTempoZoneMeta(zone);
      segments.push({ key: `zone-${zone}-${segments.length}`, zone, durationSec: seconds, label: `${meta.label} ${meta.name}`, color: meta.solid, tint: meta.tint });
    }
  }
  return { zoneDistributionSec, segments };
}

function summarizeTelemetry(points: ActivitySeriesPoint[], durationSec: number, heartRateMax: number | null) {
  const ranges = calculateOlympiatoppenHeartRateZones(heartRateMax);
  return telemetrySegments(points, durationSec, (point) => {
    const hr = point.heartRateBpm;
    if (!ranges || hr == null) return null;
    return ([1, 2, 3, 4, 5] as const).find((candidate) => hr >= ranges[candidate].low && hr <= ranges[candidate].high)
      ?? (hr < ranges[1].low ? 1 : 5);
  });
}

/**
 * Every checkpoint of one Ride recording shares its start instant, so an older or
 * partial copy resolves to the activity already saved instead of creating another.
 */
function createImportFingerprint(value: ActivityImportInput) {
  // Keep the fingerprint used by existing ride receipts.
  return createHash('sha256').update(JSON.stringify({ recorder: value.recorder, sport: 'BIKING', startedAt: value.startedAt })).digest('hex');
}

function recordValue(value: unknown) {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function numberValue(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function optionalBoundedNumber(value: unknown, min: number, max: number): number | null | 'invalid' {
  if (value === null || value === undefined) return null;
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : 'invalid';
}

function hasPrismaErrorCode(error: unknown, code: string) {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === code);
}

export const activityImportService = createActivityImportService();

async function deleteActivityInTransaction(
  transaction: ActivityImportTransaction,
  userId: number,
  activityId: number,
) {
  const activity = await transaction.activity.findFirst({
    where: { id: activityId, athleteId: userId, session: { athleteId: userId } },
    select: {
      sessionId: true,
      session: { select: { athleteId: true } },
      workoutLinks: {
        where: { session: { athleteId: userId } },
        select: { sessionId: true },
      },
    },
  });
  if (!activity || recordValue(activity.session).athleteId !== userId) {
    return { ok: false as const, status: 404 as const, error: 'Activity not found.' };
  }

  // The primary session is removed with its result. Additional started copies can be ridden again.
  await transaction.session.delete({ where: { id: numberValue(activity.sessionId), athleteId: userId } });
  const links = Array.isArray(activity.workoutLinks) ? activity.workoutLinks : [];
  if (links.length) {
    const linked = { id: { in: links.map(({ sessionId }) => sessionId) }, athleteId: userId };
    await transaction.session.updateMany({
      where: { ...linked, source: STARTED_WORKOUT_SOURCE },
      data: { status: 'planned', date: null },
    });
    await transaction.session.deleteMany({
      where: { ...linked, source: { not: STARTED_WORKOUT_SOURCE }, date: { not: null } },
    });
  }
  return { ok: true as const, deletedSession: true };
}
