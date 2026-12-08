import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { requestSessionMove } from '../lib/session-move-request.ts';

function stubFetch(t: TestContext, reply: () => Promise<Response>) {
  return t.mock.method(globalThis, 'fetch', reply);
}

test('a move patches the planner schedule route with the chosen day', async (t) => {
  const fetchMock = stubFetch(t, async () => Response.json({ ok: true }));

  assert.deepEqual(await requestSessionMove(7, '2026-12-09'), { ok: true });
  assert.deepEqual(fetchMock.mock.calls.map((call) => call.arguments), [[
    '/api/athlete/planner/sessions/7/schedule',
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"date":"2026-12-09"}' },
  ]]);
});

test('a refused move reports the server’s reason', async (t) => {
  stubFetch(t, async () => Response.json({ error: 'This workout can’t be moved.' }, { status: 409 }));

  assert.deepEqual(await requestSessionMove(7, '2026-12-09'), { ok: false, error: 'This workout can’t be moved.' });
});

test('a refusal without a readable reason falls back to a general one', async (t) => {
  const bodies = ['<h1>Conflict</h1>', '', 'null', '{"error":42}', '{"message":"no"}'];
  let next = 0;
  stubFetch(t, async () => new Response(bodies[next++], { status: 409 }));

  for (const body of bodies) {
    assert.deepEqual(await requestSessionMove(7, '2026-12-09'), { ok: false, error: 'Could not move this workout.' }, body);
  }
});

test('a request that never gets through rejects, so each caller words it', async (t) => {
  const failure = new TypeError('Failed to fetch');
  stubFetch(t, async () => { throw failure; });

  await assert.rejects(requestSessionMove(7, '2026-12-09'), (error) => error === failure);
});
