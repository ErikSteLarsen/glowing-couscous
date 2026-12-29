import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';

import { createRecording, finishRecording, startRecording, tick } from '../lib/ride/recorder.ts';
import { createRidePlan } from '../lib/ride/ride-plan.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { CHECKPOINT_WAIT_MS, SAVE_RETRY_LIMIT, saveFinishedRide } from '../lib/ride/ride-save.ts';
import { SAVE_ATTEMPT_TIMEOUT_MS } from '../lib/ride/ride-upload.ts';

const hanging = () => new Promise<never>(() => undefined);
/** Lets promises and response bodies finish; only `setTimeout` is mocked. */
async function settle() {
  for (let index = 0; index < 5; index += 1) await new Promise((resolve) => setImmediate(resolve));
}

function finishedRide() {
  const plan = createRidePlan([], createEmptyPerformanceProfile());
  const start = Date.UTC(2026, 10, 20, 7);
  let recording = startRecording(createRecording(404, 'Threshold', plan), plan, start);
  recording = tick(recording, plan, start + 5000, { powerWatts: 200, heartRateBpm: null, cadenceRpm: 90, speedMetersPerSecond: 9 });
  return finishRecording(recording, plan, start + 5000);
}

type Answer = () => Response | Promise<Response>;
const json = (body: unknown, status = 200): Answer => () => Response.json(body, { status });
const saved = json({ sessionId: 81, activityId: 9, title: 'Threshold', duplicate: false }, 201);

/** Runs a save against `answers`, one per request, the last one repeating; `events` records what happened in order. */
function run(
  t: TestContext,
  answers: Answer[],
  { background = false, flush = async () => true, acknowledge = async () => true } = {},
) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events: string[] = [];
  const bodies: unknown[] = [];
  const accounts: (string | null)[] = [];
  const leaving = new AbortController();
  const outcome = saveFinishedRide(finishedRide(), {
    athleteId: 3,
    signal: leaving.signal,
    background,
    flush: () => { events.push('flush'); return flush(); },
    acknowledge: (sessionId) => { events.push(`acknowledge ${sessionId}`); return acknowledge(); },
    onConfirmed: () => events.push('confirmed'),
    onAttempt: (attempt, kept) => events.push(kept ? `attempt ${attempt}` : `attempt ${attempt} without a device copy`),
    fetcher: async (_url, init) => {
      events.push('request');
      bodies.push(init?.body);
      accounts.push(new Headers(init?.headers).get('X-Ride-Athlete'));
      return answers[Math.min(bodies.length, answers.length) - 1]();
    },
  });
  const wait = async (ms: number) => {
    await settle();
    t.mock.timers.tick(ms);
    await settle();
  };
  const requests = () => bodies.length;
  return { outcome, events, bodies, accounts, leaving, wait, requests };
}

test('a save makes five attempts and waits five seconds for the device copy', () => {
  assert.equal(SAVE_RETRY_LIMIT, 5);
  assert.equal(CHECKPOINT_WAIT_MS, 5000);
});

test('a save confirmed at once writes the device copy, asks, confirms and then acknowledges', async (t) => {
  const { outcome, events } = run(t, [saved]);
  assert.deepEqual(await outcome, { kind: 'saved', sessionId: 81, note: null, activityId: 9, title: 'Threshold' });
  assert.deepEqual(events, ['flush', 'attempt 1', 'request', 'confirmed', 'acknowledge 81']);
});

test('a server error is tried again after the backoff, with the same payload', async (t) => {
  const { outcome, events, bodies, wait, requests } = run(t, [json({ error: 'Busy.' }, 500), saved]);
  await wait(1999);
  assert.equal(requests(), 1);
  await wait(1);
  assert.equal((await outcome)?.kind, 'saved');
  assert.equal(bodies[0], bodies[1]);
  assert.deepEqual(events, ['flush', 'attempt 1', 'request', 'attempt 2', 'request', 'confirmed', 'acknowledge 81']);
});

test('a rate limit is tried again', async (t) => {
  const { outcome, wait, requests } = run(t, [json({}, 429), saved]);
  await wait(2000);
  assert.equal((await outcome)?.kind, 'saved');
  assert.equal(requests(), 2);
});

test('a refused ride is not tried again and shows what the server said', async (t) => {
  const { outcome, events, requests } = run(t, [json({ error: 'That ride is too long.' }, 400)]);
  assert.deepEqual(await outcome, { kind: 'failed', error: 'That ride is too long.', waiting: false, kept: true });
  assert.equal(requests(), 1);
  assert.equal(events.includes('confirmed'), false);
});

test('an automatic save names the rider and leaves the device copy alone after an account switch', async (t) => {
  const { outcome, events, accounts } = run(t, [json({ reason: 'account' }, 403)], { background: true });
  const result = await outcome;
  assert.deepEqual(accounts, ['3']);
  assert.match(result?.kind === 'failed' ? result.error : '', /sign back in/i);
  assert.deepEqual(events, ['flush', 'request']);
});

test('a save gives up after the limit and keeps waiting for Tempo', async (t) => {
  const { outcome, wait, requests } = run(t, [json({}, 503)]);
  for (let attempt = 1; attempt < SAVE_RETRY_LIMIT; attempt += 1) await wait(1000 * 2 ** attempt);
  assert.deepEqual(await outcome, { kind: 'failed', error: 'Tempo could not save this ride.', waiting: true, kept: true });
  assert.equal(requests(), SAVE_RETRY_LIMIT);
});

test('a background save makes one attempt and reports no progress', async (t) => {
  const { outcome, events } = run(t, [json({}, 500)], { background: true });
  assert.deepEqual(await outcome, { kind: 'failed', error: 'Tempo could not save this ride.', waiting: true, kept: true });
  assert.deepEqual(events, ['flush', 'request']);
});

test('leaving during the backoff ends at once with no outcome', async (t) => {
  const { outcome, leaving, requests } = run(t, [json({}, 500)]);
  await settle();
  leaving.abort();
  assert.equal(await outcome, null);
  assert.equal(requests(), 1);
});

test('leaving during a request ends with no outcome', async (t) => {
  const { outcome, leaving, events, requests } = run(t, [hanging]);
  await settle();
  leaving.abort();
  assert.equal(await outcome, null);
  assert.equal(requests(), 1);
  assert.equal(events.includes('confirmed'), false);
});

test('a device store that never answers holds back neither the upload nor the outcome', async (t) => {
  const { outcome, wait, requests } = run(t, [saved], { flush: hanging, acknowledge: hanging });
  await wait(CHECKPOINT_WAIT_MS - 1);
  assert.equal(requests(), 0);
  await wait(1);
  assert.equal(requests(), 1);
  await wait(CHECKPOINT_WAIT_MS);
  const result = await outcome;
  assert.equal(result?.kind === 'saved' && result.note, 'A device copy may still appear under unsaved rides.');
});

test('an ok answer without a session id is not a confirmed save, whatever it says', async (t) => {
  const { outcome, events, requests } = run(t, [json({ error: 'Ignored.' })]);
  assert.deepEqual(await outcome, { kind: 'failed', error: 'Tempo could not confirm that this ride was saved.', waiting: false, kept: true });
  assert.equal(requests(), 1);
  assert.equal(events.includes('confirmed'), false);
});

test('a ride saved before says so', async (t) => {
  const { outcome } = run(t, [json({ sessionId: 81, duplicate: true, title: '' })]);
  assert.deepEqual(await outcome, { kind: 'saved', sessionId: 81, note: 'This ride was already saved.', activityId: null, title: null });
});

test('a device copy that stays is mentioned before a duplicate', async (t) => {
  const { outcome } = run(t, [json({ sessionId: 81, duplicate: true })], { acknowledge: async () => false });
  const result = await outcome;
  assert.equal(result?.kind === 'saved' && result.note, 'A device copy may still appear under unsaved rides.');
});

test('a failing device acknowledgment reports that the ride could not be got ready', async (t) => {
  const { outcome } = run(t, [saved], { acknowledge: async () => { throw new Error('storage'); } });
  assert.deepEqual(await outcome, { kind: 'failed', error: 'Tempo could not get this ride ready to save.', waiting: false, kept: true });
});

test('a timeout and an unreachable server are told apart', async (t) => {
  const timedOut = run(t, [hanging], { background: true });
  await timedOut.wait(SAVE_ATTEMPT_TIMEOUT_MS);
  assert.deepEqual(await timedOut.outcome, { kind: 'failed', error: 'Tempo did not answer in time.', waiting: true, kept: true });
  t.mock.timers.reset();
  const offline = run(t, [() => { throw new TypeError('offline'); }], { background: true });
  assert.deepEqual(await offline.outcome, { kind: 'failed', error: 'Could not reach Tempo.', waiting: true, kept: true });
});

test('a device copy is promised only when the last checkpoint was written', async (t) => {
  for (const [name, flush] of [['refused', async () => false], ['never answers', hanging]] as const) {
    await t.test(name, async (t) => {
      const { outcome, events, wait } = run(t, [() => { throw new TypeError('offline'); }, json({ error: 'Busy.' }, 400)], { flush });
      await wait(CHECKPOINT_WAIT_MS);
      await wait(2000);
      assert.deepEqual(await outcome, { kind: 'failed', error: 'Busy.', waiting: false, kept: false });
      assert.deepEqual(events.filter((event) => event.startsWith('attempt')), ['attempt 1 without a device copy', 'attempt 2 without a device copy']);
    });
  }
});
