import type { ActivitySeriesPoint } from './activity-series.ts';
import { normalizedPowerFrom } from './measured-power-load.ts';
import { MAX_RECORDED_RIDE_TITLE, rideWorkoutResults, type RideExecution } from './ride/ride-execution.ts';

/** Strava limits are generous; keep posts short and inside what TempoBuilder can show in the preview. */
export const STRAVA_POST_TITLE_MAX = MAX_RECORDED_RIDE_TITLE;
export const STRAVA_POST_DESCRIPTION_MAX = 1000;

export type StravaPostBlock = { kind: string; zone: number; durationSec: number; reps: number | null; skipped?: boolean };

export type StravaPostStats = {
  durationSec: number;
  averagePowerWatts: number | null;
  normalizedPowerWatts: number | null;
  averageHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  tss: number | null;
};

/** One hard block as ridden: its planned length and the average power actually held. */
export type StravaPostEffort = { durationSec: number; averagePowerWatts: number };

export type StravaPostDraft = { name: string; description: string };

/** "4 min", "30 s", "3:30", "90 min", "1:05:30". */
function formatPostDuration(durationSec: number) {
  const total = Math.max(0, Math.round(durationSec));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (total < 60) return `${total} s`;
  if (seconds === 0) return `${total / 60} min`;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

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

const isHardBlock = (block: StravaPostBlock) => block.kind !== 'pause' && block.kind !== 'warmup' && block.kind !== 'cooldown' && block.kind !== 'recovery' && block.zone >= 3;

/**
 * Average power for each hard block as ridden. Uses the recorded laps when they line up one-to-one with
 * the plan (a TempoBuilder ride recording without skips), otherwise the plan's timing when the ride lasted as
 * long as the plan. Returns null when neither is trustworthy, so the post never states a made-up number.
 */
export function effortsFromRide(input: { points: ActivitySeriesPoint[]; durationSec: number; laps?: { startSec: number; endSec: number }[]; blocks: StravaPostBlock[] }): StravaPostEffort[] | null {
  const planned = input.blocks
    .filter((block) => !block.skipped && block.durationSec > 0)
    .flatMap((block) => Array.from({ length: Math.max(1, block.reps ?? 1) }, () => block));
  if (!planned.some(isHardBlock)) return null;
  let windows: { startSec: number; endSec: number }[] | null = null;
  if (input.laps && input.laps.length === planned.length) {
    windows = input.laps;
  } else if (!input.laps?.length) {
    const plannedSec = planned.reduce((sum, block) => sum + block.durationSec, 0);
    if (Math.abs(plannedSec - input.durationSec) <= Math.max(30, plannedSec * 0.03)) {
      let start = 0;
      windows = planned.map((block) => ({ startSec: start, endSec: (start += block.durationSec) }));
    }
  }
  if (!windows) return null;
  const efforts: StravaPostEffort[] = [];
  for (const [index, block] of planned.entries()) {
    if (!isHardBlock(block)) continue;
    const watts = averagePowerBetween(input.points, windows[index].startSec, windows[index].endSec);
    if (watts === null) return null;
    efforts.push({ durationSec: block.durationSec, averagePowerWatts: watts });
  }
  return efforts;
}

function listEfforts(efforts: Array<{ durationSec: number; watts: number | null }>) {
  if (efforts.length === 0) return null;
  const more = efforts.length > 10 ? ', …' : '';
  const shown = efforts.slice(0, 10);
  const length = formatPostDuration(efforts[0].durationSec);
  if (efforts.every((effort) => effort.durationSec === efforts[0].durationSec)) {
    const count = efforts.length === 1 ? length : `${efforts.length} × ${length}`;
    return shown[0].watts === null ? count : `${count}: ${shown.map((effort) => effort.watts).join(', ')}${more} W`;
  }
  return shown.map((effort) => effort.watts === null
    ? formatPostDuration(effort.durationSec)
    : `${formatPostDuration(effort.durationSec)}: ${effort.watts} W`).join(', ') + more;
}

/** "4 × 4 min: 301, 300, 301, 300 W" when the efforts share a length, otherwise "8 min: 320 W, 5 min: 301 W". */
export function formatEffortLine(efforts: StravaPostEffort[]) {
  return listEfforts(efforts.map((effort) => ({ durationSec: effort.durationSec, watts: effort.averagePowerWatts })));
}

/** The planned hard blocks without power, e.g. "4 × 4 min", for when the ride can't be matched to the plan. */
function plannedEffortLine(blocks: StravaPostBlock[]) {
  const hard = blocks
    .filter((block) => !block.skipped && block.durationSec > 0 && isHardBlock(block))
    .flatMap((block) => Array.from({ length: Math.max(1, block.reps ?? 1) }, () => ({ durationSec: block.durationSec, watts: null })));
  return listEfforts(hard);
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
  }).join(' · ');
}

/**
 * The description, in decreasing importance: the hard efforts as ridden, then average power,
 * NP and TSS, then heart rate. Lines without data are left out.
 */
function formatPostDescription(input: { stats: StravaPostStats; efforts: StravaPostEffort[] | null; blocks: StravaPostBlock[]; recordedRide?: { execution: RideExecution | null; points: ActivitySeriesPoint[]; countedDone?: ReadonlySet<number> } }) {
  const { stats } = input;
  const { recordedRide } = input;
  const execution = recordedRide?.execution;
  const work = execution ? recordedWorkDescription(execution, recordedRide?.countedDone) : recordedRide ? null
    : (input.efforts && formatEffortLine(input.efforts)) ?? plannedEffortLine(input.blocks);
  const efforts = execution?.segments.flatMap((segment) => segment.blocks.filter(({ step }) => step?.kind === 'work')) ?? [];
  const watts = recordedRide ? efforts.slice(0, 10).map(({ startSec, endSec }) => averagePowerBetween(recordedRide.points, startSec, endSec)) : [];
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
  blocks: StravaPostBlock[];
  efforts?: StravaPostEffort[] | null;
  recordedRide?: { execution: RideExecution | null; points: ActivitySeriesPoint[]; countedDone?: ReadonlySet<number> };
}): StravaPostDraft {
  return {
    name: input.title.trim().slice(0, STRAVA_POST_TITLE_MAX) || 'TempoBuilder ride',
    description: formatPostDescription({ ...input, efforts: input.efforts ?? null }),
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

/** What TempoBuilder asks for when connecting: read the inbox, and upload activities you choose to post. */
export const STRAVA_REQUESTED_SCOPES = 'activity:read,activity:read_all,activity:write';

export function stravaActivityUrl(activityId: string) {
  return `https://www.strava.com/activities/${activityId}`;
}

/** Only same-origin app paths may be used as a return target after connecting Strava. */
export function safeStravaReturnPath(value: string | null | undefined) {
  if (!value || value.length > 300) return null;
  if (!/^\/athlete\/[A-Za-z0-9/_\-?=&%.]*$/.test(value) || value.includes('//') || value.includes('..')) return null;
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
