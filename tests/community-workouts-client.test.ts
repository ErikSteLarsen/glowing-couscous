import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCommunityWorkouts } from '../lib/community-workouts-client.ts';
import { parseCommunityCursor } from '../lib/community-service.ts';

test('Community rejects invalid cursor IDs and timestamps', () => {
  for (const cursor of ['', '12.', '12.-1', '12.2147483648', 'NaN.1', '99999999999999999.1']) {
    assert.equal(parseCommunityCursor(cursor), null);
  }
});

test('Community never reports partial search results after a failed page and retries from the beginning', async () => {
  const controller = new AbortController();
  const urls: string[] = [];
  const fetcher: typeof fetch = async (url) => {
    urls.push(String(url));
    if (urls.length === 2) return new Response(null, { status: 503 });
    if (String(url).endsWith('before=10.3')) return Response.json({ workouts: [{ id: 2 }], next: null });
    return Response.json({ workouts: [{ id: 3 }], next: '10.3' });
  };
  await assert.rejects(loadCommunityWorkouts(controller.signal, fetcher));
  const cards = await loadCommunityWorkouts(controller.signal, fetcher);
  assert.deepEqual(cards.map(({ id }) => id), [3, 2]);
  assert.equal(urls.length, 4);
  assert.deepEqual(urls.slice(0, 2), urls.slice(2));
});

test('leaving Community stops pagination', async () => {
  const controller = new AbortController();
  let requests = 0;
  await assert.rejects(loadCommunityWorkouts(controller.signal, async (_, options) => {
    requests++;
    controller.abort();
    assert.ok(options?.signal?.aborted);
    return Response.json({ workouts: [{ id: 1 }], next: '10.1' });
  }), { name: 'AbortError' });
  assert.equal(requests, 1);
});
