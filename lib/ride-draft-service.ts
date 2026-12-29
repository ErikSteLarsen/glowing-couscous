import type { PrismaClient } from './generated/prisma/client.ts';
import { prisma } from './prisma.ts';
import { activityImportService, RIDE_LONGER_ONLINE, type ActivityImportResult } from './activity-import-service.ts';
import { dayKeyInZone } from './user-time.ts';
import { finishRideCheckpoint, rideSaveTarget, toImportPayload, type RideRecording, type RideSample } from './ride/recorder.ts';
import {
  RIDE_DRAFT_LIMIT,
  RIDE_DRAFT_RETENTION_MS,
  EMPTY_RIDE_DRAFT_DIGEST,
  decodeRows,
  joinRideDraft,
  rideDraftDigest,
  type RideDraftAck,
  type RideDraftSummary,
  type RideDraftWrite,
} from './ride/ride-draft.ts';

export type RideDraftWriteResult =
  | { ok: true; ack: RideDraftAck }
  /** The server holds a different number of seconds than the write expects; the writer resends from `ack.sampleCount`. */
  | { ok: false; status: 409; reason: 'resend'; ack: RideDraftAck }
  /** Another tab or device continues this ride now, or holds a copy that differs from this writer's. */
  | { ok: false; status: 409; reason: 'taken-over' | 'diverged'; ack: RideDraftAck }
  /** The ride is saved or discarded already; nothing more to keep. */
  | { ok: false; status: 410; reason: 'saved' | 'discarded' }
  | { ok: false; status: 403; reason: 'limit'; error: string };

export type RideDraftSaveResult = ActivityImportResult | { ok: false; status: 404; error: string };

type ImportRide = (userId: number, input: unknown, options: { timeZone?: string }) => Promise<ActivityImportResult>;

type Dependencies = {
  db?: PrismaClient;
  importRide?: ImportRide;
  now?: () => number;
};

type Client = Pick<PrismaClient, 'activity' | 'rideDraft' | 'rideDraftChunk' | '$queryRaw' | '$executeRaw'>;
type LockedDraft = { id: number; status: string; sampleCount: number; digest: string; stateSec: number; stateDigest: string; writerId: string; rev: bigint };

/** Statuses of a ride still being recorded; `saved` and `discarded` mark a closed ride whose late writes are refused. */
const OPEN_STATUSES = ['running', 'paused', 'finished'];
/** How often a server save reloads a draft that grew while it was being saved. */
const SAVE_ATTEMPTS = 3;
const NOT_FOUND = { ok: false, status: 404, error: 'This ride is no longer saved online.' } as const;
const json = (value: unknown) => (value === undefined ? null : JSON.stringify(value));
const isUniqueViolation = (error: unknown) => !!error && typeof error === 'object' && 'code' in error && error.code === 'P2002';

/**
 * Keeps the server copy of each ride in progress current. Writes are append-only and prove which copy they continue:
 * each names the seconds the server should hold and their digest. The usual write is one SQL statement that moves the
 * draft forward only if it is exactly where this writer left it. Anything else (first write of a tab, retry, another
 * device, a gap) takes the draft's row lock and is decided in one place. See docs/RIDE-RECOVERY.md.
 */
export function createRideDraftService({ db = prisma, importRide, now = Date.now }: Dependencies = {}) {
  const importForUser: ImportRide = importRide ?? ((userId, input, options) => activityImportService.importForUser(userId, input, options));

  async function appendFast(userId: number, startedAtMs: number, write: RideDraftWrite, digest: string): Promise<boolean> {
    const toSec = write.fromSec + write.rows.length;
    const moved = await db.$queryRaw<Array<{ id: number }>>`
      WITH moved AS (
        UPDATE "RideDraft" SET
          "sampleCount" = ${toSec}, "digest" = ${digest}, "rev" = ${BigInt(write.rev)}, "savedAtMs" = ${BigInt(write.savedAtMs)}, "title" = ${write.title},
          "status" = COALESCE(${write.state?.status ?? null}::text, "status"),
          "stateJson" = COALESCE(${json(write.state)}::text, "stateJson"),
          "stateSec" = COALESCE(${write.state ? toSec : null}::int, "stateSec"),
          "stateDigest" = COALESCE(${write.state ? digest : null}::text, "stateDigest"),
          "structureJson" = COALESCE(${json(write.structure)}::text, "structureJson"),
          "updatedAt" = now()
        WHERE "athleteId" = ${userId} AND "startedAtMs" = ${BigInt(startedAtMs)} AND "writerId" = ${write.writerId}
          AND "status" IN ('running', 'paused', 'finished')
          AND "sampleCount" = ${write.fromSec} AND "digest" = ${write.digest} AND "rev" < ${BigInt(write.rev)}
        RETURNING "id"
      ), appended AS (
        INSERT INTO "RideDraftChunk" ("draftId", "startSec", "count", "data")
        SELECT "id", ${write.fromSec}::int, ${write.rows.length}::int, ${JSON.stringify(write.rows)}::text FROM moved WHERE ${write.rows.length}::int > 0
      )
      SELECT "id" FROM moved`;
    return moved.length === 1;
  }

  /** A late write from a tab that crashed after saving must not bring back a ride that is saved already. */
  async function savedActivity(client: Pick<PrismaClient, 'activity'>, userId: number, startedAtMs: number) {
    return client.activity.findFirst({
      where: { athleteId: userId, startedAt: new Date(startedAtMs), recordedWith: 'ride' },
      select: { id: true, sessionId: true },
    });
  }

  /**
   * Marks drafts closed: their seconds go, the row stays to refuse late writes until the retention period ends. The
   * draft row first, as every write locks it before its chunks.
   */
  async function close(client: Client, ids: number[], status: 'saved' | 'discarded') {
    await client.rideDraft.updateMany({ where: { id: { in: ids } }, data: { status, stateJson: '', structureJson: '' } });
    await client.rideDraftChunk.deleteMany({ where: { draftId: { in: ids } } });
  }

  async function lockDraft(client: Client, userId: number, startedAtMs: number): Promise<LockedDraft | undefined> {
    const [draft] = await client.$queryRaw<LockedDraft[]>`
      SELECT "id", "status", "sampleCount", "digest", "stateSec", "stateDigest", "writerId", "rev"
      FROM "RideDraft" WHERE "athleteId" = ${userId} AND "startedAtMs" = ${BigInt(startedAtMs)} FOR UPDATE`;
    return draft;
  }

  async function create(transaction: Client, userId: number, startedAtMs: number, write: RideDraftWrite, digest: string): Promise<RideDraftWriteResult> {
    const toSec = write.rows.length;
    if (await savedActivity(transaction, userId, startedAtMs)) return { ok: false, status: 410, reason: 'saved' };
    // Nothing is held for this ride yet: the writer sends it from the start.
    if (write.fromSec !== 0 || write.digest !== EMPTY_RIDE_DRAFT_DIGEST) return { ok: false, status: 409, reason: 'resend', ack: { sampleCount: 0 } };
    // One athlete's new drafts are counted one at a time, so parallel first writes can't pass the limit together.
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`ride-drafts:${userId}`}, 0))`;
    await transaction.rideDraft.deleteMany({ where: { athleteId: userId, updatedAt: { lt: new Date(now() - RIDE_DRAFT_RETENTION_MS) } } });
    if (await transaction.rideDraft.count({ where: { athleteId: userId, status: { in: OPEN_STATUSES } } }) >= RIDE_DRAFT_LIMIT) {
      return { ok: false, status: 403, reason: 'limit', error: 'Too many unsaved rides are kept online. Save or discard some so this one is kept online too.' };
    }
    await transaction.rideDraft.create({
      data: {
        athleteId: userId, startedAtMs: BigInt(startedAtMs), originSessionId: write.origin, title: write.title,
        status: write.state?.status ?? 'running', sampleCount: toSec, digest, writerId: write.writerId, rev: BigInt(write.rev), savedAtMs: BigInt(write.savedAtMs),
        stateJson: json(write.state) ?? '', stateSec: write.state ? toSec : 0, stateDigest: write.state ? digest : EMPTY_RIDE_DRAFT_DIGEST,
        structureJson: json(write.structure) ?? '',
        ...(toSec ? { chunks: { create: { startSec: 0, count: toSec, data: JSON.stringify(write.rows) } } } : {}),
      },
    });
    return { ok: true, ack: { sampleCount: toSec } };
  }

  async function appendLocked(userId: number, startedAtMs: number, write: RideDraftWrite, digest: string, attempt = 1): Promise<RideDraftWriteResult> {
    const toSec = write.fromSec + write.rows.length;
    try {
      return await db.$transaction(async (transaction): Promise<RideDraftWriteResult> => {
        const draft = await lockDraft(transaction, userId, startedAtMs);
        if (!draft) return create(transaction, userId, startedAtMs, write, digest);
        if (!OPEN_STATUSES.includes(draft.status)) return { ok: false, status: 410, reason: draft.status === 'discarded' ? 'discarded' : 'saved' };

        const ack = { sampleCount: draft.sampleCount };
        const sameWriter = draft.writerId === write.writerId;
        if (!sameWriter && !write.takeover) return { ok: false, status: 409, reason: 'taken-over', ack };
        // A delayed copy of an earlier write from this writer: the draft holds what it carries, or newer.
        if (sameWriter && BigInt(write.rev) <= draft.rev) return { ok: false, status: 409, reason: 'resend', ack };
        if (write.fromSec === draft.sampleCount) {
          // Same length, different seconds: two devices recorded this ride apart. The server keeps its copy.
          if (write.digest !== draft.digest) return { ok: false, status: 409, reason: 'diverged', ack };
        } else if (!sameWriter && write.fromSec === draft.stateSec && write.digest === draft.stateDigest) {
          // A device restored the last state and continues from it; the seconds after it came without a state (the
          // start of a backlog whose writer went away) and could not be restored anyway.
          await transaction.rideDraftChunk.deleteMany({ where: { draftId: draft.id, startSec: { gte: write.fromSec } } });
        } else {
          return { ok: false, status: 409, reason: 'resend', ack };
        }
        if (write.rows.length) {
          await transaction.rideDraftChunk.create({ data: { draftId: draft.id, startSec: write.fromSec, count: write.rows.length, data: JSON.stringify(write.rows) } });
        }
        await transaction.rideDraft.update({
          where: { id: draft.id },
          data: {
            sampleCount: toSec, digest, writerId: write.writerId, rev: BigInt(write.rev), savedAtMs: BigInt(write.savedAtMs), title: write.title,
            ...(write.state ? { status: write.state.status, stateJson: JSON.stringify(write.state), stateSec: toSec, stateDigest: digest } : {}),
            ...(write.structure ? { structureJson: JSON.stringify(write.structure) } : {}),
          },
        });
        return { ok: true, ack: { sampleCount: toSec } };
      });
    } catch (error) {
      // Two first writes raced to create the draft; the loser decides again against the winner's row.
      if (attempt === 1 && isUniqueViolation(error)) return appendLocked(userId, startedAtMs, write, digest, attempt + 1);
      throw error;
    }
  }

  async function loadFrom(client: Client, userId: number, startedAtMs: number): Promise<{ savedAtMs: number; recording: RideRecording } | null> {
    const draft = await client.rideDraft.findUnique({
      where: { athleteId_startedAtMs: { athleteId: userId, startedAtMs: BigInt(startedAtMs) } },
      select: { status: true, stateSec: true, savedAtMs: true, stateJson: true, structureJson: true },
    });
    if (!draft || !OPEN_STATUSES.includes(draft.status) || !draft.stateJson || !draft.structureJson) return null;
    const chunks = await client.rideDraftChunk.findMany({
      where: { draft: { athleteId: userId, startedAtMs: BigInt(startedAtMs) }, startSec: { lt: draft.stateSec } },
      orderBy: { startSec: 'asc' },
      select: { startSec: true, count: true, data: true },
    });
    const samples: RideSample[] = [];
    for (const chunk of chunks) {
      const decoded = chunk.startSec === samples.length ? decodeRows(JSON.parse(chunk.data), chunk.startSec) : null;
      if (!decoded || decoded.length !== chunk.count) return null;
      for (const sample of decoded) samples.push(sample);
    }
    if (samples.length !== draft.stateSec) return null;
    return joinRideDraft(JSON.parse(draft.stateJson), JSON.parse(draft.structureJson), samples, Number(draft.savedAtMs));
  }

  return {
    /** Stores a write from the recording browser. Safe to repeat and to receive out of order. */
    async append(userId: number, startedAtMs: number, write: RideDraftWrite): Promise<RideDraftWriteResult> {
      const digest = rideDraftDigest(write.digest, write.rows);
      if (!write.takeover && await appendFast(userId, startedAtMs, write, digest)) {
        return { ok: true, ack: { sampleCount: write.fromSec + write.rows.length } };
      }
      return appendLocked(userId, startedAtMs, write, digest);
    },

    /**
     * The athlete's unsaved drafts, newest first; `origin` narrows them to one ride page (a workout id, or null for
     * free ride). A ride is saved once: drafts of rides saved meanwhile (on another device, or by a save whose
     * cleanup didn't run) are closed here.
     */
    async list(userId: number, { origin }: { origin?: number | null } = {}): Promise<RideDraftSummary[]> {
      const drafts = await db.rideDraft.findMany({
        where: { athleteId: userId, ...(origin !== undefined ? { originSessionId: origin } : {}), status: { in: OPEN_STATUSES }, stateSec: { gt: 0 } },
        orderBy: { updatedAt: 'desc' },
        take: RIDE_DRAFT_LIMIT,
        select: { id: true, startedAtMs: true, originSessionId: true, title: true, status: true, stateSec: true, sampleCount: true, savedAtMs: true },
      });
      if (drafts.length === 0) return [];
      const saved = await db.activity.findMany({
        where: { athleteId: userId, recordedWith: 'ride', startedAt: { in: drafts.map((draft) => new Date(Number(draft.startedAtMs))) } },
        select: { startedAt: true },
      });
      const savedStarts = new Set(saved.map((activity) => activity.startedAt?.getTime()));
      const done = drafts.filter((draft) => savedStarts.has(Number(draft.startedAtMs)));
      if (done.length) await db.$transaction((transaction) => close(transaction, done.map((draft) => draft.id), 'saved'));
      return drafts.filter((draft) => !done.includes(draft)).map((draft) => ({
        startedAtMs: Number(draft.startedAtMs),
        originSessionId: draft.originSessionId,
        title: draft.title,
        status: draft.status as RideDraftSummary['status'],
        timerSec: draft.stateSec,
        heldSec: draft.sampleCount,
        savedAtMs: Number(draft.savedAtMs),
      }));
    },

    /** The whole recording as far as its last state, validated like a device checkpoint, or null. */
    load: (userId: number, startedAtMs: number) => loadFrom(db, userId, startedAtMs),

    /**
     * Discards a ride's server copy. The row stays as a marker, so a write still on its way from the recording tab
     * can't bring the ride back; it is created if no write arrived yet. `upToSec` discards a device's copy of that
     * length: a server copy holding more was continued on another device and stays (`kept`).
     */
    async remove(userId: number, startedAtMs: number, { upToSec }: { upToSec?: number } = {}): Promise<'discarded' | 'kept'> {
      const closeOrMark = () => db.$transaction(async (transaction): Promise<'discarded' | 'kept'> => {
        const draft = await lockDraft(transaction, userId, startedAtMs);
        if (draft) {
          if (!OPEN_STATUSES.includes(draft.status)) return 'discarded';
          if (upToSec !== undefined && draft.sampleCount > upToSec) return 'kept';
          await close(transaction, [draft.id], 'discarded');
          return 'discarded';
        }
        await transaction.rideDraft.create({
          data: {
            athleteId: userId, startedAtMs: BigInt(startedAtMs), originSessionId: null, title: '', status: 'discarded', sampleCount: 0,
            digest: EMPTY_RIDE_DRAFT_DIGEST, stateSec: 0, stateDigest: EMPTY_RIDE_DRAFT_DIGEST, writerId: '', rev: BigInt(0), savedAtMs: BigInt(0), stateJson: '', structureJson: '',
          },
        });
        return 'discarded';
      });
      return closeOrMark().catch((error: unknown) => (isUniqueViolation(error) ? closeOrMark() : Promise.reject(error)));
    },

    /**
     * Saves a draft as an activity without the device that recorded it: to the workout it was riding when that is
     * still open, otherwise as its own activity. It never holds up a write: one that lengthens the draft meanwhile
     * makes the importer refuse, and the longer copy is loaded and saved instead. The importer closes the draft, so
     * later writes are refused and their seconds stay on the device that recorded them. Saving again returns the
     * activity.
     */
    async save(
      userId: number,
      startedAtMs: number,
      { timeZone, workoutOpen }: { timeZone?: string; workoutOpen: (sessionId: number) => Promise<boolean> },
    ): Promise<RideDraftSaveResult> {
      for (let attempt = 1; ; attempt += 1) {
        const loaded = await loadFrom(db, userId, startedAtMs);
        if (!loaded) {
          const activity = await savedActivity(db, userId, startedAtMs);
          return activity?.sessionId != null ? { ok: true, activityId: activity.id, sessionId: activity.sessionId, duplicate: true } : NOT_FOUND;
        }
        const finished = finishRideCheckpoint(loaded.recording, loaded.savedAtMs);
        const target = rideSaveTarget(finished);
        const standalone = target !== null && !await workoutOpen(target.sessionId);
        const payload = toImportPayload(finished, { standalone });
        const localDay = timeZone ? dayKeyInZone(new Date(startedAtMs), timeZone) : payload.localDay;
        const result = await importForUser(userId, { ...payload, localDay }, { timeZone });
        // Writes arrive about once a minute, so a few attempts are plenty; the draft is whole for another try.
        if (result.ok || result.error !== RIDE_LONGER_ONLINE || attempt === SAVE_ATTEMPTS) return result;
      }
    },
  };
}

export const rideDraftService = createRideDraftService();
