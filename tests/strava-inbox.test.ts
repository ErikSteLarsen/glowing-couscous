import assert from 'node:assert/strict';
import test from 'node:test';
import { createStravaInboxService } from '../lib/strava-inbox-service.ts';

function fixture() {
  const calls: Array<{ operation: string; args: unknown }> = [];
  const db = {
    stravaInboxActivity: {
      updateMany: async (args: unknown) => { calls.push({ operation: 'review', args }); return { count: 1 }; },
    },
  };
  return { calls, service: createStravaInboxService({ db: db as never }) };
}

test('discard is an owner-scoped state update and never removes inbox or imported activity data', async () => {
  const { service, calls } = fixture();
  assert.deepEqual(await service.reviewForUser(7, ['42'], 'discard'), { updated: 1 });
  const query = calls[0].args as { where: unknown; data: Record<string, unknown> };
  assert.deepEqual(query.where, { connection: { userId: 7 }, stravaActivityId: { in: ['42'] } });
  assert.deepEqual(Object.keys(query.data), ['dismissedAt']);
  assert.ok(query.data.dismissedAt instanceof Date);
  assert.deepEqual(calls.map((call) => call.operation), ['review']);
});

test('restore makes a discarded activity eligible again without changing its provider data', async () => {
  const { service, calls } = fixture();
  await service.reviewForUser(7, ['42'], 'restore');
  assert.deepEqual(calls[0].args, { where: { connection: { userId: 7 }, stravaActivityId: { in: ['42'] } }, data: { dismissedAt: null } });
});
