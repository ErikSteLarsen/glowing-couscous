import test from 'node:test';
import assert from 'node:assert/strict';
import { isAdminEmail } from '../lib/admin.ts';
import { createFeedbackService } from '../lib/feedback-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('admin access comes only from the configured email list', () => {
  assert.equal(isAdminEmail('Erik@Example.test', ' other@example.test , erik@example.test'), true);
  assert.equal(isAdminEmail('erik@example.test', undefined), false);
  assert.equal(isAdminEmail('erik@example.test', ''), false);
  assert.equal(isAdminEmail('', 'erik@example.test'), false);
  assert.equal(isAdminEmail('erik@example.test.evil', 'erik@example.test'), false);
});

test('feedback is validated, rate limited, triaged and deleted with its account', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await db.user.create({ data: { email: `feedback-${crypto.randomUUID()}@example.test`, name: 'Friend', role: 'ATHLETE' } });
    const service = createFeedbackService({ db });
    assert.deepEqual(await service.submit(user.id, { message: '   ' }), { ok: false, status: 400, error: 'Write a message first.' });
    assert.equal((await service.submit(user.id, { message: 'x'.repeat(4001) })).ok, false);
    assert.deepEqual(await service.submit(user.id, { message: '  The calendar is great  ', pagePath: '/athlete/calendar' }), { ok: true });
    await service.submit(user.id, { message: 'Second', pagePath: 'https://evil.test' });

    const fresh = await service.listForAdmin('NEW');
    assert.deepEqual(fresh.items.map((item) => [item.message, item.pagePath, item.user.email]), [['The calendar is great', '/athlete/calendar', user.email], ['Second', null, user.email]]);
    assert.deepEqual(fresh.totals, { NEW: 2, TRIAGED: 0, RESOLVED: 0 });

    assert.equal(await service.setStatus(fresh.items[0].id, 'TRIAGED'), true);
    assert.equal(await service.setStatus(2_000_000_000, 'RESOLVED'), false);
    assert.deepEqual((await service.listForAdmin('TRIAGED')).items.map((item) => item.message), ['The calendar is great']);

    const burst = await Promise.all(Array.from({ length: 25 }, (_, i) => service.submit(user.id, { message: `Note ${i}` })));
    assert.equal(burst.filter((result) => result.ok).length, 18, 'concurrent submissions share the daily cap');
    assert.equal(await db.feedback.count({ where: { userId: user.id } }), 20);

    await db.user.delete({ where: { id: user.id } });
    assert.equal(await db.feedback.count(), 0);
  });
});
