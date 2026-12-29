import {
  EMPTY_RIDE_DRAFT_DIGEST,
  RIDE_DRAFT_ACCOUNT_HEADER,
  RIDE_DRAFT_KEEPALIVE_ROWS,
  RIDE_DRAFT_MAX_ROWS,
  draftState,
  draftStructure,
  encodeSamples,
  type RideDraftAck,
  type RideDraftStructure,
  type RideDraftSummary,
  type RideDraftWrite,
  rideDraftDigest,
} from './ride-draft.ts';
import { parseCheckpoint } from './checkpoint-codec.ts';
import type { RideRecording } from './recorder.ts';
import type { RideSessionStatus } from './recording-store.ts';

/**
 * Keeps the server copy of the ride being recorded up to date, so a lost connection, a closed lid or a crashed
 * browser costs at most the last few seconds. It sends each recorded second once: a write every `intervalMs`
 * while riding, at once on pause, block change and finish, and a last write as the page goes away. A write that
 * fails is retried with backoff and continues from what the server confirmed, so an hour offline uploads as soon
 * as the connection returns. One write is in flight at a time; a closing page may add one more, which the server
 * orders by `rev`.
 */

export type RideSyncState =
  /** Nothing to keep online yet. */
  | { kind: 'idle' }
  /** `behindSec`: recorded seconds the server doesn't hold yet. */
  | { kind: 'online'; syncedAtMs: number; behindSec: number }
  /** The server couldn't confirm the sign-in: signed out, or a passing fault. Writes are retried as when offline. */
  | { kind: 'signed-out' }
  /** Writes are failing; they are retried and the device copy keeps the ride meanwhile. */
  | { kind: 'offline'; syncedAtMs: number | null; behindSec: number }
  /**
   * Syncing ended: this page saved or discarded the ride, another tab or device continues it, saved it or discarded
   * it, the page belongs to another account than the one signed in, or the server refused it.
   */
  | { kind: 'stopped'; reason: RideSyncStopReason };

export type RideSyncStopReason =
  | 'saved' | 'discarded' | 'taken-over' | 'saved-elsewhere' | 'discarded-elsewhere' | 'limit' | 'other-account' | 'rejected';

type Options = {
  /** The account this page belongs to; the server refuses writes once another account is signed in. */
  athleteId: number;
  fetcher?: typeof fetch;
  intervalMs?: number;
  now?: () => number;
  newWriterId?: () => string;
  onState?: (state: RideSyncState) => void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
  /** Gives up on a write after this long; the next attempt continues from what the server confirmed. */
  timeoutMs?: number;
};

export const RIDE_SYNC_INTERVAL_MS = 60_000;
/**
 * Seconds unconfirmed before failing writes are worth telling the rider about: clearly longer than an interval, so
 * one lost write that a retry makes good stays quiet.
 */
export const RIDE_SYNC_NOTICE_SEC = 1.5 * (RIDE_SYNC_INTERVAL_MS / 1000);
const MAX_BACKOFF_MS = 60_000;
/** Corrections in a row before the writer backs off as if the write failed; only a server bug gets this far. */
const MAX_RESENDS = 4;

/** Why a refused write ends syncing, or null when it is worth retrying. */
function stopReason(status: number, reason: string | undefined): RideSyncStopReason | null {
  switch (status) {
    case 410: return reason === 'discarded' ? 'discarded-elsewhere' : 'saved-elsewhere';
    case 403:
      if (reason === 'limit') return 'limit';
      if (reason === 'account') return 'other-account';
      return 'rejected';
    case 400:
    case 413: return 'rejected';
    default: return null;
  }
}

export function rideDraftUrl(startedAtMs: number) {
  return `/api/athlete/ride-drafts/${startedAtMs}`;
}

const accountHeaders = (athleteId: number) => ({ [RIDE_DRAFT_ACCOUNT_HEADER]: String(athleteId) });

export function createRideSync({
  athleteId,
  fetcher = (...args) => fetch(...args),
  intervalMs = RIDE_SYNC_INTERVAL_MS,
  now = () => Date.now(),
  newWriterId = () => crypto.randomUUID(),
  onState = () => undefined,
  setTimer = (run, ms) => setTimeout(run, ms),
  clearTimer = (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
  timeoutMs = 20_000,
}: Options) {
  let latest: RideRecording | null = null;
  /** The ride this writer keeps online; a new start instant is a new ride. */
  let rideStart: number | null = null;
  let writerId = newWriterId();
  let rev = 0;
  /** Seconds the server confirmed, or null until it answers for this writer. */
  let acked: number | null = null;
  /** The status and structure the server last confirmed, to know whether they changed since. */
  let ackedStatus: RideRecording['status'] | null = null;
  let ackedStructure: RideDraftStructure | null = null;
  let tookOver = false;
  /** The digest of the first `sec` seconds, extended as the ride goes on. */
  let digestCache = { sec: 0, digest: EMPTY_RIDE_DRAFT_DIGEST };
  let resends = 0;
  let inFlight: Promise<void> | null = null;
  let again = false;
  let timer: unknown = null;
  let lastAttemptAt = -Infinity;
  let failures = 0;
  let syncedAtMs: number | null = null;
  let stopped: RideSyncStopReason | null = null;
  let state: RideSyncState = { kind: 'idle' };
  const waiters = new Set<() => void>();

  const syncable = (recording: RideRecording | null): recording is RideRecording & { startedAtMs: number } =>
    recording !== null && recording.startedAtMs !== null && recording.status !== 'ready' && recording.timerSec > 0;

  const behind = () => (latest ? latest.timerSec - (acked ?? 0) : 0);
  /**
   * The server holds every recorded second, the current status and the current laps and segments. Settings and
   * counters that change without a new second (elapsed time while paused, ERG bias) ride along with the next one.
   */
  const upToDate = () => !syncable(latest) || (acked === latest.timerSec && ackedStatus === latest.status && !structureChanged(latest));

  function publish(next: RideSyncState) {
    state = next;
    onState(next);
    if (next.kind === 'stopped' || upToDate()) {
      for (const resolve of waiters) resolve();
      waiters.clear();
    }
  }

  function schedule(ms: number) {
    if (timer !== null) clearTimer(timer);
    timer = setTimer(() => {
      timer = null;
      kick();
    }, Math.max(0, ms));
  }

  /** The structure only travels when it changed, since laps and segments are the bulky part of the state. */
  function structureChanged(recording: RideRecording) {
    return ackedStructure === null || ackedStructure.laps !== recording.laps || ackedStructure.segments !== recording.segments;
  }

  function digestAt(recording: RideRecording, sec: number) {
    if (sec < digestCache.sec) digestCache = { sec: 0, digest: EMPTY_RIDE_DRAFT_DIGEST };
    if (sec > digestCache.sec) {
      digestCache = { sec, digest: rideDraftDigest(digestCache.digest, encodeSamples(recording.samples.slice(digestCache.sec, sec))) };
    }
    return digestCache.digest;
  }

  function buildWrite(recording: RideRecording & { startedAtMs: number }, maxRows: number): RideDraftWrite {
    // A count the server never confirmed for this recording (beyond it) is no place to continue from.
    const fromSec = acked !== null && acked <= recording.timerSec ? acked : recording.timerSec;
    const toSec = Math.min(recording.timerSec, fromSec + maxRows);
    const complete = toSec === recording.timerSec;
    rev += 1;
    return {
      writerId, rev, savedAtMs: now(), fromSec, digest: digestAt(recording, fromSec),
      rows: encodeSamples(recording.samples.slice(fromSec, toSec)),
      title: recording.sessionTitle,
      origin: recording.sessionId,
      ...(complete ? { state: draftState(recording) } : {}),
      ...(complete && structureChanged(recording) ? { structure: draftStructure(recording) } : {}),
      ...(!tookOver ? { takeover: true as const } : {}),
    };
  }

  async function send(recording: RideRecording & { startedAtMs: number }, write: RideDraftWrite, keepalive = false): Promise<'ok' | 'resend' | 'retry' | 'signed-out' | 'stop'> {
    let response: Response;
    let body: (Partial<RideDraftAck> & { reason?: string }) | null = null;
    const controller = new AbortController();
    const timeout = keepalive ? null : setTimer(() => controller.abort(), timeoutMs);
    try {
      response = await fetcher(rideDraftUrl(recording.startedAtMs), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...accountHeaders(athleteId) },
        body: JSON.stringify(write),
        keepalive,
        ...(keepalive ? {} : { signal: controller.signal }),
      });
      // Inside the time limit, since an answer can stop halfway. Cut off, it is no answer, whatever its status said.
      // A closing page's answer is never read.
      if (!keepalive) {
        body = await response.json().catch(() => {
          controller.signal.throwIfAborted();
          return null;
        });
      }
    } catch {
      return 'retry';
    } finally {
      if (timeout !== null) clearTimer(timeout);
    }
    if (keepalive || rideStart !== recording.startedAtMs) return 'ok';
    // Saved or discarded on this page meanwhile: that reason stands, whatever this late answer says.
    if (stopped) return 'stop';
    const toSec = write.fromSec + write.rows.length;
    if (response.ok && body?.sampleCount === toSec) {
      // Only an accepted write makes this tab the ride's writer; until then every write asks to take it over.
      tookOver = true;
      acked = toSec;
      resends = 0;
      if (write.state) {
        ackedStatus = write.state.status;
        if (write.structure) ackedStructure = write.structure;
      }
      return write.state ? 'ok' : 'resend';
    }
    if (response.status === 409 && typeof body?.sampleCount === 'number') {
      // The server holds another length of this same recording (a lost answer, a delayed write, a closing page's
      // write that got there first): continue from it. More than this device has recorded by now, or other seconds,
      // means another device continues the ride. The ride went on while this write was away, so ask `latest`.
      if (body.reason === 'resend' && body.sampleCount <= latest!.timerSec) {
        acked = body.sampleCount;
        ackedStatus = null;
        ackedStructure = null;
        resends += 1;
        return resends > MAX_RESENDS ? 'retry' : 'resend';
      }
      stopped = 'taken-over';
      return 'stop';
    }
    if (response.status === 401) return 'signed-out';
    const reason = stopReason(response.status, body?.reason);
    if (!reason) return 'retry';
    stopped = reason;
    return 'stop';
  }

  /** Writes until the server is current, continuing at once only through a backlog or a correction. */
  async function run() {
    do {
      again = false;
      while (!stopped && syncable(latest) && !upToDate()) {
        const recording = latest;
        lastAttemptAt = now();
        const outcome = await send(recording, buildWrite(recording, RIDE_DRAFT_MAX_ROWS));
        if (outcome === 'stop') break;
        if (outcome === 'retry' || outcome === 'signed-out') {
          resends = 0;
          failures += 1;
          // The backoff stands; a change meanwhile goes out with the next attempt.
          again = false;
          publish(outcome === 'signed-out' ? { kind: 'signed-out' } : { kind: 'offline', syncedAtMs, behindSec: behind() });
          schedule(Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(failures, 6)));
          return;
        }
        failures = 0;
        if (acked === recording.timerSec) syncedAtMs = now();
        publish({ kind: 'online', syncedAtMs: syncedAtMs ?? now(), behindSec: behind() });
        if (outcome === 'ok') break;
      }
    } while (again && !stopped);
    if (stopped) publish({ kind: 'stopped', reason: stopped });
    else if (syncable(latest) && latest.status !== 'finished') schedule(intervalMs);
  }

  function kick() {
    if (stopped) return;
    if (inFlight) {
      again = true;
      return;
    }
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    inFlight = run().finally(() => {
      inFlight = null;
      // A change that arrived after the run's last check still goes out.
      if (again) {
        again = false;
        kick();
      }
    });
  }

  return {
    /**
     * Hands over the recording after each change. `force` sends now (pause, block change, finish); otherwise a
     * write goes out once `intervalMs` has passed since the last one.
     */
    update(recording: RideRecording, { force = false }: { force?: boolean } = {}) {
      if (!syncable(recording)) return;
      if (rideStart !== recording.startedAtMs) {
        rideStart = recording.startedAtMs;
        writerId = newWriterId();
        rev = 0;
        acked = null;
        ackedStatus = null;
        ackedStructure = null;
        tookOver = false;
        digestCache = { sec: 0, digest: EMPTY_RIDE_DRAFT_DIGEST };
        resends = 0;
        failures = 0;
        syncedAtMs = null;
        stopped = null;
      }
      latest = recording;
      if (stopped) return;
      if (state.kind === 'idle') publish({ kind: 'online', syncedAtMs: now(), behindSec: behind() });
      if (inFlight) {
        // A forced write waits for the one in flight, then goes out; the interval resumes after both.
        if (force) again = true;
        return;
      }
      if (force || (failures === 0 && now() - lastAttemptAt >= intervalMs)) kick();
      else if (timer === null) schedule(lastAttemptAt + intervalMs - now());
    },

    /** Tells the writer how many seconds the server already holds for this ride, saving a round trip. */
    prime(startedAtMs: number, sampleCount: number) {
      if (rideStart === null || rideStart === startedAtMs) {
        rideStart = startedAtMs;
        acked = sampleCount;
      }
    },

    /** A last write as the page is hidden or closed; the browser finishes it even after the page is gone. */
    flushOnHide() {
      const recording = latest;
      if (stopped || !syncable(recording) || upToDate()) return;
      void send(recording, buildWrite(recording, RIDE_DRAFT_KEEPALIVE_ROWS), true);
    },

    /** Sends what is left and waits until the server holds the whole recording, or `ms` passes. */
    flush(ms: number): Promise<boolean> {
      if (stopped || upToDate()) return Promise.resolve(upToDate());
      kick();
      return new Promise<boolean>((resolve) => {
        const done = () => {
          waiters.delete(done);
          clearTimer(deadline);
          resolve(upToDate());
        };
        const deadline = setTimer(done, ms);
        waiters.add(done);
      });
    },

    /** Ends syncing for this ride: it was saved or discarded. */
    stop(reason: 'saved' | 'discarded' = 'saved') {
      stopped = reason;
      if (timer !== null) clearTimer(timer);
      timer = null;
      publish({ kind: 'stopped', reason });
    },

    /** Called when the browser reports the network is back: retry at once instead of waiting out the backoff. */
    online() {
      if (failures > 0) kick();
    },

    getState: () => state,
  };
}

/**
 * Discards the server copy of a ride. `upToSec` discards a device's own copy of that length: a server copy that
 * another device continued past it stays, and counts as done here. False when the server couldn't be asked; the copy
 * stays listed with the unsaved rides, to discard again later.
 */
export async function discardRideDraft(
  athleteId: number,
  startedAtMs: number,
  { upToSec, fetcher = fetch }: { upToSec?: number; fetcher?: typeof fetch } = {},
): Promise<boolean> {
  try {
    const url = upToSec === undefined ? rideDraftUrl(startedAtMs) : `${rideDraftUrl(startedAtMs)}?upTo=${upToSec}`;
    const response = await fetcher(url, { method: 'DELETE', headers: accountHeaders(athleteId), keepalive: true });
    return response.ok || response.status === 409;
  } catch {
    return false;
  }
}

/** Saves a ride kept online as an activity, from any device. */
export async function saveRideDraft(athleteId: number, startedAtMs: number, fetcher: typeof fetch = fetch): Promise<Response> {
  return fetcher(`${rideDraftUrl(startedAtMs)}/save`, { method: 'POST', headers: accountHeaders(athleteId) });
}

async function getJson(url: string, athleteId: number, fetcher: typeof fetch, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, { cache: 'no-store', headers: accountHeaders(athleteId), signal: controller.signal });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type FetchOptions = { fetcher?: typeof fetch; timeoutMs?: number };

/**
 * The athlete's rides kept online; `origin` narrows them to one ride page (a workout id, or null for free ride).
 * Null when the server can't be asked, which never blocks riding on this device.
 */
export async function fetchRideDrafts(athleteId: number, origin?: number | null, { fetcher = fetch, timeoutMs = 3000 }: FetchOptions = {}): Promise<RideDraftSummary[] | null> {
  const query = origin === undefined ? '' : `?origin=${origin ?? 'free'}`;
  const body = await getJson(`/api/athlete/ride-drafts${query}`, athleteId, fetcher, timeoutMs) as { drafts?: RideDraftSummary[] } | null;
  return Array.isArray(body?.drafts) ? body.drafts : null;
}

/** Downloads a ride kept online, validated like a device checkpoint. */
export async function fetchRideDraft(athleteId: number, startedAtMs: number, { fetcher = fetch, timeoutMs = 15_000 }: FetchOptions = {}): Promise<{ savedAtMs: number; recording: RideRecording } | null> {
  const body = await getJson(rideDraftUrl(startedAtMs), athleteId, fetcher, timeoutMs) as { savedAtMs?: unknown; recording?: unknown } | null;
  if (typeof body?.savedAtMs !== 'number') return null;
  const parsed = parseCheckpoint(JSON.stringify({ kind: 'tempo-ride', version: 1, savedAtMs: body.savedAtMs, recording: body.recording }));
  return parsed?.recording.startedAtMs === startedAtMs ? parsed : null;
}

/**
 * Which copy a ride page offers to continue: the online copy when it holds more of the same ride than this device,
 * or when this device has none; `resume` names the online ride the rider chose to continue. A different unsaved ride
 * on this device stays first: it is the only copy of it here, and the online one is still listed with the other
 * unsaved rides.
 */
export function chooseRecovery(
  local: { recording: Pick<RideRecording, 'startedAtMs' | 'timerSec'>; savedSessionId?: number } | undefined,
  drafts: readonly RideDraftSummary[],
  resume?: number,
): { use: 'local'; onlineSec: number | null } | { use: 'online'; draft: RideDraftSummary } {
  const chosen = resume === undefined ? drafts[0] : drafts.find((draft) => draft.startedAtMs === resume);
  // A device copy that is saved already only stays to say so; the ride the rider chose to continue goes first.
  const savedHere = local?.savedSessionId !== undefined && resume !== undefined && chosen !== undefined;
  if (!local || savedHere) return chosen ? { use: 'online', draft: chosen } : { use: 'local', onlineSec: null };
  const same = drafts.find((draft) => draft.startedAtMs === local.recording.startedAtMs);
  if (local.savedSessionId === undefined && same && same.timerSec > local.recording.timerSec) return { use: 'online', draft: same };
  return { use: 'local', onlineSec: same?.timerSec ?? null };
}

/**
 * The unsaved-rides list's version of that choice, over every ride on this device: an online copy holding more of a
 * ride than this device replaces the device entry; a device copy at least as long hides the online one.
 * `excludeSessionId` hides the ride open on the page: a workout's id, or null for free ride.
 */
export function listRideCopies<T extends { recording: Pick<RideRecording, 'sessionId' | 'startedAtMs' | 'timerSec'> }>(
  rides: readonly T[],
  drafts: readonly RideDraftSummary[] | null,
  excludeSessionId?: number | null,
): { stored: T[]; online: RideDraftSummary[] } {
  const shown = (origin: number | null) => excludeSessionId === undefined || origin !== excludeSessionId;
  const deviceSec = new Map(rides.map(({ recording }) => [recording.startedAtMs, recording.timerSec]));
  const online = (drafts ?? []).filter((draft) => shown(draft.originSessionId) && draft.timerSec > (deviceSec.get(draft.startedAtMs) ?? 0));
  const longerOnline = new Set(online.map((draft) => draft.startedAtMs));
  const stored = rides.filter(({ recording }) => shown(recording.sessionId) && !(recording.startedAtMs !== null && longerOnline.has(recording.startedAtMs)));
  return { stored, online };
}

/**
 * Whether a listed online ride can be continued on its page; `originStatus` is its workout's, undefined when unknown.
 * A ride page keeps one ride on this device, so continuing an online ride there must not replace another unsaved one.
 */
export function canContinueListedDraft(
  draft: Pick<RideDraftSummary, 'startedAtMs' | 'originSessionId'>,
  rides: readonly { recording: Pick<RideRecording, 'sessionId' | 'startedAtMs'>; savedSessionId?: number }[],
  originStatus: RideSessionStatus | undefined,
): boolean {
  const onPage = rides.find(({ recording, savedSessionId }) => savedSessionId === undefined && recording.sessionId === draft.originSessionId);
  return (draft.originSessionId === null || originStatus === 'planned') &&
    (onPage?.recording.startedAtMs ?? draft.startedAtMs) === draft.startedAtMs;
}

/** The ride page that continues an online ride. */
export function rideDraftResumeHref(origin: number | null, startedAtMs: number) {
  return `/athlete/ride/${origin ?? 'free'}?resume=${startedAtMs}`;
}
