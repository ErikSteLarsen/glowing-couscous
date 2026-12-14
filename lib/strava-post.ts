import type { ActivitySeriesPoint } from './activity-series.ts';
import { normalizedPowerFrom } from './measured-power-load.ts';
import { MAX_RECORDED_RIDE_TITLE, rideWorkoutResults, type RideExecution } from './ride/ride-execution.ts';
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

/** Keep visits in ride order. A restarted workout shares its end-of-ride completion. */
function recordedWorkDescription(execution: RideExecution, countedDone?: ReadonlySet<number>) {
  const completion = new Map(rideWorkoutResults(execution).map((result) => [result.sessionId, result]));
  const clock = (seconds: number) => seconds % 60 === 0
    ? String(seconds / 60)
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return execution.segments.map((segment) => {
    const title = segment.kind === 'free' ? 'Free ride' : segment.title.trim() || 'Workout';
    const result = segment.kind === 'workout' ? completion.get(segment.sessionId) : null;
    return `${title} ${clock(segment.startSec)}–${clock(segment.endSec)} min${result?.completionPct == null ? '' : `, ${result.completionPct}%${countedDone?.has(result.sessionId) ? ' (counted as done)' : ''}`}`;
  }).join(' / ');
}

/**
 * The description, in decreasing importance: the hard efforts as ridden, then average power,
 * NP and TSS, then heart rate. Lines without data are left out.
 */
type RecordedRide = { execution: RideExecution | null; points: ActivitySeriesPoint[]; countedDone?: ReadonlySet<number> };

function formatPostDescription(stats: StravaPostStats, { execution, points, countedDone }: RecordedRide) {
  const work = execution ? recordedWorkDescription(execution, countedDone) : null;
  const efforts = execution?.segments.flatMap((segment) => segment.blocks.filter(({ step }) => step?.kind === 'work')) ?? [];
  const watts = efforts.slice(0, 10).map(({ startSec, endSec }) => averagePowerBetween(points, startSec, endSec));
  const effortPower = watts.some((value) => value !== null)
    ? `Effort power ${watts.map((value) => value ?? '—').join(', ')}${efforts.length > watts.length ? ', …' : ''} W`
    : null;
  const load = [
    stats.averagePowerWatts !== null ? `Avg ${stats.averagePowerWatts} W` : null,
    stats.normalizedPowerWatts !== null ? `NP ${stats.normalizedPowerWatts} W` : null,
    stats.tss !== null ? `TSS ${stats.tss}` : null,
  ].filter(Boolean).join(', ');
  const heart = [
    stats.averageHeartRateBpm !== null ? `${stats.averageHeartRateBpm} avg` : null,
    stats.maxHeartRateBpm !== null ? `${stats.maxHeartRateBpm} max` : null,
  ].filter(Boolean).join(', ');
  const statsLines = [effortPower, load, heart ? `HR ${heart}` : null].filter(Boolean).join('\n');
  const workLimit = STRAVA_POST_DESCRIPTION_MAX - statsLines.length - Number(Boolean(statsLines));
  const workLine = work && work.length > workLimit ? `${work.slice(0, workLimit - 1)}…` : work;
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
