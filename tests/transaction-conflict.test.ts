import assert from 'node:assert/strict';
import test from 'node:test';
import { isTransactionConflict } from '../lib/account-deletion-service.ts';
import type { PrismaClient } from '../lib/generated/prisma/client.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

type Transaction = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/** Runs `conflicting` in a Serializable transaction after another connection changed what it read. */
async function conflict(db: PrismaClient, userId: number, conflicting: (tx: Transaction) => Promise<unknown>) {
  return db.$transaction(async (tx) => {
    await tx.user.findUniqueOrThrow({ where: { id: userId } });
    await db.user.update({ where: { id: userId }, data: { name: 'changed elsewhere' } });
    await conflicting(tx);
  }, { isolationLevel: 'Serializable' }).then(() => assert.fail('the transaction committed'), (error) => error);
}

/** Write skew: each side reads both rows and writes the other one, which PostgreSQL rejects at the end. */
async function writeSkew(db: PrismaClient, ids: number[]) {
  let bothRead: () => void;
  const barrier = new Promise<void>((resolve) => { bothRead = resolve; });
  let readers = 0;
  const results = await Promise.allSettled(ids.map((id) => db.$transaction(async (tx) => {
    await tx.user.findMany();
    if (++readers === ids.length) bothRead();
    await barrier;
    await tx.user.update({ where: { id }, data: { name: 'skew' } });
  }, { isolationLevel: 'Serializable' })));
  return results.flatMap((result) => result.status === 'rejected' ? [result.reason] : []);
}

test('every shape Prisma gives a serialization failure is retryable', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const first = await db.user.create({ data: { email: 'first@example.test' } });
    const second = await db.user.create({ data: { email: 'second@example.test' } });

    const model = await conflict(db, first.id, (tx) => tx.user.update({ where: { id: first.id }, data: { name: 'mine' } }));
    assert.equal(isTransactionConflict(model), true);

    const raw = await conflict(db, first.id, (tx) => tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${first.id} FOR UPDATE`);
    assert.equal(isTransactionConflict(raw), true);

    // The failing statement is the UPDATE or the COMMIT depending on timing, so repeat.
    for (let attempt = 0; attempt < 10; attempt++) {
      const rejected = await writeSkew(db, [first.id, second.id]);
      assert.equal(rejected.length, 1);
      assert.equal(isTransactionConflict(rejected[0]), true);
    }

    const duplicate = await db.user.create({ data: { email: 'first@example.test' } }).catch((error) => error);
    assert.equal(isTransactionConflict(duplicate), false);
  });
});
