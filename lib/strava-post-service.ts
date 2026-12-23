import { activityDisplayTitle } from './activity-review.ts';
import { prisma } from './prisma.ts';
import { parseActivityTelemetry } from './activity-metrics.ts';
import { describeRideDistance } from './ride/distance-model.ts';
import { readRideExecution } from './ride/ride-execution.ts';
import { activityTcxFilename, buildActivityTcx } from './tcx-writer.ts';
import {
  buildStravaPostDraft,
  createStravaUploadClient,
  statsFromPoints,
  stravaActivityUrl,
  StravaUploadError,
  validateStravaPostText,
  type StravaPostDraft,
} from './strava-post.ts';
import { stravaApiBase, stravaService, StravaProviderError, StravaRevokedError, type StravaWriteAccess } from './strava-service.ts';

/** A stale claim (a crashed request) can be taken over after this long. */
const POST_CLAIM_MS = 90_000;

export type StravaPostAvailability = 'ready' | 'posted' | 'no-data';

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

async function loadActivity(db: typeof prisma, userId: number, activityId: number) {
  if (!Number.isSafeInteger(activityId) || activityId <= 0) return null;
  return db.activity.findFirst({
    where: { id: activityId, athleteId: userId, session: { athleteId: userId } },
    include: {
      session: { select: { title: true } },
    },
  });
}

type LoadedActivity = NonNullable<Awaited<ReturnType<typeof loadActivity>>>;

function prepare(activity: LoadedActivity) {
  const telemetry = parseActivityTelemetry(activity.telemetryJson);
  const points = telemetry?.points ?? [];
  const execution = readRideExecution(activity.rideExecutionJson, activity.durationSec);
  const title = activityDisplayTitle(activity, execution, activity.session.title.trim() || 'Indoor ride');
  const draft = buildStravaPostDraft({
    title,
    stats: statsFromPoints(points, activity.durationSec, activity.tss),
    recordedRide: { execution, points },
  });
  const startedAt = activity.startedAt ?? new Date(activity.completedAt.getTime() - activity.durationSec * 1000);
  const hasSamples = points.length >= 2;
  const availability: StravaPostAvailability = activity.stravaPostActivityId ? 'posted' : hasSamples ? 'ready' : 'no-data';
  const laps = execution?.segments.flatMap((segment) => {
    const spans = segment.kind === 'free' ? [segment] : segment.blocks;
    return spans.map(({ startSec, endSec }) => ({ startSec, endSec, timerSec: endSec - startSec, origin: 'device' as const }));
  }) ?? telemetry?.laps;
  return { telemetry, points, title, draft, startedAt, availability, hasSamples, laps };
}

function tcxFor(activity: LoadedActivity, prepared: ReturnType<typeof prepare>) {
  return {
    filename: activityTcxFilename(prepared.title, prepared.startedAt),
    xml: buildActivityTcx({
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

export function createStravaPostService({
  db = prisma,
  connection = stravaService,
}: {
  db?: typeof prisma;
  connection?: Pick<typeof stravaService, 'writeAccessForUser' | 'writeTokenForUser'>;
} = {}) {
  return {
    async loadForUser(userId: number, activityId: number): Promise<StravaPostView | null> {
      const activity = await loadActivity(db, userId, activityId);
      if (!activity) return null;
      const prepared = prepare(activity);
      const access = prepared.availability === 'ready' ? await connection.writeAccessForUser(userId) : { state: 'ready' as const };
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

    /** The recorded data as a TCX file, for a saved ride with samples. */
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
      if (prepared.availability === 'no-data') return { ok: false, status: 422, error: 'This activity has no recorded data to post.' };
      const access = await connection.writeAccessForUser(userId);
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
      if (claim.count === 0) return { ok: false, status: 409, error: 'Tempo is already posting this activity. Wait a moment, then reload the page.' };

      // Disconnect clears the claim. A late response must never restore its IDs.
      const ownedClaim = { id: activity.id, athleteId: userId, stravaPostStartedAt: now };
      const releaseClaim = (data: { stravaPostUploadId?: null } = {}) =>
        db.activity.updateMany({ where: ownedClaim, data: { stravaPostStartedAt: null, ...data } });
      const interrupted = { ok: false, status: 409, error: 'Posting stopped. Reload the ride to check its status.' } as const;

      try {
        const token = await connection.writeTokenForUser(userId);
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
            const saved = await db.activity.updateMany({ where: ownedClaim, data: { stravaPostUploadId: outcome.uploadId } });
            if (!saved.count) return interrupted;
            outcome = await client.waitForActivity(token, outcome.uploadId);
          }
        }
        if (outcome.status === 'posted' || outcome.status === 'duplicate') {
          const saved = await db.activity.updateMany({
            where: ownedClaim,
            data: { stravaPostActivityId: outcome.activityId, stravaPostedAt: new Date(), stravaPostStartedAt: null, stravaPostUploadId: null },
          });
          if (!saved.count) return interrupted;
          return { ok: true, activityId: outcome.activityId, url: stravaActivityUrl(outcome.activityId), duplicate: outcome.status === 'duplicate' };
        }
        if (outcome.status === 'processing') {
          await releaseClaim();
          return { ok: false, status: 202, reason: 'processing', error: 'Strava is still processing the upload. Check again in a minute.' };
        }
        await releaseClaim({ stravaPostUploadId: null });
        return { ok: false, status: 422, error: outcome.error };
      } catch (error) {
        await releaseClaim();
        if (error instanceof StravaRevokedError) return { ok: false, status: 409, reason: 'not-connected', error: error.message };
        if (error instanceof StravaUploadError && error.reconnect) return { ok: false, status: 409, reason: 'needs-scope', error: error.message };
        if (error instanceof StravaUploadError || error instanceof StravaProviderError) return { ok: false, status: 502, error: error.message };
        return { ok: false, status: 502, error: 'Could not post to Strava. Try again.' };
      }
    },
  };
}

export const stravaPostService = createStravaPostService();
