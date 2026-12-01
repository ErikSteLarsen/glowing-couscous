import test from 'node:test';
import assert from 'node:assert/strict';
import { secureGoogleLinkedAccount } from '../lib/google-account-link.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('linking Google drops only an unverified password and verifies the email', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const at = new Date('2026-12-01T12:00:00Z');
    const unverified = await db.user.create({ data: { email: 'squatted@example.test', role: 'ATHLETE', passwordHash: 'hash', sessionVersion: 4 } });
    const verified = await db.user.create({ data: { email: 'owner@example.test', role: 'ATHLETE', passwordHash: 'hash', sessionVersion: 2, emailVerified: new Date('2026-11-01T00:00:00Z') } });
    const googleOnly = await db.user.create({ data: { email: 'new@example.test' } });
    for (const user of [unverified, verified, googleOnly]) await secureGoogleLinkedAccount(db, user.id, at);
    const read = (id: number) => db.user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true, sessionVersion: true, emailVerified: true } });
    assert.deepEqual(await read(unverified.id), { passwordHash: null, sessionVersion: 5, emailVerified: at });
    assert.deepEqual(await read(verified.id), { passwordHash: 'hash', sessionVersion: 2, emailVerified: new Date('2026-11-01T00:00:00Z') });
    assert.deepEqual(await read(googleOnly.id), { passwordHash: null, sessionVersion: 0, emailVerified: at });
  });
});
