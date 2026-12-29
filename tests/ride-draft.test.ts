import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../lib/generated/prisma/client.ts';
import { createActivityImportService, RIDE_LONGER_ONLINE } from '../lib/activity-import-service.ts';
import { createRideDraftService } from '../lib/ride-draft-service.ts';
import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import {
  advanceStep, createFreeRideRecording, createRecording, finishRecording, freeRidePlan, pauseRecording, restoreRecording, resumeRecording,
  startRecording, tick, toImportPayload, type RideReading, type RideRecording,
} from '../lib/ride/recorder.ts';
import { createRidePlan, type RidePlan } from '../lib/ride/ride-plan.ts';
import {
  EMPTY_RIDE_DRAFT_DIGEST, RIDE_DRAFT_ACCOUNT_HEADER, RIDE_DRAFT_KEEPALIVE_ROWS, RIDE_DRAFT_LIMIT, RIDE_DRAFT_MAX_BYTES, RIDE_DRAFT_MAX_ROWS,
  decodeRows, draftState, draftStructure, encodeSamples, fromAccountPage, joinRideDraft, parseRideDraftWrite, rideDraftDigest, type RideDraftWrite,
} from '../lib/ride/ride-draft.ts';
import {
  canContinueListedDraft, chooseRecovery, createRideSync, listRideCopies, RIDE_SYNC_INTERVAL_MS, RIDE_SYNC_NOTICE_SEC, type RideSyncState,
} from '../lib/ride/ride-sync.ts';
import { createSessionEditorBlock } from '../lib/session-editor.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const START = Date.UTC(2026, 11, 14, 17, 0, 0);
const reading = (second: number): RideReading => ({
  powerWatts: 180 + (second % 40), heartRateBpm: 120 + (second % 30), cadenceRpm: 88, speedMetersPerSecond: 9.5,
});

function workoutPlan(): RidePlan {
  const profile = createEmptyPerformanceProfile();
  const ftp = { ...profile, cycling: { ...profile.cycling, ftpWatts: 250 } };
  const warmup = createSessionEditorBlock({ kind: 'warmup', durationSec: 120, target: { metric: 'power' as const, mode: 'relative' as const, reference: 'ftp' as const, low: 50, high: 70 } });
  const work = createSessionEditorBlock({ kind: 'work', durationSec: 60, reps: 3, target: { metric: 'power' as const, mode: 'absolute' as const, reference: null, low: 280, high: 300 } });
  return createRidePlan([warmup, work], ftp);
}

/** What a device checkpoint keeps of a recording; the server copy must hold exactly this. */
function stored(recording: RideRecording) {
  return parseCheckpoint(serializeCheckpoint(recording, 0))!.recording;
}

/** A clock and timers the test advances by hand. */
function fakeTime(startMs = START) {
  let nowMs = startMs;
  let id = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  return {
    now: () => nowMs,
    setTimer: (run: () => void, ms: number) => {
      id += 1;
      timers.set(id, { at: nowMs + ms, run });
      return id;
    },
    clearTimer: (timer: unknown) => {
      timers.delete(timer as number);
    },
    /** Moves the clock and fires due timers in order. */
    advance(ms: number) {
      const until = nowMs + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        nowMs = Math.max(nowMs, due[1].at);
        due[1].run();
      }
      nowMs = until;
    },
  };
}

type Network = { mode: 'up' | 'down' | 'lose-response'; requests: number; keepalives: number; bytes: number };

/** The ride-draft API, routed straight to the service the way the route handlers do, over a network the test controls. */
function serverFor(service: ReturnType<typeof createRideDraftService>, userId: number, network: Network): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const match = /\/api\/athlete\/ride-drafts\/(\d+)$/.exec(url);
    assert.ok(match, url);
    const startedAtMs = Number(match[1]);
    network.requests += 1;
    if (init?.keepalive) network.keepalives += 1;
    if (network.mode === 'down') throw new TypeError('Failed to fetch');
    let response: Response;
    if (!fromAccountPage(new Headers(init?.headers).get(RIDE_DRAFT_ACCOUNT_HEADER), userId)) {
      response = Response.json({ reason: 'account' }, { status: 403 });
    } else if (init?.method === 'DELETE') {
      await service.remove(userId, startedAtMs);
      response = new Response(null, { status: 204 });
    } else {
      const text = String(init?.body);
      network.bytes += text.length;
      assert.ok(text.length <= RIDE_DRAFT_MAX_BYTES, `write of ${text.length} bytes`);
      if (init?.keepalive) assert.ok(text.length <= 64 * 1024, `keepalive write of ${text.length} bytes`);
      const parsed = parseRideDraftWrite(JSON.parse(text), startedAtMs);
      assert.ok(parsed.ok, 'the browser sends valid writes');
      assert.ok(decodeRows(parsed.value.rows, parsed.value.fromSec));
      const result = await service.append(userId, startedAtMs, parsed.value);
      response = result.ok ? Response.json(result.ack)
        : result.status === 409 ? Response.json({ ...result.ack, reason: result.reason }, { status: 409 })
          : Response.json({ reason: result.reason }, { status: result.status });
    }
    if (network.mode === 'lose-response') throw new TypeError('The connection was reset');
    return response;
  }) as typeof fetch;
}

async function settle() {
  for (let index = 0; index < 20; index += 1) await new Promise((resolve) => setImmediate(resolve));
}

/** Waits in real time for database work the sync started, up to five seconds. */
async function waitFor(check: () => boolean | Promise<boolean>) {
  for (let waited = 0; waited < 5000; waited += 20) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail('timed out');
}

/** Rides `seconds` more seconds, handing every change to the sync as the ride page does. */
async function ride(
  recording: RideRecording,
  plan: RidePlan,
  seconds: number,
  { sync, time, each }: { sync: ReturnType<typeof createRideSync>; time: ReturnType<typeof fakeTime>; each?: (second: number) => void | Promise<void> },
) {
  let current = recording;
  for (let second = 0; second < seconds; second += 1) {
    time.advance(1000);
    const next = tick(current, plan, time.now(), reading(current.timerSec));
    sync.update(next, { force: next.laps !== current.laps || next.status !== current.status });
    current = next;
    await each?.(second);
    await settle();
  }
  return current;
}

async function createAthlete(db: PrismaClient) {
  return db.user.create({ data: { email: `rider-${randomUUID()}@example.test`, name: 'Rider' } });
}

test('rows round-trip every sample field, and malformed rows or writes are refused', () => {
  const plan = freeRidePlan(250);
  let recording = startRecording(createFreeRideRecording(250, { courseId: 'lakeside' }), plan, START);
  for (let second = 1; second <= 30; second += 1) recording = tick(recording, plan, START + second * 1000, reading(second));
  const rows = encodeSamples(recording.samples);
  assert.deepEqual(decodeRows(rows, 0), recording.samples);
  assert.deepEqual(decodeRows(JSON.parse(JSON.stringify(rows.slice(10))), 10), recording.samples.slice(10));
  assert.equal(decodeRows([[1, 2, 3, 4, -1, null]], 0), null, 'distance never goes negative');
  assert.equal(decodeRows([[1, 2, 3, 4, 5]], 0), null);
  assert.equal(decodeRows([['1', 2, 3, 4, 5, null]], 0), null);

  const write = {
    writerId: randomUUID(), rev: 1, savedAtMs: START, fromSec: 0, digest: EMPTY_RIDE_DRAFT_DIGEST, rows, title: recording.sessionTitle, origin: null,
    state: draftState(recording), structure: draftStructure(recording),
  };
  assert.equal(parseRideDraftWrite(write, START).ok, true);
  assert.equal(parseRideDraftWrite({ ...write, digest: 'nope' }, START).ok, false);
  assert.equal(parseRideDraftWrite({ ...write, state: { ...write.state, biasPct: 99 }, structure: undefined }, START).ok, false,
    'a state is fully checked even when laps and segments stay on the server');
  const extra = parseRideDraftWrite({ ...write, state: { ...write.state, padding: 'x'.repeat(1000) }, structure: undefined }, START);
  assert.ok(extra.ok && !('padding' in extra.value.state!), 'only the fields a draft keeps are stored');

  // The digest tells copies apart by their seconds, wherever writes split them.
  const whole = rideDraftDigest(EMPTY_RIDE_DRAFT_DIGEST, rows);
  assert.equal(rideDraftDigest(rideDraftDigest(EMPTY_RIDE_DRAFT_DIGEST, rows.slice(0, 7)), rows.slice(7)), whole);
  assert.notEqual(rideDraftDigest(EMPTY_RIDE_DRAFT_DIGEST, [...rows.slice(0, -1), [...rows.at(-1)!.slice(0, 4), rows.at(-1)![4] + 0.001, rows.at(-1)![5]] as typeof rows[number]]), whole);
  assert.equal(rideDraftDigest(EMPTY_RIDE_DRAFT_DIGEST, []), EMPTY_RIDE_DRAFT_DIGEST);
  assert.equal(parseRideDraftWrite(write, START + 1).ok, false, 'a write names its own ride');
  assert.equal(parseRideDraftWrite({ ...write, fromSec: 1 }, START).ok, false, 'state must match the last row');
  assert.equal(parseRideDraftWrite({ ...write, rows: rows.slice(0, 10), state: undefined, structure: undefined }, START).ok, true, 'part of a backlog');
  assert.equal(parseRideDraftWrite({ ...write, state: undefined }, START).ok, false, 'structure only travels with a state');
  assert.equal(parseRideDraftWrite({ ...write, structure: { laps: [{ stepIndex: 0, startSec: 5, endSec: null }], segments: write.structure.segments } }, START).ok, false);
  assert.equal(parseRideDraftWrite({ ...write, writerId: 'x' }, START).ok, false);
  assert.equal(parseRideDraftWrite({ ...write, rows: Array.from({ length: RIDE_DRAFT_MAX_ROWS + 1 }, () => rows[0]) }, START).ok, false);
  assert.equal(parseRideDraftWrite({ ...write, state: { ...write.state, sessionTitle: 'Other' } }, START).ok, false);

  assert.deepEqual(joinRideDraft(write.state, write.structure, recording.samples, START)?.recording, stored(recording));
  assert.equal(joinRideDraft(write.state, write.structure, recording.samples.slice(1), START), null, 'missing seconds are never papered over');
  assert.deepEqual(joinRideDraft(write.state, write.structure, [...recording.samples, recording.samples[0]], START)?.recording, stored(recording),
    'seconds beyond the state wait for their part');
});

test('a full-length write stays within the body limits', () => {
  const plan = freeRidePlan(250);
  let recording = startRecording(createFreeRideRecording(250, { courseId: 'riverside' }), plan, START);
  for (let second = 1; second <= RIDE_DRAFT_MAX_ROWS + 5; second += 1) {
    recording = tick(recording, plan, START + second * 1000, { powerWatts: 1234.5678, heartRateBpm: 187, cadenceRpm: 112, speedMetersPerSecond: 15.555 });
  }
  const full = JSON.stringify({ rows: encodeSamples(recording.samples.slice(0, RIDE_DRAFT_MAX_ROWS)), state: draftState(recording), structure: draftStructure(recording) });
  assert.ok(full.length < RIDE_DRAFT_MAX_BYTES * 0.7, `${full.length} bytes`);
  const keepalive = JSON.stringify({ rows: encodeSamples(recording.samples.slice(0, RIDE_DRAFT_KEEPALIVE_ROWS)), state: draftState(recording), structure: draftStructure(recording) });
  assert.ok(keepalive.length < 60 * 1024, `${keepalive.length} bytes`);
  assert.ok(RIDE_DRAFT_KEEPALIVE_ROWS >= 5 * RIDE_SYNC_INTERVAL_MS / 1000, 'a closing page sends everything an interval leaves unsent');
});

test('a workout ride streams to the server once per interval and loads back exactly', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime();
    const states: RideSyncState[] = [];
    const sync = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => states.push(state) });
    const plan = workoutPlan();
    let recording = startRecording(createRecording(41, 'Threshold', plan), plan, time.now());
    recording = await ride(recording, plan, 300, { sync, time });
    recording = pauseRecording(recording, plan, time.now());
    sync.update(recording, { force: true });
    await settle();
    time.advance(30_000);
    recording = tick(recording, plan, time.now());
    sync.update(recording);
    await settle();
    recording = resumeRecording(recording, plan, time.now());
    sync.update(recording, { force: true });
    recording = advanceStep(await ride(recording, plan, 200, { sync, time }), plan, time.now());
    sync.update(recording, { force: true });
    // The forced step update can queue behind an in-flight database write.
    // Wait for that step without issuing another write or advancing the fake clock.
    await waitFor(async () => {
      const saved = (await service.load(user.id, recording.startedAtMs!))?.recording;
      return saved?.timerSec === recording.timerSec && saved.stepIndex === recording.stepIndex;
    });

    const loaded = await service.load(user.id, recording.startedAtMs!);
    assert.deepEqual(loaded?.recording, stored(recording));
    assert.equal(states.at(-1)?.kind, 'online');
    // About one write a minute plus forced writes at block changes and pause.
    assert.ok(network.requests <= 20, `${network.requests} writes for 500 s`);
    assert.ok(network.bytes / recording.timerSec < 400, `${Math.round(network.bytes / recording.timerSec)} bytes per second`);
    const chunks = await db.rideDraftChunk.findMany({ orderBy: { startSec: 'asc' } });
    let next = 0;
    for (const chunk of chunks) {
      assert.equal(chunk.startSec, next, 'chunks are contiguous and never overlap');
      next += chunk.count;
    }
    assert.equal(next, recording.timerSec);

    const [summary] = await service.list(user.id, { origin: 41 });
    assert.deepEqual(summary, {
      startedAtMs: recording.startedAtMs, originSessionId: 41, title: 'Threshold', status: 'running', timerSec: recording.timerSec, heldSec: recording.timerSec,
      savedAtMs: Number((await db.rideDraft.findFirstOrThrow()).savedAtMs),
    });
    assert.deepEqual(await service.list(user.id, { origin: null }), []);
  });
});

test('outages, lost answers and closing pages never lose or repeat a second', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime();
    const sync = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time });
    const plan = freeRidePlan(220);
    let random = 7;
    const chance = () => {
      random = (random * 1103515245 + 12345) % 2 ** 31;
      return random / 2 ** 31;
    };
    let recording = startRecording(createFreeRideRecording(220), plan, time.now());
    recording = await ride(recording, plan, 900, {
      sync, time,
      each: () => {
        const roll = chance();
        network.mode = roll < 0.15 ? 'down' : roll < 0.25 ? 'lose-response' : 'up';
        if (chance() < 0.05) sync.flushOnHide();
        if (chance() < 0.02) sync.online();
      },
    });
    network.mode = 'up';
    sync.online();
    assert.equal(await sync.flush(120_000), true);
    assert.ok(network.keepalives > 10, 'closing-page writes raced the regular ones');
    assert.deepEqual((await service.load(user.id, recording.startedAtMs!))?.recording, stored(recording));
    const counted = await db.rideDraftChunk.aggregate({ _sum: { count: true } });
    assert.equal(counted._sum.count, recording.timerSec);
  });
});

test('an hour offline uploads in parts once the connection returns', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const server = serverFor(service, user.id, network);
    /** Requests that still get through once the connection returns; then it drops again. */
    let allowance = Infinity;
    const time = fakeTime();
    const states: RideSyncState[] = [];
    const sync = createRideSync({
      athleteId: user.id,
      fetcher: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (network.mode === 'up' && allowance-- <= 0) throw new TypeError('Failed to fetch');
        return server(input, init);
      }) as typeof fetch,
      ...time,
      onState: (state) => states.push(state),
    });
    const plan = freeRidePlan(220);
    let recording = startRecording(createFreeRideRecording(220), plan, time.now());
    recording = await ride(recording, plan, 60, { sync, time });
    assert.equal(await sync.flush(30_000), true);
    const online = (await service.load(user.id, recording.startedAtMs!))!.recording;
    network.mode = 'down';
    recording = await ride(recording, plan, RIDE_DRAFT_MAX_ROWS * 2 + 100, { sync, time });
    assert.equal(states.at(-1)?.kind, 'offline');
    assert.ok(network.requests < 200, `${network.requests} attempts: retries back off`);
    assert.equal((await service.load(user.id, recording.startedAtMs!))?.recording.timerSec, online.timerSec);

    // The connection returns long enough for the first part only.
    network.mode = 'up';
    allowance = 1;
    sync.online();
    await waitFor(async () => (await db.rideDraft.findFirstOrThrow()).sampleCount > online.timerSec);
    await waitFor(() => allowance < 0);
    const midway = await service.load(user.id, recording.startedAtMs!);
    assert.equal(midway?.recording.timerSec, online.timerSec, 'until the backlog is complete the last whole state is served');

    allowance = Infinity;
    sync.online();
    assert.equal(await sync.flush(60_000), true);
    assert.deepEqual((await service.load(user.id, recording.startedAtMs!))?.recording, stored(recording));
  });
});

test('the server follows once a minute, and a closing page sends every second since', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime();
    const states: RideSyncState[] = [];
    const sync = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => states.push(state) });
    const plan = freeRidePlan(220);
    let recording = startRecording(createFreeRideRecording(220), plan, time.now());
    const onlineSec = async () => (await service.load(user.id, recording.startedAtMs!))?.recording.timerSec ?? 0;
    recording = await ride(recording, plan, 1, { sync, time });
    await waitFor(async () => await onlineSec() === 1);
    const first = network.requests;
    recording = await ride(recording, plan, 119, { sync, time });
    assert.equal(network.requests, first + 1, 'one write in the two minutes after the first');
    await waitFor(async () => await onlineSec() === 60);
    sync.flushOnHide();
    await waitFor(async () => await onlineSec() === recording.timerSec);

    // One lost write is retried well before the rider would be told.
    assert.equal(await sync.flush(30_000), true);
    network.mode = 'down';
    recording = await ride(recording, plan, 62, { sync, time });
    const offline = states.at(-1)!;
    assert.equal(offline.kind, 'offline');
    assert.ok(offline.kind === 'offline' && offline.behindSec < RIDE_SYNC_NOTICE_SEC);
    recording = await ride(recording, plan, 120, { sync, time });
    const still = states.at(-1)!;
    assert.ok(still.kind === 'offline' && still.behindSec >= RIDE_SYNC_NOTICE_SEC);
  });
});

test('another device continues the ride and the first one stops writing', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime();
    const laptopStates: RideSyncState[] = [];
    const laptop = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => laptopStates.push(state) });
    const plan = freeRidePlan(220);
    let onLaptop = startRecording(createFreeRideRecording(220), plan, time.now());
    onLaptop = await ride(onLaptop, plan, 120, { sync: laptop, time });
    assert.equal(await laptop.flush(30_000), true);

    // The laptop lid closes. The rider opens the ride on a tablet, which downloads the server copy and continues.
    const downloaded = await service.load(user.id, onLaptop.startedAtMs!);
    const tablet = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time });
    tablet.prime(onLaptop.startedAtMs!, downloaded!.recording.timerSec);
    let onTablet = resumeRecording(restoreRecording(downloaded!.recording), plan, time.now());
    tablet.update(onTablet, { force: true });
    onTablet = await ride(onTablet, plan, 200, { sync: tablet, time });

    // The laptop wakes up with its own later seconds: it must not overwrite the tablet's ride.
    onLaptop = await ride(onLaptop, plan, 30, { sync: laptop, time });
    await laptop.flush(30_000);
    assert.deepEqual(laptopStates.at(-1), { kind: 'stopped', reason: 'taken-over' });
    assert.equal(await tablet.flush(30_000), true);
    assert.deepEqual((await service.load(user.id, onTablet.startedAtMs!))?.recording, stored(onTablet));
  });
});

test('a closing-page write that overtakes a slow one is not another device', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const server = serverFor(service, user.id, { mode: 'up', requests: 0, keepalives: 0, bytes: 0 });
    /** Set to hold the next regular write back until released. */
    let hold = false;
    let release: () => void = () => undefined;
    let heldToSec = 0;
    const sync = createRideSync({
      athleteId: user.id, ...fakeTime(),
      fetcher: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (hold && !init?.keepalive) {
          hold = false;
          const write: RideDraftWrite = JSON.parse(String(init?.body));
          heldToSec = write.fromSec + write.rows.length;
          await new Promise<void>((resolve) => { release = resolve; });
        }
        return server(input, init);
      }) as typeof fetch,
    });
    const onlineSec = async () => (await service.load(user.id, START))?.recording.timerSec;
    sync.update(freeRide(10), { force: true });
    assert.equal(await sync.flush(30_000), true);
    await settle();
    hold = true;
    sync.update(freeRide(20), { force: true }); // sets off, and is slow to arrive
    assert.equal(heldToSec, 20);
    sync.update(freeRide(30));
    sync.flushOnHide(); // the tab is hidden, and this write arrives first
    await waitFor(async () => await onlineSec() === 30);
    release();
    sync.update(freeRide(40), { force: true });
    await waitFor(async () => sync.getState().kind === 'stopped' || await onlineSec() === 40);
    assert.equal(sync.getState().kind, 'online');
  });
});

const openDrafts = (db: PrismaClient, where: object = {}) => db.rideDraft.count({ where: { ...where, status: { in: ['running', 'paused', 'finished'] } } });

/** A direct write of a recording's seconds `fromSec`..`toSec` (default: all), as a tab would send it. */
function writeOf(recording: RideRecording, { writerId = randomUUID(), rev = 1, fromSec = 0, toSec = recording.timerSec, takeover = true }: {
  writerId?: string; rev?: number; fromSec?: number; toSec?: number; takeover?: boolean;
} = {}): RideDraftWrite {
  const complete = toSec === recording.timerSec;
  return {
    writerId, rev, savedAtMs: recording.lastTickAtMs ?? START, fromSec,
    digest: rideDraftDigest(EMPTY_RIDE_DRAFT_DIGEST, encodeSamples(recording.samples.slice(0, fromSec))),
    rows: encodeSamples(recording.samples.slice(fromSec, toSec)), title: recording.sessionTitle, origin: recording.sessionId,
    ...(complete ? { state: draftState(recording), structure: draftStructure(recording) } : {}),
    ...(takeover ? { takeover: true as const } : {}),
  };
}

function freeRide(seconds: number, startedAtMs = START, watts = 0) {
  const plan = freeRidePlan(220);
  let recording = startRecording(createFreeRideRecording(220), plan, startedAtMs);
  for (let second = 1; second <= seconds; second += 1) recording = tick(recording, plan, startedAtMs + second * 1000, { ...reading(second), powerWatts: 150 + watts + (second % 40) });
  return recording;
}

test('saving closes the draft, late writes cannot bring it back, and the server saves a draft without its device', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const imports = createActivityImportService({ db: db as never });
    const service = createRideDraftService({ db, importRide: (userId, input, options) => imports.importForUser(userId, input, options) });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime();
    const states: RideSyncState[] = [];
    const sync = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => states.push(state) });
    const plan = freeRidePlan(220);

    // Saved from the device: the importer closes the server copy and drops its seconds.
    let recording = startRecording(createFreeRideRecording(220), plan, time.now());
    recording = await ride(recording, plan, 95, { sync, time });
    recording = finishRecording(recording, plan, time.now());
    sync.update(recording, { force: true });
    assert.equal(await sync.flush(30_000), true);
    const saved = await imports.importForUser(user.id, toImportPayload(recording), { timeZone: 'Europe/Oslo' });
    assert.equal(saved.ok, true);
    assert.equal(await openDrafts(db), 0);
    assert.equal(await db.rideDraftChunk.count(), 0);

    // A tab that crashed before it learned of the save comes back and writes the whole ride again.
    const stale = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => states.push(state) });
    stale.update(recording, { force: true });
    await waitFor(() => states.at(-1)?.kind === 'stopped');
    assert.deepEqual(states.at(-1), { kind: 'stopped', reason: 'saved-elsewhere' });
    assert.equal(await openDrafts(db), 0);

    // Kept online only: the laptop died mid-ride. The rider saves it from another device, twice.
    const other = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time });
    time.advance(3_600_000);
    let lost = startRecording(createFreeRideRecording(220), plan, time.now());
    lost = await ride(lost, plan, 240, { sync: other, time });
    assert.equal(await other.flush(30_000), true);
    const result = await service.save(user.id, lost.startedAtMs!, { timeZone: 'Europe/Oslo', workoutOpen: async () => false });
    assert.ok(result.ok);
    const activity = await db.activity.findFirstOrThrow({ where: { startedAt: new Date(lost.startedAtMs!) } });
    assert.equal(activity.durationSec, lost.timerSec);
    assert.equal(await openDrafts(db), 0);
    assert.deepEqual(await service.save(user.id, lost.startedAtMs!, { workoutOpen: async () => false }),
      { ok: true, activityId: activity.id, sessionId: activity.sessionId, duplicate: true }, 'a repeated save answers with the saved activity');

    // A draft left open beside its saved activity is closed when listed.
    const leftover = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time });
    time.advance(3_600_000);
    let twice = startRecording(createFreeRideRecording(220), plan, time.now());
    twice = await ride(twice, plan, 40, { sync: leftover, time });
    assert.equal(await leftover.flush(30_000), true);
    assert.ok((await imports.importForUser(user.id, toImportPayload(finishRecording(twice, plan, time.now())))).ok);
    await db.rideDraft.updateMany({ where: { startedAtMs: BigInt(twice.startedAtMs!) }, data: { status: 'running' } });
    assert.equal(await openDrafts(db), 1);
    assert.deepEqual(await service.list(user.id), []);
    assert.equal(await openDrafts(db), 0);
  });
});

test('a write that arrives while the server saves the ride is saved with it, never cut off', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const imports = createActivityImportService({ db: db as never });
    let arrive: () => Promise<unknown> = async () => undefined;
    const service = createRideDraftService({
      db,
      importRide: async (userId, input, options) => {
        // The write arrives while the activity is being made, and doesn't wait for it.
        await arrive();
        return imports.importForUser(userId, input, options);
      },
    });
    const writerId = randomUUID();
    assert.ok((await service.append(user.id, START, writeOf(freeRide(120), { writerId }))).ok);
    const later = freeRide(130);
    let during: Awaited<ReturnType<typeof service.append>> | undefined;
    arrive = async () => {
      arrive = async () => undefined;
      during = await service.append(user.id, START, writeOf(later, { writerId, rev: 2, fromSec: 120, takeover: false }));
    };
    const saved = await service.save(user.id, START, { workoutOpen: async () => false });
    assert.ok(saved.ok, JSON.stringify(saved));
    assert.ok(during?.ok, 'the save never holds up a write');
    assert.equal((await db.activity.findFirstOrThrow()).durationSec, 130, 'the longer copy is loaded and saved');
    assert.deepEqual(await service.append(user.id, START, writeOf(freeRide(140), { writerId, rev: 3, fromSec: 130, takeover: false })), { ok: false, status: 410, reason: 'saved' },
      'the recording device learns the ride is saved and keeps its later seconds');
    assert.equal(await openDrafts(db), 0);
    assert.equal(await db.rideDraftChunk.count(), 0);

    // Written to during every attempt, the copy online is left whole for the next try.
    const next = START + 3_600_000;
    assert.ok((await service.append(user.id, next, writeOf(freeRide(120, next), { writerId }))).ok);
    let seconds = 120;
    let rev = 1;
    arrive = async () => {
      const fromSec = seconds;
      seconds += 10;
      rev += 1;
      assert.ok((await service.append(user.id, next, writeOf(freeRide(seconds, next), { writerId, rev, fromSec, takeover: false }))).ok);
    };
    assert.deepEqual(await service.save(user.id, next, { workoutOpen: async () => false }), { ok: false, status: 409, error: RIDE_LONGER_ONLINE });
    assert.equal((await service.load(user.id, next))?.recording.timerSec, seconds);
    arrive = async () => undefined;
    assert.ok((await service.save(user.id, next, { workoutOpen: async () => false })).ok);
    assert.equal((await db.activity.findFirstOrThrow({ where: { startedAt: new Date(next) } })).durationSec, seconds);
  });
});

test('a shorter copy cannot be saved over a longer one kept online', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const imports = createActivityImportService({ db: db as never });
    const service = createRideDraftService({ db, importRide: (userId, input, options) => imports.importForUser(userId, input, options) });
    const shortCopy = (startedAtMs: number) => toImportPayload(finishRecording(freeRide(95, startedAtMs), freeRidePlan(220), startedAtMs + 96_000));
    const writerId = randomUUID();
    assert.ok((await service.append(user.id, START, writeOf(freeRide(200), { writerId }))).ok);
    // The laptop tries to save its 95 seconds of the ride the tablet went on with.
    assert.deepEqual(await imports.importForUser(user.id, shortCopy(START)), { ok: false, status: 409, error: RIDE_LONGER_ONLINE });
    assert.equal(await db.activity.count(), 0);
    assert.ok((await service.append(user.id, START, writeOf(freeRide(210), { writerId, rev: 2, fromSec: 200, takeover: false }))).ok);
    assert.ok((await service.save(user.id, START, { workoutOpen: async () => false })).ok);
    assert.equal((await db.activity.findFirstOrThrow()).durationSec, 210);
    const again = await imports.importForUser(user.id, shortCopy(START));
    assert.ok(again.ok && again.duplicate, 'the laptop then learns the ride is saved');

    // Discarding the copy online lets the shorter one be saved instead.
    const next = START + 3_600_000;
    assert.ok((await service.append(user.id, next, writeOf(freeRide(200, next)))).ok);
    await service.remove(user.id, next);
    assert.ok((await imports.importForUser(user.id, shortCopy(next))).ok);
  });
});

test('a discarded ride stays discarded whatever arrives late', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const recording = freeRide(60);
    const writerId = randomUUID();
    assert.ok((await service.append(user.id, START, writeOf(recording, { writerId, toSec: 50 }))).ok);
    await service.remove(user.id, START);
    assert.deepEqual(await service.append(user.id, START, writeOf(recording, { writerId, rev: 2, fromSec: 50, takeover: false })), { ok: false, status: 410, reason: 'discarded' });
    assert.deepEqual(await service.append(user.id, START, writeOf(recording)), { ok: false, status: 410, reason: 'discarded' });
    assert.equal(await service.load(user.id, START), null);
    assert.equal(await db.rideDraftChunk.count(), 0);

    // Discarding a device's leftover copy keeps a longer one another device went on recording.
    assert.ok((await service.append(user.id, START + 2, writeOf(freeRide(90, START + 2)))).ok);
    assert.equal(await service.remove(user.id, START + 2, { upToSec: 60 }), 'kept');
    assert.equal((await service.load(user.id, START + 2))?.recording.timerSec, 90);
    assert.equal(await service.remove(user.id, START + 2, { upToSec: 90 }), 'discarded');

    // Discarded before its first write arrived: the write that was on its way is refused too.
    await service.remove(user.id, START + 1);
    assert.deepEqual(await service.append(user.id, START + 1, writeOf(freeRide(10, START + 1))), { ok: false, status: 410, reason: 'discarded' });
    assert.equal(await service.remove(user.id, START + 1), 'discarded');
    assert.deepEqual(await service.list(user.id), []);
  });
});

test('two devices that recorded the same ride apart never mix their seconds', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime();
    const plan = freeRidePlan(220);
    const laptopStates: RideSyncState[] = [];
    const tabletStates: RideSyncState[] = [];
    const laptop = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => laptopStates.push(state) });
    let onLaptop = startRecording(createFreeRideRecording(220), plan, time.now());
    onLaptop = await ride(onLaptop, plan, 120, { sync: laptop, time });
    assert.equal(await laptop.flush(30_000), true);

    // A tablet restores the server copy, but its first write is held up; the laptop never stopped and writes first.
    const downloaded = (await service.load(user.id, onLaptop.startedAtMs!))!.recording;
    const tablet = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => tabletStates.push(state) });
    tablet.prime(onLaptop.startedAtMs!, downloaded.timerSec);
    let onTablet = resumeRecording(restoreRecording(downloaded), plan, time.now());
    for (let second = 0; second < 60; second += 1) {
      time.advance(1000);
      onTablet = tick(onTablet, plan, time.now(), { ...reading(onTablet.timerSec), powerWatts: 300 });
      onLaptop = tick(onLaptop, plan, time.now(), reading(onLaptop.timerSec));
    }
    laptop.update(onLaptop, { force: true });
    assert.equal(await laptop.flush(30_000), true);
    tablet.update(onTablet, { force: true });
    await waitFor(() => tabletStates.at(-1)?.kind === 'stopped');
    assert.deepEqual(tabletStates.at(-1), { kind: 'stopped', reason: 'taken-over' });
    assert.deepEqual((await service.load(user.id, onLaptop.startedAtMs!))?.recording, stored(onLaptop), 'the server copy is one device\'s ride, whole');

    // A takeover is only granted to a writer holding exactly the server's seconds; a delayed first write isn't.
    const delayed = writeOf(onTablet, { fromSec: 120 });
    assert.equal((await service.append(user.id, START, delayed)).ok, false);
    assert.equal((await db.rideDraft.findFirstOrThrow()).sampleCount, onLaptop.timerSec);
  });
});

test('a device restoring a ride whose backlog was cut short continues from the last whole state', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const recording = freeRide(5000);
    const writerId = randomUUID();
    // The first device kept 600 seconds online with their state, then a backlog part without one, then went away.
    const first = freeRide(600);
    assert.ok((await service.append(user.id, START, writeOf(first, { writerId }))).ok);
    assert.ok((await service.append(user.id, START, writeOf(recording, { writerId, rev: 2, fromSec: 600, toSec: 600 + RIDE_DRAFT_MAX_ROWS, takeover: false }))).ok);
    const [summary] = await service.list(user.id);
    assert.equal(summary.timerSec, 600, 'the list offers what can be restored');
    assert.equal(summary.heldSec, 600 + RIDE_DRAFT_MAX_ROWS, 'and says what a discard would remove');
    const restored = (await service.load(user.id, START))!.recording;
    assert.equal(restored.timerSec, 600);

    // The tablet continues from there; the seconds after the state could not be restored and give way.
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime(restored.lastTickAtMs!);
    const states: RideSyncState[] = [];
    const tablet = createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time, onState: (state) => states.push(state) });
    tablet.prime(START, summary.timerSec);
    let onTablet = resumeRecording(restoreRecording(restored), freeRidePlan(220), time.now());
    tablet.update(onTablet, { force: true });
    onTablet = await ride(onTablet, freeRidePlan(220), 30, { sync: tablet, time });
    assert.equal(await tablet.flush(30_000), true);
    assert.notEqual(states.at(-1)?.kind, 'stopped');
    assert.deepEqual((await service.load(user.id, START))?.recording, stored(onTablet));

    // The first device's late backlog part no longer fits anywhere.
    assert.equal((await service.append(user.id, START, writeOf(recording, { writerId, rev: 3, fromSec: 600 + RIDE_DRAFT_MAX_ROWS, takeover: false }))).ok, false);
  });
});

test('a delayed copy of an earlier write never replaces newer state', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await createAthlete(db);
    const service = createRideDraftService({ db });
    const plan = freeRidePlan(220);
    const running = freeRide(40);
    const writerId = randomUUID();
    assert.ok((await service.append(user.id, START, writeOf(running, { writerId }))).ok);
    const paused = pauseRecording(running, plan, START + 41_000);
    const resumed = resumeRecording(paused, plan, START + 60_000);
    const pauseWrite = writeOf(paused, { writerId, rev: 2, fromSec: 40, takeover: false });
    assert.ok((await service.append(user.id, START, writeOf(resumed, { writerId, rev: 3, fromSec: 40, takeover: false }))).ok);
    assert.deepEqual(await service.append(user.id, START, pauseWrite), { ok: false, status: 409, reason: 'resend', ack: { sampleCount: resumed.timerSec } });
    assert.equal((await service.load(user.id, START))?.recording.status, 'running');
  });
});

test('a ride whose sign-in cannot be confirmed keeps trying and catches up', async () => {
  const time = fakeTime();
  const writes: RideDraftWrite[] = [];
  let signedIn = false;
  const sync = createRideSync({
    athleteId: 7, ...time,
    fetcher: (async (_input: RequestInfo | URL, init?: RequestInit) => {
      writes.push(JSON.parse(String(init?.body)));
      return signedIn ? Response.json({ sampleCount: 30 }) : Response.json({}, { status: 401 });
    }) as typeof fetch,
  });
  sync.prime(START, 10);
  sync.update(freeRide(20), { force: true });
  await settle();
  assert.equal(sync.getState().kind, 'signed-out');
  // It retries by itself, and a closing page still gets its one last write.
  time.advance(2000);
  await settle();
  sync.flushOnHide();
  await settle();
  assert.equal(writes.length, 3);
  assert.equal(sync.getState().kind, 'signed-out');
  // A pause or finish goes out at once, from where the server left off.
  signedIn = true;
  sync.update(freeRide(30), { force: true });
  await settle();
  assert.equal(writes[3].fromSec, 10);
  assert.equal(writes[3].rows.length, 20);
  assert.deepEqual(sync.getState(), { kind: 'online', syncedAtMs: time.now(), behindSec: 0 });
});

test('a page left open after switching accounts writes nothing into the other account', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const [first, second] = await Promise.all([createAthlete(db), createAthlete(db)]);
    const service = createRideDraftService({ db });
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const time = fakeTime();
    const states: RideSyncState[] = [];
    // The page was opened for the first account; the second one is signed in now.
    const sync = createRideSync({ athleteId: first.id, fetcher: serverFor(service, second.id, network), ...time, onState: (state) => states.push(state) });
    await ride(startRecording(createFreeRideRecording(220), freeRidePlan(220), time.now()), freeRidePlan(220), 20, { sync, time });
    await waitFor(() => states.at(-1)?.kind === 'stopped');
    assert.deepEqual(states.at(-1), { kind: 'stopped', reason: 'other-account' });
    assert.equal(await db.rideDraft.count(), 0);
  });
});

test('the ride routes refuse a page that belongs to another account', () => {
  assert.equal(fromAccountPage('7', 7), true);
  assert.equal(fromAccountPage('8', 7), false);
  assert.equal(fromAccountPage(null, 7), false);
  assert.equal(fromAccountPage('07', 7), false);
});

test('continue opens the online ride the rider chose, and never over another ride on this device', () => {
  const draft = (startedAtMs: number, timerSec: number) => ({ startedAtMs, originSessionId: null, title: 'Free ride', status: 'paused' as const, timerSec, heldSec: timerSec, savedAtMs: startedAtMs });
  const drafts = [draft(3, 50), draft(2, 40), draft(1, 30)];
  assert.deepEqual(chooseRecovery(undefined, drafts), { use: 'online', draft: drafts[0] });
  assert.deepEqual(chooseRecovery(undefined, drafts, 1), { use: 'online', draft: drafts[2] });
  assert.deepEqual(chooseRecovery({ recording: { startedAtMs: 1, timerSec: 10 } }, drafts, 1), { use: 'online', draft: drafts[2] });
  assert.deepEqual(chooseRecovery({ recording: { startedAtMs: 9, timerSec: 10 } }, drafts, 1), { use: 'local', onlineSec: null });
  assert.deepEqual(chooseRecovery({ recording: { startedAtMs: 9, timerSec: 10 }, savedSessionId: 4 }, drafts, 1), { use: 'online', draft: drafts[2] });
});

test('a count the server never confirmed for this recording is not where writes continue', async () => {
  const bodies: RideDraftWrite[] = [];
  const states: RideSyncState[] = [];
  const time = fakeTime();
  const sync = createRideSync({
    athleteId: 1, ...time, onState: (state) => states.push(state),
    fetcher: (async (_input: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return Response.json({ sampleCount: 40, reason: 'resend' }, { status: 409 });
    }) as typeof fetch,
  });
  const recording = freeRide(30);
  // The page fell back to this device's copy after the longer online one failed to download.
  sync.prime(START, 40);
  sync.update(recording, { force: true });
  await settle();
  assert.equal(bodies[0].fromSec, 30);
  assert.equal(parseRideDraftWrite(bodies[0], START).ok, true);
  assert.deepEqual(states.at(-1), { kind: 'stopped', reason: 'taken-over' }, 'the longer copy is another device\'s');
});

test('a late answer never replaces why this page stopped syncing', async () => {
  let answer: (response: Response) => void = () => undefined;
  const states: RideSyncState[] = [];
  const sync = createRideSync({
    athleteId: 1, ...fakeTime(), onState: (state) => states.push(state),
    fetcher: (() => new Promise<Response>((resolve) => { answer = resolve; })) as typeof fetch,
  });
  sync.update(freeRide(30), { force: true });
  sync.stop('discarded');
  answer(Response.json({ reason: 'discarded' }, { status: 410 }));
  await settle();
  assert.deepEqual(states.at(-1), { kind: 'stopped', reason: 'discarded' });
});

test('an answer that stops halfway is given up on and the write sent again', async () => {
  for (const status of [200, 403]) {
    const time = fakeTime();
    let writes = 0;
    const sync = createRideSync({
      athleteId: 1, ...time,
      fetcher: (async (_input: RequestInfo | URL, init?: RequestInit) => {
        writes += 1;
        if (writes > 1) return Response.json({ sampleCount: 30 });
        // The status arrives, but the body never ends unless the request is aborted.
        const body = new ReadableStream({ start: (stream) => init!.signal!.addEventListener('abort', () => stream.error(init!.signal!.reason)) });
        return new Response(body, { status });
      }) as typeof fetch,
    });
    sync.update(freeRide(30), { force: true });
    await settle();
    time.advance(20_000);
    await settle();
    assert.equal(sync.getState().kind, 'offline', `still waiting on a ${status} answer`);
    time.advance(2000);
    await settle();
    assert.deepEqual([writes, sync.getState().kind], [2, 'online']);
  }
});

test('a whole answer counts even when the time limit passed while it was on its way', async () => {
  const time = fakeTime();
  const sync = createRideSync({
    athleteId: 1, ...time,
    fetcher: (async () => {
      time.advance(20_000);
      return Response.json({ sampleCount: 30 });
    }) as typeof fetch,
  });
  sync.update(freeRide(30), { force: true });
  await settle();
  assert.equal(sync.getState().kind, 'online');
});

test('drafts are private, limited, expire, and go with the account', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const [rider, other] = await Promise.all([createAthlete(db), createAthlete(db)]);
    let clock = START;
    const service = createRideDraftService({ db, now: () => clock });
    const write = (startedAtMs: number) => writeOf(freeRide(1, startedAtMs));
    assert.equal((await service.append(rider.id, START, write(START))).ok, true);
    assert.equal(await service.load(other.id, START), null, 'another athlete cannot read it');
    assert.equal((await service.append(other.id, START, write(START))).ok, true, 'the same start instant is a different ride for another athlete');
    await service.remove(other.id, START);
    assert.equal(await openDrafts(db, { athleteId: rider.id }), 1, 'nor remove it');

    for (let index = 1; index < RIDE_DRAFT_LIMIT; index += 1) assert.equal((await service.append(rider.id, START + index, write(START + index))).ok, true);
    const refused = await service.append(rider.id, START + 99, write(START + 99));
    assert.equal(!refused.ok && refused.status, 403);
    await service.remove(rider.id, START + 1);
    assert.equal((await service.append(rider.id, START + 99, write(START + 99))).ok, true, 'a discarded ride makes room');

    clock = START + 31 * 24 * 60 * 60 * 1000;
    await db.rideDraft.updateMany({ where: { athleteId: rider.id }, data: { updatedAt: new Date(START) } });
    assert.equal((await service.append(rider.id, clock, write(clock))).ok, true, 'month-old drafts make room');
    assert.equal(await db.rideDraft.count({ where: { athleteId: rider.id } }), 1);

    await db.user.delete({ where: { id: rider.id } });
    assert.equal(await db.rideDraft.count({ where: { athleteId: rider.id } }), 0);
    assert.equal(await db.rideDraftChunk.count({ where: { draft: { athleteId: rider.id } } }), 0);
  });
});

test('first writes of many rides at once still respect the limit', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const rider = await createAthlete(db);
    const service = createRideDraftService({ db });
    const results = await Promise.all(Array.from({ length: RIDE_DRAFT_LIMIT + 8 }, (_, index) => service.append(rider.id, START + index, writeOf(freeRide(1, START + index)))));
    assert.equal(results.filter((result) => result.ok).length, RIDE_DRAFT_LIMIT);
    assert.equal(await openDrafts(db), RIDE_DRAFT_LIMIT);
  });
});

test('many riders keep their rides online at once', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const riders = 40;
    const seconds = 180;
    const service = createRideDraftService({ db });
    const users = await Promise.all(Array.from({ length: riders }, () => createAthlete(db)));
    const time = fakeTime();
    const plan = freeRidePlan(220);
    const network: Network = { mode: 'up', requests: 0, keepalives: 0, bytes: 0 };
    const syncs = users.map((user) => createRideSync({ athleteId: user.id, fetcher: serverFor(service, user.id, network), ...time }));
    let recordings = users.map((_, index) => startRecording(createFreeRideRecording(220), plan, time.now() + index));
    const started = performance.now();
    for (let second = 0; second < seconds; second += 1) {
      time.advance(1000);
      recordings = recordings.map((recording, index) => {
        const next = tick(recording, plan, time.now() + index, reading(recording.timerSec));
        syncs[index].update(next);
        return next;
      });
      await settle();
    }
    const flushed = await Promise.all(syncs.map((sync) => sync.flush(60_000)));
    const elapsedMs = performance.now() - started;
    assert.ok(flushed.every(Boolean));
    for (const [index, user] of users.entries()) {
      assert.deepEqual((await service.load(user.id, recordings[index].startedAtMs!))?.recording, stored(recordings[index]));
    }
    const perWrite = elapsedMs / network.requests;
    assert.ok(network.requests <= riders * (seconds / 10 + 2), `${network.requests} writes`);
    // Local PostgreSQL: the append path stays a few milliseconds per write while many riders write together.
    assert.ok(perWrite < 50, `${perWrite.toFixed(1)} ms per write`);
  });
});

const listDraft = (startedAtMs: number, timerSec: number, originSessionId: number | null = null) => (
  { startedAtMs, originSessionId, title: 'Ride', status: 'paused' as const, timerSec, heldSec: timerSec, savedAtMs: startedAtMs }
);
const deviceRide = (startedAtMs: number, timerSec: number, sessionId: number | null = null, savedSessionId?: number) => (
  { recording: { startedAtMs, timerSec, sessionId }, savedSessionId }
);

test('the unsaved rides list shows the longer of the two copies of a ride', () => {
  const device = [deviceRide(1, 30)];
  const longer = listDraft(1, 31);
  assert.deepEqual(listRideCopies(device, [longer]), { stored: [], online: [longer] });
  assert.deepEqual(listRideCopies(device, [listDraft(1, 30)]), { stored: device, online: [] });
  assert.deepEqual(listRideCopies(device, [listDraft(1, 29)]), { stored: device, online: [] });
  assert.deepEqual(listRideCopies(device, null), { stored: device, online: [] });
});

test('the unsaved rides list leaves out the ride open on the page', () => {
  const device = [deviceRide(1, 30), deviceRide(2, 30, 7)];
  const drafts = [listDraft(3, 10), listDraft(4, 10, 7)];
  assert.deepEqual(listRideCopies(device, drafts), { stored: device, online: drafts });
  assert.deepEqual(listRideCopies(device, drafts, null), { stored: [device[1]], online: [drafts[1]] });
  assert.deepEqual(listRideCopies(device, drafts, 7), { stored: [device[0]], online: [drafts[0]] });
  // A longer copy opened from the page's ride stays hidden, and so does not replace a device entry shown here.
  assert.deepEqual(listRideCopies([deviceRide(5, 10, 8)], [listDraft(5, 20, 7)], 7).stored.length, 1);
});

test('continuing a listed online ride never replaces another unsaved ride on its page', () => {
  assert.equal(canContinueListedDraft(listDraft(1, 30), [], undefined), true);
  assert.equal(canContinueListedDraft(listDraft(1, 30), [deviceRide(1, 10)], undefined), true);
  assert.equal(canContinueListedDraft(listDraft(1, 30), [deviceRide(2, 10)], undefined), false);
  assert.equal(canContinueListedDraft(listDraft(1, 30), [deviceRide(2, 10, null, 81)], undefined), true);
  assert.equal(canContinueListedDraft(listDraft(1, 30, 7), [deviceRide(2, 10)], 'planned'), true);
  assert.equal(canContinueListedDraft(listDraft(1, 30, 7), [], 'completed'), false);
  assert.equal(canContinueListedDraft(listDraft(1, 30, 7), [], undefined), false);
});
