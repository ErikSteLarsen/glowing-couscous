import { prisma } from './prisma.ts';
import { parseActivityTelemetry } from './activity-metrics.ts';
import { describeRideDistance } from './ride/distance-model.ts';
import { readRideExecution } from './ride/ride-execution.ts';
import { activityTcxFilename, buildActivityTcx } from './tcx-writer.ts';
import {
  buildStravaPostDraft,
  createStravaUploadClient,
  effortsFromRide,
  statsFromPoints,
  stravaActivityUrl,
  StravaUploadError,
  validateStravaPostText,
  type StravaPostBlock,
  type StravaPostDraft,
} from './strava-post.ts';
import { stravaApiBase, stravaService, StravaProviderError, type StravaWriteAccess } from './strava-service.ts';

/** A stale claim (a crashed request) can be taken over after this long. */
const POST_CLAIM_MS = 90_000;

export type StravaPostAvailability = 'ready' | 'posted' | 'from-strava' | 'no-data';

export type StravaPostView = {
  activityId: number;
  availability: StravaPostAvailability;
  posted: { activityId: string; url: string } | null;
  /** An upload Strava had not finished processing; posting again checks it instead of uploading twice. */
  processing: boolean;
  /** Recorded samples exist, so a .tcx file can be downloaded. */
  hasSamples: boolean;
  access: StravaWriteAccess;
  draft: StravaPostDraft;
  /** Rides recorded on a route: the distance and climbing the TCX carries, and how they were worked out. */
  route: { distanceMeters: number; elevationGainMeters: number | null; label: string } | null;
};

export type StravaPostResult =
  | { ok: true; activityId: string; url: string; duplicate: boolean }
  | { ok: false; status: 202 | 400 | 404 | 409 | 422 | 502; error: string; reason?: 'needs-scope' | 'not-connected' | 'processing' };

type StravaPostDatabase = typeof prisma;

async function loadActivity(db: StravaPostDatabase, userId: number, activityId: number) {
  if (!Number.isSafeInteger(activityId) || activityId <= 0) return null;
  return db.activity.findFirst({
    where: { id: activityId, athleteId: userId },
    include: {
      workoutLinks: { select: { sessionId: true } },
      session: { include: { blocks: { orderBy: { sortOrder: 'asc' } } } },
    },
  });
}

type LoadedActivity = NonNullable<Awaited<ReturnType<typeof loadActivity>>>;

function postAvailability({ fromStrava, posted, hasSamples }: { fromStrava: boolean; posted: boolean; hasSamples: boolean }): StravaPostAvailability {
  if (fromStrava) return 'from-strava';
  if (posted) return 'posted';
  return hasSamples ? 'ready' : 'no-data';
}

function prepare(activity: LoadedActivity) {
  const telemetry = parseActivityTelemetry(activity.telemetryJson);
  const points = telemetry?.points ?? [];
  const blocks = activity.session.blocks;
  // A ride is named by what it held; a matched file import posts as the planned workout, not "Morning Ride".
  const title = (activity.recordedWith === 'ride' ? activity.importTitle?.trim() : '') || activity.session.title?.trim() || 'TempoBuilder activity';
  const stats = statsFromPoints(points, activity.durationSec, activity.tss);
  const postBlocks: StravaPostBlock[] = blocks.map((block) => ({ kind: block.kind, zone: block.zone, durationSec: block.durationSec, reps: block.reps, skipped: block.skipped }));
  const recordedRide = activity.recordedWith === 'ride'
    ? {
        execution: readRideExecution(activity.rideExecutionJson, activity.durationSec),
        points,
        countedDone: new Set([activity.sessionId, ...activity.workoutLinks.map(({ sessionId }) => sessionId)]),
      }
    : undefined;
  const draft = buildStravaPostDraft({
    title,
    stats,
    blocks: postBlocks,
    recordedRide,
    efforts: recordedRide ? null : effortsFromRide({ points, durationSec: activity.durationSec, laps: telemetry?.laps, blocks: postBlocks }),
  });
  const startedAt = activity.startedAt ?? new Date(activity.completedAt.getTime() - activity.durationSec * 1000);
  const fromStrava = activity.externalSource === 'STRAVA' || activity.metricsSource === 'strava-import';
  const hasSamples = points.length >= 2;
  const availability = postAvailability({ fromStrava, posted: Boolean(activity.stravaPostActivityId), hasSamples });
  const laps = recordedRide?.execution?.segments.flatMap((segment) => {
    const spans = segment.kind === 'free' ? [segment] : segment.blocks;
    return spans.map(({ startSec, endSec }) => ({ startSec, endSec, timerSec: endSec - startSec, origin: 'device' as const }));
  }) ?? telemetry?.laps;
  return { telemetry, points, title, draft, startedAt, availability, hasSamples, laps };
}

function tcxFor(activity: LoadedActivity, prepared: ReturnType<typeof prepare>) {
  return {
    filename: activityTcxFilename(prepared.title, prepared.startedAt),
    xml: buildActivityTcx({
      sport: activity.session.sport,
      title: prepared.title,
      startedAt: prepared.startedAt,
      durationSec: activity.durationSec,
      distanceMeters: activity.distanceMeters ?? prepared.telemetry?.distanceMeters ?? null,
      points: prepared.points,
      laps: prepared.laps,
    }),
  };
}

function routeFor(activity: LoadedActivity, prepared: ReturnType<typeof prepare>): StravaPostView['route'] {
  const model = prepared.telemetry?.distanceModel;
  const distanceMeters = activity.distanceMeters ?? prepared.telemetry?.distanceMeters ?? null;
  if (!model || distanceMeters === null || distanceMeters <= 0) return null;
  const elevation = activity.elevationGainMeters ?? prepared.telemetry?.elevationGainMeters ?? null;
  return { distanceMeters, elevationGainMeters: elevation === null ? null : Math.round(Number(elevation)), label: describeRideDistance(model) };
}

async function releaseClaim(db: StravaPostDatabase, activityId: number, data: { stravaPostUploadId?: string | null } = {}) {
  await db.activity.update({ where: { id: activityId }, data: { stravaPostStartedAt: null, ...data } });
}

export function createStravaPostService({
  db = prisma,
  strava = stravaService,
}: { db?: StravaPostDatabase; strava?: Pick<typeof stravaService, 'writeAccessForUser' | 'writeTokenForUser'> } = {}) {
  return {
    async loadForUser(userId: number, activityId: number): Promise<StravaPostView | null> {
      const activity = await loadActivity(db, userId, activityId);
      if (!activity) return null;
      const prepared = prepare(activity);
      const access = prepared.availability === 'ready' ? await strava.writeAccessForUser(userId) : { state: 'ready' as const };
      return {
        activityId: activity.id,
        availability: prepared.availability,
        posted: activity.stravaPostActivityId ? { activityId: activity.stravaPostActivityId, url: stravaActivityUrl(activity.stravaPostActivityId) } : null,
        processing: Boolean(activity.stravaPostUploadId) && !activity.stravaPostActivityId,
        hasSamples: prepared.hasSamples,
        access,
        draft: prepared.draft,
        route: routeFor(activity, prepared),
      };
    },

    /** The recorded data as a TCX file, for any saved activity with samples. */
    async tcxForUser(userId: number, activityId: number) {
      const activity = await loadActivity(db, userId, activityId);
      if (!activity) return null;
      const prepared = prepare(activity);
      return prepared.hasSamples ? tcxFor(activity, prepared) : null;
    },

    async postForUser(userId: number, activityId: number, input: unknown): Promise<StravaPostResult> {
      const text = validateStravaPostText(input);
      if (!text.ok) return { ok: false, status: 400, error: text.error };
      const activity = await loadActivity(db, userId, activityId);
      if (!activity) return { ok: false, status: 404, error: 'Activity not found.' };
      if (activity.stravaPostActivityId) {
        return { ok: true, activityId: activity.stravaPostActivityId, url: stravaActivityUrl(activity.stravaPostActivityId), duplicate: false };
      }
      const prepared = prepare(activity);
      if (prepared.availability === 'from-strava') return { ok: false, status: 409, error: 'This activity came from Strava, so it’s already there.' };
      if (prepared.availability === 'no-data') return { ok: false, status: 422, error: 'This activity has no recorded data to post.' };
      const access = await strava.writeAccessForUser(userId);
      if (access.state === 'not-connected') return { ok: false, status: 409, reason: 'not-connected', error: 'Connect Strava to post this activity.' };
      if (access.state === 'needs-scope') return { ok: false, status: 409, reason: 'needs-scope', error: 'Reconnect Strava to allow posting.' };

      const now = new Date();
      const claim = await db.activity.updateMany({
        where: {
          id: activity.id,
          athleteId: userId,
          stravaPostActivityId: null,
          stravaPostUploadId: activity.stravaPostUploadId,
          OR: [{ stravaPostStartedAt: null }, { stravaPostStartedAt: { lt: new Date(now.getTime() - POST_CLAIM_MS) } }],
        },
        data: { stravaPostStartedAt: now },
      });
      if (claim.count === 0) return { ok: false, status: 409, error: 'TempoBuilder is already posting this activity. Wait a moment, then reload the page.' };

      try {
        const token = await strava.writeTokenForUser(userId);
        const client = createStravaUploadClient({ baseUrl: stravaApiBase() });
        let outcome = activity.stravaPostUploadId
          ? await client.waitForActivity(token, activity.stravaPostUploadId)
          : null;
        if (!outcome) {
          const tcx = tcxFor(activity, prepared);
          outcome = await client.submit(token, {
            file: tcx.xml,
            filename: tcx.filename,
            name: text.name,
            description: text.description,
            externalId: `tempo-activity-${activity.id}`,
          });
          if (outcome.status === 'processing') {
            await db.activity.update({ where: { id: activity.id }, data: { stravaPostUploadId: outcome.uploadId } });
            outcome = await client.waitForActivity(token, outcome.uploadId);
          }
        }
        if (outcome.status === 'posted' || outcome.status === 'duplicate') {
          await db.activity.update({
            where: { id: activity.id },
            data: { stravaPostActivityId: outcome.activityId, stravaPostedAt: new Date(), stravaPostStartedAt: null, stravaPostUploadId: null },
          });
          return { ok: true, activityId: outcome.activityId, url: stravaActivityUrl(outcome.activityId), duplicate: outcome.status === 'duplicate' };
        }
        if (outcome.status === 'processing') {
          await releaseClaim(db, activity.id);
          return { ok: false, status: 202, reason: 'processing', error: 'Strava is still processing the upload. Check again in a minute.' };
        }
        await releaseClaim(db, activity.id, { stravaPostUploadId: null });
        return { ok: false, status: 422, error: outcome.error };
      } catch (error) {
        await releaseClaim(db, activity.id);
        if (error instanceof StravaUploadError && error.reconnect) return { ok: false, status: 409, reason: 'needs-scope', error: error.message };
        if (error instanceof StravaUploadError || error instanceof StravaProviderError) return { ok: false, status: 502, error: error.message };
        return { ok: false, status: 502, error: 'Could not post to Strava. Try again.' };
      }
    },
  };
}

export const stravaPostService = createStravaPostService();
