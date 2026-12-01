import test from 'node:test';
import assert from 'node:assert/strict';
import { clientAddressOf, createAuthRateLimiter } from '../lib/auth-rate-limit.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('client address prefers the platform address and ignores missing headers', () => {
  assert.equal(clientAddressOf(new Request('https://x.test', { headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } })), '1.2.3.4');
  assert.equal(clientAddressOf(new Request('https://x.test', { headers: { 'x-real-ip': '5.6.7.8', 'x-forwarded-for': '1.2.3.4' } })), '5.6.7.8');
  assert.equal(clientAddressOf(new Request('https://x.test')), null);
  assert.equal(clientAddressOf(undefined), null);
});

test('auth attempt limits are shared, windowed, concurrent-safe and store no raw subjects', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    let at = new Date('2026-12-01T10:00:00Z');
    const limiter = createAuthRateLimiter({ db, now: () => at, random: () => 1 });
    const rule = { scope: 'test', limit: 3, windowMs: 60_000 };
    const first = await Promise.all(Array.from({ length: 5 }, () => limiter.consume(rule, 'Friend@Example.test')));
    assert.equal(first.filter(Boolean).length, 3);
    assert.equal(await limiter.consume(rule, 'friend@example.test'), false, 'subjects are case-insensitive');
    assert.equal(await limiter.consume(rule, 'other@example.test'), true);
    assert.equal(await limiter.consume(rule, null), true, 'no subject is never limited');
    const keys = (await db.authRateLimit.findMany()).map((row) => row.key);
    assert.ok(keys.every((key) => !key.includes('@')));

    at = new Date(at.getTime() + 60_001);
    assert.equal(await limiter.consume(rule, 'friend@example.test'), true, 'a new window starts over');
    for (let i = 0; i < 3; i += 1) await limiter.consume(rule, 'friend@example.test');
    await limiter.clear(rule, 'friend@example.test');
    assert.equal(await limiter.consume(rule, 'friend@example.test'), true, 'clearing resets the counter');

    const pruning = createAuthRateLimiter({ db, now: () => new Date(at.getTime() + 2 * 86_400_000), random: () => 0 });
    await pruning.consume(rule, 'fresh@example.test');
    assert.equal(await db.authRateLimit.count(), 1);
  });
});
