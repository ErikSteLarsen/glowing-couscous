import test from 'node:test';
import assert from 'node:assert/strict';
import { isAuthorizedWorkerRequest } from '../lib/worker-auth.ts';

const request = (authorization?: string) => new Request('https://example.test/api/worker', { headers: authorization ? { authorization } : {} });

test('workers accept their dedicated secret or the Vercel cron secret, and nothing else', () => {
  const previous = process.env.CRON_SECRET;
  try {
    process.env.CRON_SECRET = 'cron-secret';
    assert.equal(isAuthorizedWorkerRequest(request('Bearer worker-secret'), 'worker-secret'), true);
    assert.equal(isAuthorizedWorkerRequest(request('Bearer cron-secret'), 'worker-secret'), true);
    assert.equal(isAuthorizedWorkerRequest(request('Bearer cron-secret'), undefined), true);
    assert.equal(isAuthorizedWorkerRequest(request('Bearer wrong'), 'worker-secret'), false);
    assert.equal(isAuthorizedWorkerRequest(request(), 'worker-secret'), false);
    assert.equal(isAuthorizedWorkerRequest(request('worker-secret'), 'worker-secret'), false, 'the Bearer scheme is required');
    delete process.env.CRON_SECRET;
    assert.equal(isAuthorizedWorkerRequest(request('Bearer '), undefined), false);
    assert.equal(isAuthorizedWorkerRequest(request('Bearer '), ''), false);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = previous;
  }
});
