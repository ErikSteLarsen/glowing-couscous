import { isValidSample, parseCheckpoint, parseRecordingWithoutSamples, serializeCheckpoint } from './checkpoint-codec.ts';
import { emptyAccumulator, type RideRecording, type RideSample } from './recorder.ts';
import { MAX_ACTIVITY_IMPORT_DURATION_SEC } from '../activity-import-limits.ts';

/**
 * The server copy of a ride in progress (a "ride draft"). The browser streams each recorded second once, in order,
 * as compact rows; everything else about the recording travels as a small state object, plus laps and segments
 * whenever they change. The server appends rows and never rewrites them, so a sync costs the same at minute 5 and
 * hour 5. Shared by the browser and the server.
 */

/** Most seconds in one write. A backlog after a long offline stretch is sent in several writes. */
export const RIDE_DRAFT_MAX_ROWS = 3600;
/** Request body limit for one write: the largest batch with every field present fits with room to spare. */
export const RIDE_DRAFT_MAX_BYTES = 512 * 1024;
/**
 * Seconds sent in a write made while the page closes, which browsers cap at 64 KiB: fifteen minutes, far more than the
 * interval between writes leaves unsent, with room for the state, laps and segments.
 */
export const RIDE_DRAFT_KEEPALIVE_ROWS = 900;
/** Unsaved drafts one athlete may keep. A new ride beyond this is still recorded on the device. */
export const RIDE_DRAFT_LIMIT = 20;
/** Drafts untouched this long are removed when the athlete starts another. */
export const RIDE_DRAFT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/** [power, heartRate, cadence, speed, distance, target] and, on a course, elevation. */
export type RideDraftRow =
  | [number | null, number | null, number | null, number | null, number, number | null]
  | [number | null, number | null, number | null, number | null, number, number | null, number];

/** The recording without what travels separately. */
export type RideDraftState = Omit<RideRecording, 'samples' | 'laps' | 'segments' | 'pending'>;
export type RideDraftStructure = Pick<RideRecording, 'laps' | 'segments'>;

export type RideDraftWrite = {
  /** This tab's id for the ride. A different writer must take the draft over explicitly. */
  writerId: string;
  /** Increases with every write from one writer, so a delayed copy of an earlier write is refused. */
  rev: number;
  /** The writer's clock at this write. */
  savedAtMs: number;
  /** The timer second of the first row: how many seconds the writer expects the server to hold. */
  fromSec: number;
  /** `rideDraftDigest` of the writer's first `fromSec` rows. The server appends only to the same seconds. */
  digest: string;
  rows: RideDraftRow[];
  /** The ride's name and the page it was opened from, for listing it before any state arrives. */
  title: string;
  origin: number | null;
  /**
   * The recording at the last row. Left out of the earlier parts of a backlog too large for one write: the server
   * keeps the previous state, and offers only the seconds it describes, until the part that completes the backlog.
   */
  state?: RideDraftState;
  /** Sent with a state when laps or segments changed since the server last confirmed them. */
  structure?: RideDraftStructure;
  /** This writer continues the ride from now on: after a reload, or on another device. */
  takeover?: true;
};

/** What the server answers to a write: how many seconds it holds, so the writer sends the rest. */
export type RideDraftAck = { sampleCount: number };

export type RideDraftSummary = {
  startedAtMs: number;
  originSessionId: number | null;
  title: string;
  status: 'running' | 'paused' | 'finished';
  /** Seconds that can be restored. */
  timerSec: number;
  /** Seconds the server holds, which a discard removes: more than `timerSec` while a backlog arrives. */
  heldSec: number;
  savedAtMs: number;
};

/** The header every ride draft request carries: the account the page belongs to, so a page left open after
 * switching accounts never writes its ride into the other account. */
export const RIDE_DRAFT_ACCOUNT_HEADER = 'X-Ride-Athlete';

/** Whether a request comes from a page of the signed-in account, by its `RIDE_DRAFT_ACCOUNT_HEADER`. */
export function fromAccountPage(header: string | null, userId: number): boolean {
  return header === String(userId);
}

/** The digest of no seconds. */
export const EMPTY_RIDE_DRAFT_DIGEST = '0000000000000000';

/**
 * Extends a rolling hash over rows, in order. Two copies of a ride share a digest at a second only if they hold the
 * same rows up to it, so a write can prove which copy it continues without resending it. Not a defence against an
 * attacker (each account only writes its own rides); it tells copies apart that diverged on two devices.
 */
export function rideDraftDigest(digest: string, rows: readonly RideDraftRow[]): string {
  let h1 = parseInt(digest.slice(0, 8), 16) >>> 0;
  let h2 = parseInt(digest.slice(8, 16), 16) >>> 0;
  for (const row of rows) {
    const text = JSON.stringify(row);
    for (let index = 0; index <= text.length; index += 1) {
      // The row's end counts too, so [1,2][3] and [1][2,3] differ.
      const code = index < text.length ? text.charCodeAt(index) : 10;
      h1 = Math.imul(h1 ^ code, 2654435761);
      h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = (Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)) >>> 0;
    h2 = (Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function encodeSamples(samples: readonly RideSample[]): RideDraftRow[] {
  return samples.map(({ p, hr, cad, spd, d, tgt, e }) => (e === undefined ? [p, hr, cad, spd, d, tgt] : [p, hr, cad, spd, d, tgt, e]));
}

/** Rows back to samples numbered from `startSec`, or null when any row is malformed. */
export function decodeRows(rows: unknown, startSec: number): RideSample[] | null {
  if (!Array.isArray(rows)) return null;
  const samples: RideSample[] = [];
  for (const [index, row] of rows.entries()) {
    if (!Array.isArray(row) || (row.length !== 6 && row.length !== 7)) return null;
    const [p, hr, cad, spd, d, tgt, e] = row as unknown[];
    const sample = { t: startSec + index, p, hr, cad, spd, d, tgt, ...(row.length === 7 ? { e } : {}) };
    if (!isValidSample(sample, startSec + index)) return null;
    samples.push(sample);
  }
  return samples;
}

const STATE_KEYS = [
  'version', 'sessionId', 'sessionTitle', 'planSignature', 'status', 'startedAtMs', 'finishedAtMs', 'lastTickAtMs', 'elapsedTickAtMs',
  'activeRemainderMs', 'elapsedSec', 'timerSec', 'movingSec', 'stepIndex', 'stepElapsedSec', 'biasPct', 'ergEnabled', 'freeTrainerMode',
  'freeGradePct', 'freeWatts', 'distanceMeters', 'course',
] as const satisfies ReadonlyArray<keyof RideDraftState>;

/** The recording's state, with exactly the fields a draft keeps. */
export function draftState(recording: RideDraftState): RideDraftState {
  const state: Record<string, unknown> = {};
  for (const key of STATE_KEYS) if (recording[key] !== undefined) state[key] = recording[key];
  return state as RideDraftState;
}

export function draftStructure({ laps, segments }: RideDraftStructure): RideDraftStructure {
  return { laps, segments };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const safeInt = (value: unknown, min = 0): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
const WRITER_ID = /^[A-Za-z0-9-]{8,64}$/;
const DIGEST = /^[0-9a-f]{16}$/;
const DRAFT_STATUSES = new Set(['running', 'paused', 'finished']);

/**
 * Checks a state on its own, with stand-in laps and segments: everything the state holds is validated on every
 * write, and the real laps and segments are checked against it whenever they travel and again on every load.
 */
function validState(state: Record<string, unknown>): boolean {
  const end = state.status === 'finished' ? state.timerSec : null;
  return parseRecordingWithoutSamples({
    ...state,
    laps: [{ stepIndex: 0, startSec: 0, endSec: end }],
    segments: [{ kind: 'workout', sessionId: 1, title: '', planSignature: '', startSec: 0, endSec: end }],
    pending: emptyAccumulator(),
  }) !== null;
}

/** Validates a write for the ride that started at `startedAtMs`. Rows are decoded separately by the caller. */
export function parseRideDraftWrite(value: unknown, startedAtMs: number): { ok: true; value: RideDraftWrite } | { ok: false; error: string } {
  const invalid = { ok: false as const, error: 'This ride copy could not be read.' };
  if (!isObject(value)) return invalid;
  const { writerId, rev, savedAtMs, fromSec, digest, rows, title, origin, state, structure, takeover } = value;
  if (typeof writerId !== 'string' || !WRITER_ID.test(writerId) || !safeInt(rev, 1) || !safeInt(savedAtMs) || !safeInt(fromSec) ||
      typeof digest !== 'string' || !DIGEST.test(digest) ||
      !Array.isArray(rows) || rows.length > RIDE_DRAFT_MAX_ROWS || fromSec + rows.length > MAX_ACTIVITY_IMPORT_DURATION_SEC ||
      typeof title !== 'string' || title.length > 200 || !(origin === null || safeInt(origin, 1)) ||
      (takeover !== undefined && takeover !== true) || (structure !== undefined && state === undefined)) return invalid;
  let normalized: RideDraftState | undefined;
  if (state !== undefined) {
    if (!isObject(state) || state.version !== 2 || state.startedAtMs !== startedAtMs || state.timerSec !== fromSec + rows.length ||
        !DRAFT_STATUSES.has(state.status as string) || state.sessionTitle !== title || state.sessionId !== origin) return invalid;
    normalized = draftState(state as RideDraftState);
    if (!validState(normalized as Record<string, unknown>)) return invalid;
    if (structure !== undefined &&
        (!isObject(structure) || !parseRecordingWithoutSamples({ ...normalized, laps: structure.laps, segments: structure.segments, pending: emptyAccumulator() }))) return invalid;
  }
  return {
    ok: true,
    value: {
      writerId, rev, savedAtMs, fromSec, digest, title, origin,
      rows: rows as RideDraftRow[],
      ...(normalized ? { state: normalized } : {}),
      ...(structure !== undefined ? { structure: draftStructure(structure as RideDraftStructure) } : {}),
      ...(takeover ? { takeover } : {}),
    },
  };
}

/**
 * The whole recording from its stored parts, fully validated like a device checkpoint; null when they disagree.
 * Seconds beyond the state (the start of a backlog whose last part has not arrived) wait for that part.
 */
export function joinRideDraft(state: unknown, structure: unknown, samples: RideSample[], savedAtMs: number): { savedAtMs: number; recording: RideRecording } | null {
  if (!isObject(state) || !isObject(structure) || !safeInt(state.timerSec) || samples.length < state.timerSec) return null;
  const recording = {
    ...state, laps: structure.laps, segments: structure.segments, samples: samples.slice(0, state.timerSec), pending: emptyAccumulator(),
  } as unknown as RideRecording;
  return parseCheckpoint(serializeCheckpoint(recording, savedAtMs));
}
