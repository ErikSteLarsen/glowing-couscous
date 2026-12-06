'use client';

import { deleteBrowserCheckpoint, readBrowserCheckpoints, writeBrowserCheckpoint } from './checkpoint-db.ts';
import { hasRecordedData, parseCheckpoint, rideSaveTarget, serializeCheckpoint, toImportPayload, type RideRecording } from './recorder.ts';
import { FREE_RIDE_PATH, rideSessionPath } from './launch.ts';

/** Keys written before per-user scoping carry no owner; the server must confirm ownership before use. */
const LEGACY_PREFIX = 'tempo:ride:v1:';
/** Desktop stores accept 1–120 chars of [A-Za-z0-9_-], so the owner and session go in a dash-separated key. */
const userPrefix = (userId: number) => `tempo-ride-v2-${userId}-`;

/** A ride started as a free ride has no workout to name it, so the rider has one free-ride checkpoint at a time. */
export function rideStorageKey(userId: number, sessionId: number | null) {
  return `${userPrefix(userId)}${sessionId ?? 'free'}`;
}

/** Identifies a stored ride: the workout it was opened for, or `free`. */
export function storedRideId(recording: Pick<RideRecording, 'sessionId'>): string {
  return recording.sessionId === null ? 'free' : String(recording.sessionId);
}

/** Where the rider continues a stored ride. */
export function storedRidePath(recording: Pick<RideRecording, 'sessionId'>): string {
  return recording.sessionId === null ? FREE_RIDE_PATH : rideSessionPath(recording.sessionId);
}

/** The session whose status decides whether a stored ride can still be saved to its workout; null for free riding only. */
export function storedRideSessionId(recording: Pick<RideRecording, 'segments' | 'timerSec'>): number | null {
  return rideSaveTarget(recording)?.sessionId ?? null;
}

export function legacyRideStorageKey(sessionId: number) {
  return `${LEGACY_PREFIX}${sessionId}`;
}

/** `legacy` rides have no recorded owner and are shown only after the server confirms the session is the rider's. */
export type StoredRide = { key: string; savedAtMs: number; legacy: boolean; recording: RideRecording };

export const RIDE_IN_USE = 'This ride is open in another tab. Close that tab to continue here.';
export const RIDE_CLEANUP_FAILED = 'TempoBuilder could not remove every copy from this device. Try again.';

/** The browser releases the lock if its tab crashes. Older clients can still record and recover. */
export async function withRideLock<T>(userId: number, sessionId: number | null, work: () => Promise<T>): Promise<T | null> {
  if (!navigator.locks) return work();
  return navigator.locks.request(rideStorageKey(userId, sessionId), { ifAvailable: true }, (lock) => lock ? work() : null);
}

function retireLegacy(remove: () => void | Promise<void>) {
  return Promise.resolve().then(remove).catch(() => undefined);
}

/** A successful write in either the browser or the desktop store keeps the raw recording recoverable. */
export async function saveRideCheckpoint(userId: number, recording: RideRecording, savedAtMs = Date.now()): Promise<boolean> {
  const key = rideStorageKey(userId, recording.sessionId);
  const legacyKey = recording.sessionId === null ? null : legacyRideStorageKey(recording.sessionId);
  const json = serializeCheckpoint(recording, savedAtMs);
  const desktop = window.tempoDesktop;
  const [browser, disk] = await Promise.allSettled([
    (async () => {
      const inDatabase = await writeBrowserCheckpoint(key, json).catch(() => false);
      if (!inDatabase) localStorage.setItem(key, json);
      if (legacyKey) await retireLegacy(() => localStorage.removeItem(legacyKey));
    })(),
    desktop?.saveRecording(key, json).then(() => legacyKey ? retireLegacy(() => desktop.deleteRecording(legacyKey)) : undefined),
  ]);
  return browser.status === 'fulfilled' || (desktop !== undefined && disk.status === 'fulfilled');
}

/** Await every delete so a failed backend never reports the ride as discarded. */
export async function clearRideCheckpoint(userId: number, sessionId: number | null): Promise<boolean> {
  const key = rideStorageKey(userId, sessionId);
  const keys = sessionId === null ? [key] : [key, legacyRideStorageKey(sessionId)];
  const results = await Promise.allSettled([
    deleteBrowserCheckpoint(key),
    ...keys.map(async (entry) => localStorage.removeItem(entry)),
    ...keys.map(async (entry) => window.tempoDesktop?.deleteRecording(entry)),
  ]);
  return results.every((result) => result.status === 'fulfilled');
}

/**
 * A minute between committed snapshots, with an early first write and a short
 * retry after failure. Forced writes (pause, finish, page hide) share the queue
 * so an older snapshot can't replace one taken later.
 */
export function createRideCheckpointWriter(userId: number) {
  let pending = Promise.resolve(true);
  let busy = false;
  let nextWriteAt = 0;
  return {
    write(recording: RideRecording, now: number, force = false): Promise<boolean> | undefined {
      if (!hasRecordedData(recording) || (!force && (busy || now < nextWriteAt))) return;
      busy = true;
      const write = pending.then(() => saveRideCheckpoint(userId, recording, now)).catch(() => false);
      pending = write;
      void write.then((saved) => {
        if (pending !== write) return;
        busy = false;
        nextWriteAt = now + (saved ? 60_000 : 5_000);
      });
      return write;
    },
    flush: () => pending,
    clear(sessionId: number | null) {
      const cleared = pending.then(() => clearRideCheckpoint(userId, sessionId));
      pending = cleared;
      void cleared.then(() => {
        busy = false;
        nextWriteAt = 0;
      });
      return cleared;
    },
  };
}

/**
 * Read the rider's own checkpoints and any unowned legacy copies, with the
 * newest valid copy per session taking precedence. Legacy ownership is checked
 * by callers against the signed-in athlete's sessions.
 */
export async function listStoredRides(userId: number, sessionId?: number | null, { strict = false } = {}): Promise<StoredRide[]> {
  const prefix = userPrefix(userId);
  const bySession = new Map<number | null, StoredRide>();
  const consider = (key: string, json: unknown) => {
    if (!key.startsWith(LEGACY_PREFIX) && !key.startsWith(prefix)) return;
    const parsed = typeof json === 'string' ? parseCheckpoint(json) : null;
    if (!parsed || !hasRecordedData(parsed.recording)) return;
    const id = parsed.recording.sessionId;
    const legacy = key.startsWith(LEGACY_PREFIX);
    const expectedKey = legacy && id !== null ? legacyRideStorageKey(id) : rideStorageKey(userId, id);
    if ((sessionId !== undefined && id !== sessionId) || key !== expectedKey) return;
    const existing = bySession.get(id);
    if (!existing || existing.savedAtMs < parsed.savedAtMs || (existing.savedAtMs === parsed.savedAtMs && existing.legacy && !legacy)) {
      bySession.set(id, { key: expectedKey, legacy, ...parsed });
    }
  };
  const sources = await Promise.allSettled([
    readBrowserCheckpoints(prefix, sessionId === undefined ? undefined : rideStorageKey(userId, sessionId)),
    Promise.resolve().then(() => {
      const keys = sessionId === undefined
        ? Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
        : [rideStorageKey(userId, sessionId), sessionId === null ? null : legacyRideStorageKey(sessionId)];
      for (const key of keys) {
        if (key?.startsWith(prefix) || key?.startsWith(LEGACY_PREFIX)) consider(key, localStorage.getItem(key));
      }
    }),
    Promise.resolve().then(() => window.tempoDesktop?.listRecordings()),
  ]);
  if (strict && sources.some((source) => source.status === 'rejected')) throw new Error('Could not check this device for an unfinished ride.');
  const [database, , desktop] = sources;
  if (database.status === 'fulfilled') {
    for (const { key, json } of database.value) if (typeof key === 'string') consider(key, json);
  }
  if (desktop.status === 'fulfilled') for (const entry of desktop.value ?? []) consider(entry.key, entry.json);
  return [...bySession.values()].sort((left, right) => right.savedAtMs - left.savedAtMs);
}

/** The notice may have been open while the ride changed elsewhere. Recheck under the same lock as the recorder. */
export async function withStoredRide<T>(userId: number, expected: StoredRide, work: (current: StoredRide) => Promise<T>): Promise<T> {
  const result = await withRideLock(userId, expected.recording.sessionId, async () => {
    const [current] = await listStoredRides(userId, expected.recording.sessionId, { strict: true });
    if (current?.key !== expected.key || current.savedAtMs !== expected.savedAtMs) {
      throw new Error('This recording changed. Review the latest recording and try again.');
    }
    return { value: await work(current) };
  });
  if (!result) throw new Error(RIDE_IN_USE);
  return result.value;
}

export type RideSessionStatus = 'planned' | 'skipped' | 'completed';
/** `resumable`: the page the ride was opened from can still continue it (its own workout is still planned). */
export type ClassifiedRide = { ride: StoredRide; state: 'open' | 'closed'; resumable: boolean };

/** Sessions whose status the notice needs: where each ride saves, and the workout page it continues on. */
export function storedRideCheckIds(recording: Pick<RideRecording, 'sessionId' | 'segments' | 'timerSec'>): number[] {
  return [...new Set([storedRideSessionId(recording), recording.sessionId].filter((id): id is number => id !== null))];
}

/**
 * Decides what the rider may do with each stored ride given the statuses of sessions the server confirmed they own.
 * Legacy rides without a confirmed owner stay hidden (and are never deleted); the rider's own rides whose session is
 * gone, skipped or completed are `closed`, so only a backup or discard is offered.
 */
export function classifyStoredRides(rides: StoredRide[], ownedStatuses: ReadonlyMap<number, RideSessionStatus>): ClassifiedRide[] {
  return rides.flatMap((ride) => {
    const sessionId = storedRideSessionId(ride.recording);
    const origin = ride.recording.sessionId;
    // A ride saves to its target but continues on the page it was opened from; either can be gone by now.
    const resumable = origin === null || ownedStatuses.get(origin) === 'planned';
    // All free riding: nothing to check, it always saves as its own activity.
    if (sessionId === null && !ride.legacy) return [{ ride, state: 'open' as const, resumable }];
    const status = sessionId === null ? undefined : ownedStatuses.get(sessionId);
    if (ride.legacy && (origin === null || !ownedStatuses.has(origin))) return [];
    const state = status === 'planned' ? 'open' as const : 'closed' as const;
    return [{ ride, state, resumable: state === 'open' && resumable }];
  });
}

export type StoredRideSaveResult = { ok: true; sessionId: number; duplicate: boolean; cleanupPending?: true } | { ok: false; error: string };

/**
 * Saves an unsaved ride and clears its checkpoint: to its workout, or (`standalone`, when that is gone, skipped or
 * completed) as its own completed activity.
 * Retries are safe: the importer returns the existing activity for the same recording.
 */
export async function saveStoredRide(userId: number, recording: RideRecording, { standalone }: { standalone: boolean }, fetcher: typeof fetch = fetch): Promise<StoredRideSaveResult> {
  let response: Response;
  try {
    response = await fetcher('/api/activity-imports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toImportPayload(recording, { standalone })),
    });
  } catch {
    return { ok: false, error: 'Could not reach TempoBuilder.' };
  }
  const body = (await response.json().catch(() => null)) as { sessionId?: unknown; duplicate?: unknown; error?: unknown } | null;
  if (!response.ok || typeof body?.sessionId !== 'number') {
    return { ok: false, error: typeof body?.error === 'string' ? body.error : 'TempoBuilder could not save this ride.' };
  }
  const cleared = await clearRideCheckpoint(userId, recording.sessionId);
  return { ok: true, sessionId: body.sessionId, duplicate: body.duplicate === true, ...(!cleared && { cleanupPending: true }) };
}

export function downloadRideBackup(recording: RideRecording): void {
  const blob = new Blob([serializeCheckpoint(recording, Date.now())], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tempobuilder-ride-${storedRideId(recording)}-${new Date(recording.startedAtMs ?? Date.now()).toISOString().slice(0, 19).replace(/:/g, '')}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
