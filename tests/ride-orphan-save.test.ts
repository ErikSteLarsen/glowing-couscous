import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecording, finishRecording, startRecording, tick } from '../lib/ride/recorder.ts';
import { createRidePlan } from '../lib/ride/ride-plan.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { rideStorageKey, saveStoredRide } from '../lib/ride/recording-store.ts';
import { SAVE_ATTEMPT_TIMEOUT_MS } from '../lib/ride/ride-upload.ts';

const store = new Map<string, string>();
Object.assign(globalThis, {
  window: {},
  localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value), removeItem: (key: string) => store.delete(key) },
});

function finishedRide() {
  const ride = createRidePlan([], createEmptyPerformanceProfile());
  const start = Date.UTC(2026, 10, 20, 7);
  let rec = startRecording(createRecording(404, 'Deleted session', ride), ride, start);
  rec = tick(rec, ride, start + 5000, { powerWatts: 200, heartRateBpm: null, cadenceRpm: 90, speedMetersPerSecond: 9 });
  return finishRecording(rec, ride, start + 5000);
}

test('saving an orphaned ride posts it without its session and clears the checkpoint', async () => {
  const recording = finishedRide();
  store.set(rideStorageKey(3, 404), 'checkpoint');
  const bodies: Array<Record<string, unknown>> = [];
  const result = await saveStoredRide(3, recording, { standalone: true }, async (url, init) => {
    assert.equal(url, '/api/activity-imports');
    assert.equal(new Headers(init?.headers).get('X-Ride-Athlete'), '3');
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json({ ok: true, activityId: 9, sessionId: 81, duplicate: false }, { status: 201 });
  });
  assert.deepEqual(result, { ok: true, sessionId: 81, duplicate: false });
  assert.equal('plannedSessionId' in bodies[0], false);
  assert.equal(bodies[0].sport, 'BIKING');
  assert.equal(store.has(rideStorageKey(3, 404)), false);
});

test('a failed save keeps the checkpoint and reports the server error', async () => {
  store.set(rideStorageKey(3, 404), 'checkpoint');
  const result = await saveStoredRide(3, finishedRide(), { standalone: true }, async () => Response.json({ error: 'Account not found.' }, { status: 404 }));
  assert.deepEqual(result, { ok: false, error: 'Account not found.' });
  assert.equal(store.has(rideStorageKey(3, 404)), true);
  const offline = await saveStoredRide(3, finishedRide(), { standalone: true }, async () => { throw new TypeError('offline'); });
  assert.equal(offline.ok, false);
  assert.equal(store.has(rideStorageKey(3, 404)), true);
});

test('an unsaved ride saves to its own workout, on the day it was ridden', async () => {
  const bodies: Array<Record<string, unknown>> = [];
  await saveStoredRide(3, finishedRide(), { standalone: false }, async (_url, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json({ ok: true, activityId: 9, sessionId: 404, duplicate: false }, { status: 201 });
  });
  assert.equal(bodies[0].plannedSessionId, 404);
  assert.match(String(bodies[0].localDay), /^2026-11-(19|20|21)$/);
});

test('a timeout and invalid acknowledgments retain the same recording until a duplicate is confirmed', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const recording = finishedRide();
  const key = rideStorageKey(3, 404);
  store.set(key, 'checkpoint');
  const bodies: unknown[] = [];
  const pending = saveStoredRide(3, recording, { standalone: true }, async (_url, init) => {
    bodies.push(init?.body);
    return new Promise<never>(() => undefined);
  });
  t.mock.timers.tick(SAVE_ATTEMPT_TIMEOUT_MS);
  assert.deepEqual(await pending, { ok: false, error: 'Tempo did not answer in time.' });
  assert.equal(store.get(key), 'checkpoint');

  for (const sessionId of [0, -1, 1.5, '81', 2_147_483_648, Number.MAX_SAFE_INTEGER + 1]) {
    const result = await saveStoredRide(3, recording, { standalone: true }, async () => Response.json({ sessionId }));
    assert.equal(result.ok, false);
    assert.equal(store.get(key), 'checkpoint');
  }
  const retry = await saveStoredRide(3, recording, { standalone: true }, async (_url, init) => {
    bodies.push(init?.body);
    return Response.json({ sessionId: 81, duplicate: true });
  });
  assert.deepEqual(retry, { ok: true, sessionId: 81, duplicate: true });
  assert.equal(bodies[0], bodies[1]);
  assert.equal(store.has(key), false);
});
