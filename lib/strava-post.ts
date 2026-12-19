import type { ActivitySeriesPoint } from './activity-series.ts';
import { normalizedPowerFrom } from './measured-power-load.ts';
import { MAX_RECORDED_RIDE_TITLE, rideWorkoutResults, type RiddenBlock, type RideExecution } from './ride/ride-execution.ts';
import { nextSetupStep, setupPath } from './ride/setup-steps.ts';

/** Strava limits are generous; keep posts short and inside what TempoBuilder can show in the preview. */
export const STRAVA_POST_TITLE_MAX = MAX_RECORDED_RIDE_TITLE;
export const STRAVA_POST_DESCRIPTION_MAX = 1000;


export type StravaPostStats = {
  durationSec: number;
  averagePowerWatts: number | null;
  normalizedPowerWatts: number | null;
  averageHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  tss: number | null;
};


export type StravaPostDraft = { name: string; description: string };

/** Average and 30-second normalized power, and average heart rate, holding each sample until the next (max 15 s). */
export function statsFromPoints(points: ActivitySeriesPoint[], durationSec: number, tss: number | null): StravaPostStats {
  const length = Math.max(0, Math.round(durationSec));
  const power: Array<number | null> = new Array(length).fill(null);
  const heart: Array<number | null> = new Array(length).fill(null);
  const ordered = [...points].sort((left, right) => left.elapsedSec - right.elapsedSec);
  for (let index = 0; index < ordered.length; index += 1) {
    const start = Math.max(0, ordered[index].elapsedSec);
    const end = Math.min(length, ordered[index + 1]?.elapsedSec ?? length, start + 15);
    for (let second = start; second < end; second += 1) {
      power[second] = ordered[index].powerWatts ?? null;
      heart[second] = ordered[index].heartRateBpm ?? null;
    }
  }
  const average = (values: Array<number | null>) => {
    const present = values.filter((value): value is number => value !== null);
    return present.length ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
  };
  const roundOrNull = (value: number | null) => value === null ? null : Math.round(value);
  return {
    durationSec: length,
    averagePowerWatts: roundOrNull(average(power)),
    // NP needs mostly continuous power; across long gaps it would read as a fraction of the real effort.
    normalizedPowerWatts: power.filter((value) => value !== null).length >= length / 2
      ? roundOrNull(normalizedPowerFrom(length, (index) => power[index]))
      : null,
    averageHeartRateBpm: roundOrNull(average(heart)),
    maxHeartRateBpm: ordered.reduce<number | null>((max, point) => point.heartRateBpm == null ? max : Math.max(max ?? 0, point.heartRateBpm), null),
    tss: tss === null ? null : Math.round(tss),
  };
}

function averagePowerBetween(points: ActivitySeriesPoint[], startSec: number, endSec: number) {
  const values = points
    .filter((point) => point.elapsedSec >= startSec && point.elapsedSec < endSec && point.powerWatts != null)
    .map((point) => point.powerWatts as number);
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
}

/** Longer effort lists read as an average and a range. */
const MAX_LISTED_EFFORTS = 10;
/** Beyond this many workouts, their efforts share one line. */
const MAX_EFFORT_LINES = 3;

/** The workouts worth naming, in ride order: those counted as done, or whatever was ridden when none was. */
function postedWorkouts(execution: RideExecution) {
  const results = rideWorkoutResults(execution);
  const done = results.filter(({ counted }) => counted);
  return (done.length ? done : results).map(({ sessionId, title }) => ({
    title: title.trim() || 'Workout',
    efforts: execution.segments.flatMap((segment) => segment.kind === 'workout' && segment.sessionId === sessionId
      ? segment.blocks.filter(({ step }) => step?.kind === 'work') : []),
  }));
}

/** "259, 259, 257 W", or "305 W avg over 12 efforts (290–318 W)" for a long set. */
function effortPower(efforts: RiddenBlock[], points: ActivitySeriesPoint[]) {
  const measured = efforts.flatMap(({ startSec, endSec }) => {
    const watts = averagePowerBetween(points, startSec, endSec);
    return watts === null ? [] : [{ watts, seconds: endSec - startSec }];
  });
  if (!measured.length) return null;
  const watts = measured.map((effort) => effort.watts);
  if (watts.length <= MAX_LISTED_EFFORTS) return `${watts.join(', ')} W`;
  const seconds = measured.reduce((sum, effort) => sum + effort.seconds, 0);
  const average = Math.round(measured.reduce((sum, effort) => sum + effort.watts * effort.seconds, 0) / seconds);
  const low = Math.min(...watts);
  const high = Math.max(...watts);
  return `${average} W avg over ${watts.length} efforts${low < high ? ` (${low}–${high} W)` : ''}`;
}

type RecordedRide = { execution: RideExecution | null; points: ActivitySeriesPoint[] };

/**
 * The workout titles, then the hard efforts as ridden, then average power, NP and TSS, then heart rate.
 * Lines without data are left out.
 */
function formatPostDescription(stats: StravaPostStats, { execution, points }: RecordedRide) {
  const workouts = execution ? postedWorkouts(execution) : [];
  const work = workouts.map(({ title }) => title).join(' + ');
  const separate = workouts.length > 1 && workouts.length <= MAX_EFFORT_LINES;
  const effortLines = (separate ? workouts.map(({ efforts }) => efforts) : [workouts.flatMap(({ efforts }) => efforts)])
    .flatMap((efforts, index) => {
      const power = effortPower(efforts, points);
      return power ? [`Effort power ${separate ? `${index + 1}: ` : ''}${power}`] : [];
    });
  const load = [
    stats.averagePowerWatts !== null ? `Avg ${stats.averagePowerWatts} W` : null,
    stats.normalizedPowerWatts !== null ? `NP ${stats.normalizedPowerWatts} W` : null,
    stats.tss !== null ? `TSS ${stats.tss}` : null,
  ].filter(Boolean).join(', ');
  const heart = [
    stats.averageHeartRateBpm !== null ? `${stats.averageHeartRateBpm} avg` : null,
    stats.maxHeartRateBpm !== null ? `${stats.maxHeartRateBpm} max` : null,
  ].filter(Boolean).join(', ');
  const statsLines = [...effortLines, load, heart ? `HR ${heart}` : null].filter(Boolean).join('\n');
  const workLimit = STRAVA_POST_DESCRIPTION_MAX - statsLines.length - Number(Boolean(statsLines));
  const workLine = work.length > workLimit ? `${work.slice(0, workLimit - 1)}…` : work;
  return [workLine, statsLines].filter(Boolean).join('\n');
}

export function buildStravaPostDraft(input: {
  title: string;
  stats: StravaPostStats;
  recordedRide: RecordedRide;
}): StravaPostDraft {
  return {
    name: input.title.trim().slice(0, STRAVA_POST_TITLE_MAX) || 'TempoBuilder ride',
    description: formatPostDescription(input.stats, input.recordedRide),
  };
}

export function validateStravaPostText(input: unknown): { ok: true; name: string; description: string } | { ok: false; error: string } {
  const value = input && typeof input === 'object' ? input as Record<string, unknown> : {};
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  const description = typeof value.description === 'string' ? value.description.replace(/\r\n/g, '\n').trim() : '';
  if (!name) return { ok: false, error: 'Add a title for the Strava post.' };
  if (name.length > STRAVA_POST_TITLE_MAX) return { ok: false, error: `Keep the title to ${STRAVA_POST_TITLE_MAX} characters.` };
  if (description.length > STRAVA_POST_DESCRIPTION_MAX) return { ok: false, error: `Keep the description to ${STRAVA_POST_DESCRIPTION_MAX} characters.` };
  return { ok: true, name, description };
}

/** Strava returns granted scopes space- or comma-separated. */
function parseStravaScopes(scopes: string | null | undefined) {
  return (scopes ?? '').split(/[\s,]+/).filter(Boolean);
}

export function hasStravaWriteScope(scopes: string | null | undefined) {
  return parseStravaScopes(scopes).includes('activity:write');
}

/** Permission to upload the rides you choose to post. */
export const STRAVA_REQUESTED_SCOPES = 'activity:write';

export function stravaActivityUrl(activityId: string) {
  return `https://www.strava.com/activities/${activityId}`;
}

/** Store a setup return key or an allowlisted ride-review path in the OAuth cookie. */
export function safeStravaOAuthReturn(value: string | null | undefined) {
  return value === 'setup' ? value : safeStravaReturnPath(value);
}

export function stravaOAuthDestination(returnTo: string | null, result: string) {
  if (returnTo === 'setup') return setupPath(result.startsWith('connected') ? nextSetupStep('strava') : 'strava');
  return safeStravaReturnPath(returnTo) ?? '/settings#connections';
}

/** Return to the saved ride review that started OAuth. */
export function safeStravaReturnPath(value: string | null | undefined) {
  if (!value || value.length > 300) return null;
  if (!/^\/athlete\/session\/[1-9]\d*(?:\?[A-Za-z0-9_\-:%=&.]*)?$/.test(value) || value.includes('//') || value.includes('..')) return null;
  return value;
}

// ── Upload client ────────────────────────────────────────────────────────────

export type StravaUploadOutcome =
  | { status: 'posted'; activityId: string }
  | { status: 'duplicate'; activityId: string }
  | { status: 'processing'; uploadId: string }
  | { status: 'failed'; error: string };

export class StravaUploadError extends Error {
  readonly status: number;
  readonly reconnect: boolean;
  constructor(message: string, status: number, reconnect = false) {
    super(message);
    this.status = status;
    this.reconnect = reconnect;
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type StravaUploadClientOptions = {
  baseUrl: string;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  /** Strava asks for at least one second between polls. */
  pollIntervalMs?: number;
  maxPolls?: number;
  pollBudgetMs?: number;
};

type UploadRecord = { id?: unknown; id_str?: unknown; error?: unknown; status?: unknown; activity_id?: unknown };

function idString(value: unknown, fallback?: unknown) {
  if (typeof value === 'string' && /^\d{1,20}$/.test(value)) return value;
  if (typeof fallback === 'number' && Number.isSafeInteger(fallback) && fallback > 0) return String(fallback);
  if (typeof fallback === 'string' && /^\d{1,20}$/.test(fallback)) return fallback;
  return null;
}

/** "… duplicate of activity 123" or "duplicate of <a href='/activities/123'>…</a>". */
export function duplicateActivityId(error: string) {
  const match = error.match(/duplicate of\D{0,80}?(\d{1,20})/i);
  return match ? match[1] : null;
}

function stripHtml(value: string) {
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

/** Turns one upload status record into an outcome; `null` while Strava is still processing. */
function interpretUpload(record: UploadRecord): StravaUploadOutcome | null {
  const error = typeof record.error === 'string' && record.error.trim() ? record.error : null;
  if (error) {
    const duplicate = duplicateActivityId(error);
    if (duplicate) return { status: 'duplicate', activityId: duplicate };
    const reason = stripHtml(error).slice(0, 200);
    return { status: 'failed', error: reason ? `Strava couldn’t use this activity: ${reason}` : 'Strava couldn’t use this activity.' };
  }
  const activityId = idString(undefined, record.activity_id);
  if (activityId) return { status: 'posted', activityId };
  if (typeof record.status === 'string' && /deleted/i.test(record.status)) {
    return { status: 'failed', error: 'The activity was deleted on Strava.' };
  }
  return null;
}

async function readUploadResponse(response: Response): Promise<UploadRecord> {
  let body: unknown = null;
  try { body = await response.json(); } catch { body = null; }
  if (response.ok) return body && typeof body === 'object' ? body as UploadRecord : {};
  if (response.status === 401 || response.status === 403) {
    throw new StravaUploadError('Strava didn’t allow TempoBuilder to post. Reconnect Strava and allow uploads.', response.status, true);
  }
  if (response.status === 429) throw new StravaUploadError('Strava is busy. Try again in a few minutes.', 429);
  // A 400 from /uploads still carries the processing error (for example a duplicate).
  if (response.status === 400 && body && typeof body === 'object' && typeof (body as UploadRecord).error === 'string') return body as UploadRecord;
  throw new StravaUploadError('Strava isn’t responding right now. Try again later.', response.status);
}

export function createStravaUploadClient(options: StravaUploadClientOptions) {
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const pollIntervalMs = Math.max(1000, options.pollIntervalMs ?? 1500);
  const maxPolls = options.maxPolls ?? 8;
  const pollBudgetMs = options.pollBudgetMs ?? 15_000;
  const base = options.baseUrl.replace(/\/+$/, '');

  return {
    /** POST /uploads; resolves to an outcome or, while processing, the upload id. */
    async submit(token: string, input: { file: string; filename: string; name: string; description: string; externalId: string }): Promise<StravaUploadOutcome> {
      const form = new FormData();
      form.set('file', new Blob([input.file], { type: 'application/vnd.garmin.tcx+xml' }), input.filename);
      form.set('data_type', 'tcx');
      form.set('name', input.name);
      form.set('description', input.description);
      form.set('external_id', input.externalId);
      const record = await readUploadResponse(await doFetch(`${base}/uploads`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: form,
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
      }));
      const outcome = interpretUpload(record);
      if (outcome) return outcome;
      const uploadId = idString(record.id_str, record.id);
      if (!uploadId) throw new StravaUploadError('Strava didn’t respond as expected. Try again in a moment.', 502);
      return { status: 'processing', uploadId };
    },

    /** GET /uploads/{id} until an activity id or an error appears, or the poll budget runs out. */
    async waitForActivity(token: string, uploadId: string): Promise<StravaUploadOutcome> {
      const deadline = performance.now() + pollBudgetMs;
      const signal = AbortSignal.timeout(pollBudgetMs);
      try {
        for (let attempt = 0; attempt < maxPolls && deadline - performance.now() >= pollIntervalMs; attempt += 1) {
          await sleep(pollIntervalMs);
          if (signal.aborted) break;
          const record = await readUploadResponse(await doFetch(`${base}/uploads/${encodeURIComponent(uploadId)}`, {
            headers: { authorization: `Bearer ${token}` },
            cache: 'no-store',
            signal,
          }));
          if (signal.aborted) break;
          const outcome = interpretUpload(record);
          if (outcome) return outcome;
        }
      } catch (error) {
        if (!signal.aborted) throw error;
      }
      return { status: 'processing', uploadId };
    },
  };
}
