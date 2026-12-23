import assert from 'node:assert/strict';
import test from 'node:test';
import { getAdminUsageStats, listAccountsForAdmin, recordUsageSignIn } from '../lib/admin-usage-service.ts';
import { createPrismaClient } from '../lib/prisma-client.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('admin usage counts distinct sign-ins and saved completions in local calendar windows', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const monday = new Date('2026-03-29T22:00:00Z');
    const wednesday = new Date('2026-03-31T22:00:00Z');
    const priorWeek = new Date(monday.getTime() - 1);
    const now = new Date('2026-04-01T12:00:00Z');
    const future = new Date(now.getTime() + 1);
    const report = () => getAdminUsageStats({ timeZone: 'Europe/Oslo', now }, db);

    const empty = await report();
    assert.equal(empty.accounts, 0);
    assert.equal(empty.sessionsPerAccount, null);
    assert.equal(empty.accountsWithSessionsShare, null);

    const user = (name: string, createdAt: Date) => db.user.create({ data: { email: `${name}@example.test`, createdAt, updatedAt: createdAt } });
    const [first, second, third, fourth] = await Promise.all([
      user('first', priorWeek),
      user('second', monday),
      user('third', priorWeek),
      user('fourth', priorWeek),
    ]);
    await recordUsageSignIn({ userId: first.id, sessionVersion: 0, signedInAt: wednesday }, db);
    await recordUsageSignIn({ userId: first.id, sessionVersion: 0, signedInAt: now }, db);
    await recordUsageSignIn({ userId: first.id, sessionVersion: 0, signedInAt: monday }, db);
    await recordUsageSignIn({ userId: second.id, sessionVersion: 0, signedInAt: monday }, db);
    await recordUsageSignIn({ userId: third.id, sessionVersion: 0, signedInAt: priorWeek }, db);
    await recordUsageSignIn({ userId: fourth.id, sessionVersion: 1, signedInAt: now }, db);

    const session = (athleteId: number, status: string) => db.session.create({
      data: { athleteId, status, source: 'test', title: 'Workout' },
    });
    async function save(athleteId: number, status: string, durationSec: number, completedAt: Date) {
      const { id } = await session(athleteId, status);
      await db.activity.create({
        data: { recordedWith: 'live', athleteId, sessionId: id, durationSec, completedAt, zoneDistributionJson: '{}', segmentsJson: '[]' },
      });
    }
    await Promise.all([
      save(first.id, 'completed', 300, monday),
      save(first.id, 'completed', 480, now),
      save(second.id, 'completed', 600, priorWeek),
      save(third.id, 'completed', 299, now),
      save(third.id, 'planned', 600, now),
      save(third.id, 'completed', 600, future),
      session(fourth.id, 'completed'),
    ]);
    assert.deepEqual(await report(), {
      accounts: 4, signUpsThisWeek: 1, signedInToday: 1, signedInThisWeek: 2,
      completedSessions: 3, completedThisWeek: 2, accountsWithSessions: 2,
      accountsWithSessionsShare: 0.5, sessionsPerAccount: 0.75,
    });
    const updated = await db.user.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(updated.lastSignInAt?.getTime(), now.getTime());
    assert.equal(updated.updatedAt.getTime(), priorWeek.getTime());
  });
});

test('timestamps survive a database whose default time zone is not UTC', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const { id } = await db.user.create({ data: { email: 'zone@example.test' } });
    const url = new URL(process.env.DATABASE_URL!);
    // A startup option stands in for a role or database default, without changing either.
    url.searchParams.set('options', `-c search_path=${url.searchParams.get('schema')} -c TimeZone=Pacific/Chatham`);
    const zoned = createPrismaClient(url.toString());
    try {
      const signedInAt = new Date('2026-04-01T12:00:00.123Z');
      await recordUsageSignIn({ userId: id, sessionVersion: 0, signedInAt }, zoned);
      const [stored] = await db.$queryRaw<{ epoch: number }[]>`
        SELECT extract(epoch from "lastSignInAt")::float8 AS epoch FROM "User" WHERE id = ${id}
      `;
      assert.equal(stored.epoch, signedInAt.getTime() / 1000);
      const read = await zoned.user.findUniqueOrThrow({ where: { id } });
      assert.equal(read.lastSignInAt?.getTime(), signedInAt.getTime());
    } finally {
      await zoned.$disconnect();
    }
  });
});

test('the admin account list puts the latest sign-in first and exposes no credentials', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const createdAt = new Date('2026-04-01T12:00:00Z');
    const add = (name: string, lastSignInAt: Date | null) => db.user.create({
      data: { name, email: `${name}@example.test`, passwordHash: 'secret', createdAt, lastSignInAt },
    });
    await add('never', null);
    await add('older', new Date('2026-04-02T12:00:00Z'));
    await add('newer', new Date('2026-04-03T12:00:00Z'));

    const { accounts, total } = await listAccountsForAdmin(db);
    assert.deepEqual(accounts.map((account) => account.name), ['newer', 'older', 'never']);
    assert.deepEqual(Object.keys(accounts[0]).sort(), ['createdAt', 'email', 'id', 'lastSignInAt', 'name']);
    assert.equal(total, 3);

    const limited = await listAccountsForAdmin(db, 2);
    assert.deepEqual([limited.accounts.length, limited.total], [2, 3]);
  });
});
