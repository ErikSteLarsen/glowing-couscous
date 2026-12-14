'use client';

import { deleteBrowserCheckpoint, readBrowserCheckpoints, receiptSuffix, writeBrowserCheckpoint } from './checkpoint-db.ts';
import { parseCheckpoint, serializeCheckpoint } from './checkpoint-codec.ts';
import { finishRideCheckpoint, hasRecordedData, rideSaveTarget, toImportPayload, type RideRecording } from './recorder.ts';
import { FREE_RIDE_PATH, rideSessionPath } from './launch.ts';
import { postRideImport } from './ride-upload.ts';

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

/** `legacy` rides have no recorded owner and are usable for recovery only after the server confirms session ownership. */
export type StoredRide = { key: string; savedAtMs: number; legacy: boolean; recording: RideRecording; savedSessionId?: number };

type SaveReceipt = { startedAtMs: number; timerSec: number; savedSessionId: number };

export const RIDE_IN_USE = 'This ride is open in another tab. Close that tab to continue here.';
export const RIDE_CLEANUP_FAILED = 'TempoBuilder could not remove every copy from this device. Try again.';

export const RIDE_STORAGE_UNAVAILABLE = 'Some device storage is unavailable. You can save or download the recording shown here. Device copies will be kept.';
export const RIDE_LOCK_UNAVAILABLE = 'This browser can’t safely record or change rides across tabs.';

export function rideLocksAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function';
}

/** This tab's latest request per lock name, settled once its work has returned and the lock is free again. */
const tabRequests = new Map<string, Promise<unknown>>();

/**
 * Runs `work` while holding the ride's lock, or returns null when another tab holds it. The browser releases the
 * lock if its tab crashes. A request waits for this tab's previous request on the same ride to finish first: a ride
 * screen that remounts (React StrictMode, a back navigation, a retry) asks again before its earlier mount has let go,
 * and `ifAvailable` would otherwise report its own lock as another tab's.
 */
export async function withRideLock<T>(userId: number, sessionId: number | null, work: () => Promise<T>): Promise<T | null> {
  if (!rideLocksAvailable()) throw new Error(RIDE_LOCK_UNAVAILABLE);
  const name = rideStorageKey(userId, sessionId);
  const previous = tabRequests.get(name);
  const request = (previous ? previous.then(() => undefined, () => undefined) : Promise.resolve())
    .then(() => navigator.locks.request(name, { ifAvailable: true }, (lock) => lock ? work() : null));
  tabRequests.set(name, request);
  const forget = () => {
    if (tabRequests.get(name) === request) tabRequests.delete(name);
  };
  request.then(forget, forget);
  return request;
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
      if (inDatabase) await retireLegacy(() => localStorage.removeItem(key));
      else localStorage.setItem(key, json);
      if (legacyKey) await retireLegacy(() => localStorage.removeItem(legacyKey));
    })(),
    desktop?.saveRecording(key, json).then(() => legacyKey ? retireLegacy(() => desktop.deleteRecording(legacyKey)) : undefined),
  ]);
  return browser.status === 'fulfilled' || (desktop !== undefined && disk.status === 'fulfilled');
}

/** Retain receipts through a partial delete so an older copy can't be offered for upload. */
export async function clearRideCheckpoint(userId: number, sessionId: number | null): Promise<boolean> {
  const key = rideStorageKey(userId, sessionId);
  const keys = sessionId === null ? [key] : [key, legacyRideStorageKey(sessionId)];
  const remove = (entry: string) => [
    Promise.resolve().then(() => localStorage.removeItem(entry)),
    Promise.resolve().then(() => window.tempoDesktop?.deleteRecording(entry)),
  ];
  const results = await Promise.allSettled([deleteBrowserCheckpoint(key), ...keys.flatMap(remove)]);
  if (results.some((result) => result.status === 'rejected')) return false;
  const receiptKey = key + receiptSuffix;
  await Promise.allSettled([deleteBrowserCheckpoint(receiptKey), ...remove(receiptKey)]);
  return true;
}

/** Store the import acknowledgment independently of the data it authorizes us to remove. */
async function acknowledgeRideSave(
  userId: number,
  recording: RideRecording,
  savedSessionId: number,
  { keepCheckpoint = false } = {},
): Promise<boolean> {
  if (recording.startedAtMs === null) return false;
  const key = rideStorageKey(userId, recording.sessionId) + receiptSuffix;
  const receipt: SaveReceipt = { startedAtMs: recording.startedAtMs, timerSec: recording.timerSec, savedSessionId };
  const json = JSON.stringify(receipt);
  const desktop = window.tempoDesktop;
  const [database, browser, disk] = await Promise.allSettled([
    writeBrowserCheckpoint(key, json),
    Promise.resolve().then(() => localStorage.setItem(key, json)),
    Promise.resolve().then(() => desktop?.saveRecording(key, json)),
  ]);
  const recorded = (database.status === 'fulfilled' && database.value) ||
    browser.status === 'fulfilled' || (desktop !== undefined && disk.status === 'fulfilled');
  return recorded && !keepCheckpoint && clearRideCheckpoint(userId, recording.sessionId);
}

function parseReceipt(json: string): SaveReceipt | null {
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== 'object' || value === null || !('startedAtMs' in value) || !('timerSec' in value) || !('savedSessionId' in value)) return null;
    const { startedAtMs, timerSec, savedSessionId } = value;
    if (typeof startedAtMs !== 'number' || !Number.isSafeInteger(startedAtMs) || startedAtMs < 0 ||
        typeof timerSec !== 'number' || !Number.isSafeInteger(timerSec) || timerSec < 1 ||
        typeof savedSessionId !== 'number' || !Number.isSafeInteger(savedSessionId) || savedSessionId < 1) return null;
    return { startedAtMs, timerSec, savedSessionId };
  } catch {
    return null;
  }
}

/** Save before the document freezes or leaves. A visibility restore still refreshes the live clock. */
export function subscribeToRideCheckpointEvents(syncClock: (persist: boolean) => void) {
  const onPageHide = () => syncClock(true);
  const onVisibility = () => syncClock(document.visibilityState === 'hidden');
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/**
 * Five seconds between snapshots, with an early first write. Forced writes
 * (block change, pause, finish, page hide) share the queue
 * so an older snapshot can't replace one taken later.
 */
export function createRideCheckpointWriter(userId: number) {
  let pending = Promise.resolve(true);
  let busy = false;
  let nextWriteAt = 0;
  return {
    write(recording: RideRecording, now: number, force = false, clock = now): Promise<boolean> | undefined {
      if (!hasRecordedData(recording) || (!force && (busy || clock < nextWriteAt))) return;
      busy = true;
      const write = pending.then(() => saveRideCheckpoint(userId, recording, now)).catch(() => false);
      pending = write;
      void write.then(() => {
        if (pending !== write) return;
        busy = false;
        nextWriteAt = clock + 5_000;
      });
      return write;
    },
    flush: () => pending,
    acknowledge(recording: RideRecording, savedSessionId: number, keepCheckpoint: boolean) {
      const acknowledged = pending.then(() => acknowledgeRideSave(userId, recording, savedSessionId, { keepCheckpoint }));
      pending = acknowledged;
      return acknowledged;
    },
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
export async function readStoredRides(userId: number, sessionId?: number | null): Promise<{ rides: StoredRide[]; complete: boolean }> {
  const prefix = userPrefix(userId);
  const bySession = new Map<number | null, StoredRide>();
  const receipts = new Map<string, SaveReceipt[]>();
  const scopedKey = sessionId === undefined ? undefined : rideStorageKey(userId, sessionId);
  const consider = (key: string, json: unknown) => {
    if (typeof json !== 'string' || (!key.startsWith(LEGACY_PREFIX) && !key.startsWith(prefix))) return;
    if (key.startsWith(prefix) && key.endsWith(receiptSuffix)) {
      const receipt = parseReceipt(json);
      if (receipt) receipts.set(key, [...(receipts.get(key) ?? []), receipt]);
      return;
    }
    const parsed = parseCheckpoint(json);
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
    readBrowserCheckpoints(prefix, scopedKey),
    Promise.resolve().then(() => {
      const keys = scopedKey === undefined
        ? Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
        : [scopedKey, scopedKey + receiptSuffix, typeof sessionId === 'number' ? legacyRideStorageKey(sessionId) : null];
      for (const key of keys) {
        if (key?.startsWith(prefix) || key?.startsWith(LEGACY_PREFIX)) consider(key, localStorage.getItem(key));
      }
    }),
    Promise.resolve().then(() => window.tempoDesktop?.listRecordings()),
  ]);
  const [database, , desktop] = sources;
  if (database.status === 'fulfilled') {
    for (const { key, json } of database.value) if (typeof key === 'string') consider(key, json);
  }
  if (desktop.status === 'fulfilled') for (const entry of desktop.value ?? []) consider(entry.key, entry.json);
  const rides = [...bySession.values()].sort((left, right) => right.savedAtMs - left.savedAtMs).map((ride) => {
    const { recording } = ride;
    const saved = receipts.get(rideStorageKey(userId, recording.sessionId) + receiptSuffix)?.find(
      (receipt) => receipt.startedAtMs === recording.startedAtMs && receipt.timerSec >= recording.timerSec,
    );
    return saved ? { ...ride, savedSessionId: saved.savedSessionId } : ride;
  });
  return { rides, complete: sources.every((source) => source.status === 'fulfilled') };
}

/** The notice may have been open while the ride changed elsewhere. Recheck under the same lock as the recorder. */
export async function withStoredRide<T>(userId: number, expected: StoredRide, work: (current: StoredRide, complete: boolean) => Promise<T>): Promise<T> {
  const result = await withRideLock(userId, expected.recording.sessionId, async () => {
    const { rides: [current], complete } = await readStoredRides(userId, expected.recording.sessionId);
    if (current?.key !== expected.key || current.savedAtMs !== expected.savedAtMs ||
        current.recording.startedAtMs !== expected.recording.startedAtMs || current.recording.timerSec !== expected.recording.timerSec ||
        current.savedSessionId !== expected.savedSessionId) {
      throw new Error('This recording changed. Review the latest recording and try again.');
    }
    return { value: await work(current, complete) };
  });
  if (!result) throw new Error(RIDE_IN_USE);
  return result.value;
}

export type RideSessionStatus = 'planned' | 'completed';
/** `resumable`: the page the ride was opened from can still continue it (its own workout is still planned). */
export type ClassifiedRide = { ride: StoredRide; state: 'open' | 'closed' | 'backup-only'; resumable: boolean };

/** Sessions whose status the notice needs: where each ride saves, and the workout page it continues on. */
export function storedRideCheckIds(recording: Pick<RideRecording, 'sessionId' | 'segments' | 'timerSec'>): number[] {
  return [...new Set([storedRideSessionId(recording), recording.sessionId].filter((id): id is number => id !== null))];
}

/**
 * Decides what the rider may do with each stored ride given the statuses of sessions the server confirmed they own.
 * Legacy rides without a confirmed owner are available for a local download. A verified ride whose session
 * is gone or completed can be saved as a standalone activity.
 */
export function classifyStoredRides(rides: StoredRide[], ownedStatuses: ReadonlyMap<number, RideSessionStatus>): ClassifiedRide[] {
  return rides.map((ride) => {
    const sessionId = storedRideSessionId(ride.recording);
    const origin = ride.recording.sessionId;
    // A ride saves to its target but continues on the page it was opened from; either can be gone by now.
    const resumable = origin === null || ownedStatuses.get(origin) === 'planned';
    // All free riding: nothing to check, it always saves as its own activity.
    if (sessionId === null && !ride.legacy) return { ride, state: 'open', resumable };
    const status = sessionId === null ? undefined : ownedStatuses.get(sessionId);
    if (ride.legacy && (origin === null || !ownedStatuses.has(origin))) return { ride, state: 'backup-only', resumable: false };
    const state = status === 'planned' ? 'open' as const : 'closed' as const;
    return { ride, state, resumable: state === 'open' && resumable };
  });
}

export type StoredRideSaveResult = { ok: true; sessionId: number; duplicate: boolean; cleanupPending?: true } | { ok: false; error: string };

/**
 * Saves an unsaved ride and clears its checkpoint: to its workout, or (`standalone`, when that is gone or
 * completed) as its own completed activity.
 * Retries are safe: the importer returns the existing activity for the same recording.
 */
export async function saveStoredRide(
  userId: number,
  recording: RideRecording,
  { standalone, savedAtMs, keepCheckpoint }: { standalone: boolean; savedAtMs?: number; keepCheckpoint?: boolean },
  fetcher: typeof fetch = fetch,
): Promise<StoredRideSaveResult> {
  const finished = savedAtMs === undefined ? recording : finishRideCheckpoint(recording, savedAtMs);
  const result = await postRideImport(JSON.stringify(toImportPayload(finished, { standalone })), { fetcher });
  if (result.kind !== 'response') {
    return { ok: false, error: result.kind === 'timeout' ? 'TempoBuilder did not answer in time.' : 'Could not reach TempoBuilder.' };
  }
  const { response } = result;
  const body = result.payload as { sessionId?: unknown; duplicate?: unknown; error?: unknown } | null;
  if (!response.ok || typeof body?.sessionId !== 'number' || !Number.isSafeInteger(body.sessionId) || body.sessionId < 1) {
    return { ok: false, error: typeof body?.error === 'string' ? body.error : 'TempoBuilder could not save this ride.' };
  }
  const cleared = await acknowledgeRideSave(userId, finished, body.sessionId, { keepCheckpoint });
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
