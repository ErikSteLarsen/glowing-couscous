import test from 'node:test';
import assert from 'node:assert/strict';

import { SAVE_ATTEMPT_TIMEOUT_MS, postRideImport, within } from '../lib/ride/ride-upload.ts';

const hanging = () => new Promise<never>(() => undefined);

async function settle() {
  for (let index = 0; index < 5; index += 1) await Promise.resolve();
}

test('a save attempt with no answer times out and aborts the request', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let requestSignal: AbortSignal | null | undefined;
  const result = postRideImport(3, '{}', {
    fetcher: async (_url, init) => {
      requestSignal = init?.signal;
      return hanging();
    },
  });
  await settle();
  t.mock.timers.tick(SAVE_ATTEMPT_TIMEOUT_MS - 1);
  await settle();
  assert.equal(requestSignal?.aborted, false);
  t.mock.timers.tick(1);
  assert.deepEqual(await result, { kind: 'timeout' });
  assert.equal(requestSignal?.aborted, true);
});

test('a response whose body never finishes also times out', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const response = { ok: true, status: 200, json: hanging } as unknown as Response;
  const result = postRideImport(3, '{}', { fetcher: async () => response, timeoutMs: 1000 });
  await settle();
  t.mock.timers.tick(1000);
  assert.deepEqual(await result, { kind: 'timeout' });
});

test('a save attempt returns the answer, reports an unreachable server and stops when the ride leaves', async () => {
  const answered = await postRideImport(3, '{"a":1}', {
    fetcher: async (url, init) => {
      assert.equal(url, '/api/activity-imports');
      assert.equal(init?.body, '{"a":1}');
      return Response.json({ sessionId: 4 });
    },
  });
  assert.equal(answered.kind, 'response');
  assert.deepEqual(answered.kind === 'response' && answered.payload, { sessionId: 4 });

  assert.deepEqual(await postRideImport(3, '{}', { fetcher: async () => { throw new TypeError('offline'); } }), { kind: 'unreachable' });

  const leaving = new AbortController();
  const pending = postRideImport(3, '{}', { signal: leaving.signal, fetcher: hanging });
  leaving.abort();
  assert.deepEqual(await pending, { kind: 'aborted' });
});

test('a device store that never answers gives way to the fallback', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const waited = within(hanging(), 5000, false);
  t.mock.timers.tick(5000);
  assert.equal(await waited, false);
  assert.equal(await within(Promise.resolve(true), 5000, false), true);
});

test('cancelling while reading a stalled body releases the caller and does not retry', async () => {
  const leaving = new AbortController();
  const reading = Promise.withResolvers<void>();
  let requests = 0;
  const fetcher = async () => {
    requests++;
    return { json: () => { reading.resolve(); return hanging(); } } as unknown as Response;
  };
  const pending = postRideImport(3, '{}', { fetcher, signal: leaving.signal });
  await reading.promise;
  leaving.abort();
  assert.deepEqual(await pending, { kind: 'aborted' });
  assert.deepEqual(await postRideImport(3, '{}', { fetcher, signal: leaving.signal }), { kind: 'aborted' });
  assert.equal(requests, 1);
});
