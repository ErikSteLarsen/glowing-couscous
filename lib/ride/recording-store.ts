'use client';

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

function removeEverywhere(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Best effort.
  }
  window.tempoDesktop?.deleteRecording(key).catch(() => undefined);
}

const retiredDesktopLegacySessions = new Set<number>();

/**
 * Writes the checkpoint to this browser and, inside the desktop app, to its disk store.
 * Only call it for a session the server has confirmed belongs to `userId`; a legacy copy of it is then retired.
 */
export function saveRideCheckpoint(userId: number, recording: RideRecording): void {
  const { sessionId } = recording;
  const json = serializeCheckpoint(recording, Date.now());
  const key = rideStorageKey(userId, sessionId);
  const legacyKey = sessionId === null ? null : legacyRideStorageKey(sessionId);
  try {
    localStorage.setItem(key, json);
    if (legacyKey) localStorage.removeItem(legacyKey);
  } catch {
    // A full or blocked store keeps its legacy copy when the replacement write fails.
  }
  const desktop = window.tempoDesktop;
  if (!desktop) return;
  if (sessionId === null || legacyKey === null) {
    void desktop.saveRecording(key, json).catch(() => undefined);
    return;
  }
  void desktop.saveRecording(key, json).then(async () => {
    if (retiredDesktopLegacySessions.has(sessionId)) return;
    retiredDesktopLegacySessions.add(sessionId);
    try {
      await desktop.deleteRecording(legacyKey);
    } catch {
      retiredDesktopLegacySessions.delete(sessionId);
    }
  }).catch(() => undefined);
}

/** Removes the rider's copy and any legacy copy; only call it for a session confirmed to be the rider's. */
export function clearRideCheckpoint(userId: number, sessionId: number | null): void {
  removeEverywhere(rideStorageKey(userId, sessionId));
  if (sessionId !== null) removeEverywhere(legacyRideStorageKey(sessionId));
}

/**
 * The rider's unsaved rides plus unowned legacy ones from this browser and the desktop store; the newest copy per
 * session wins. Other users' checkpoints are never returned.
 */
export async function listStoredRides(userId: number, sessionId?: number | null): Promise<StoredRide[]> {
  const prefix = userPrefix(userId);
  const bySession = new Map<number | null, StoredRide>();
  const consider = (key: string | null, json: string | null) => {
    if (!key) return;
    const legacy = key.startsWith(LEGACY_PREFIX);
    if (!legacy && !key.startsWith(prefix)) return;
    const parsed = parseCheckpoint(json);
    if (!parsed || !hasRecordedData(parsed.recording)) return;
    const id = parsed.recording.sessionId;
    if ((sessionId !== undefined && id !== sessionId) || key !== (legacy ? id !== null && legacyRideStorageKey(id) : rideStorageKey(userId, id))) return;
    const existing = bySession.get(id);
    if (!existing || existing.savedAtMs < parsed.savedAtMs) bySession.set(id, { key, legacy, ...parsed });
  };
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      consider(key, key ? localStorage.getItem(key) : null);
    }
  } catch {
    // Ignore unavailable storage.
  }
  try {
    for (const entry of (await window.tempoDesktop?.listRecordings()) ?? []) consider(entry.key, entry.json);
  } catch {
    // The desktop bridge is optional.
  }
  return [...bySession.values()].sort((left, right) => right.savedAtMs - left.savedAtMs);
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
    if (ride.legacy && !status) return [];
    const state = status === 'planned' ? 'open' as const : 'closed' as const;
    return [{ ride, state, resumable: state === 'open' && resumable }];
  });
}

export type StoredRideSaveResult = { ok: true; sessionId: number; duplicate: boolean } | { ok: false; error: string };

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
  clearRideCheckpoint(userId, recording.sessionId);
  return { ok: true, sessionId: body.sessionId, duplicate: body.duplicate === true };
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
