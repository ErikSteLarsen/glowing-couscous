import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import type { PrismaClient } from '../lib/generated/prisma/client.ts';
import { createAccountCredentialsService } from '../lib/account-credentials-service.ts';
import { createPasswordResetService } from '../lib/password-reset-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const oldEmail = 'old@example.test';
const newEmail = 'new@example.test';
const currentPassword = 'original-password';

function recoveryFixture(db: PrismaClient, now?: () => Date) {
  const messages: Array<{ to: string[]; text: string }> = [];
  const recovery = createPasswordResetService({
    db,
    now,
    environment: {
      AUTH_URL: 'http://localhost:3000',
      NODE_ENV: 'test',
      RESEND_API_KEY: 'test-key',
      PASSWORD_RESET_FROM_EMAIL: 'accounts@example.test',
    },
    fetcher: async (_url, init) => {
      messages.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 202 });
    },
  });
  return {
    recovery,
    messages,
    latestToken() {
      const link = messages.at(-1)?.text.match(/https?:\/\/\S+/)?.[0];
      assert.ok(link);
      const token = new URL(link).searchParams.get('token');
      assert.ok(token);
      return token;
    },
  };
}

test('confirmed email change revokes reset links even when redemption has started', { skip: disposableDatabaseSkip }, async (t) => {
  await withDisposableDatabase(async (db) => {
    const passwordHash = await bcrypt.hash(currentPassword, 4);
    const user = await db.user.create({ data: { email: oldEmail, passwordHash } });
    const { recovery, messages, latestToken } = recoveryFixture(db);
    const credentials = createAccountCredentialsService({
      db,
      limiter: { async consume() { return true; }, async clear() {} },
    });

    assert.equal(await recovery.requestReset(oldEmail), 'sent');
    const hashing = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const realHash = bcrypt.hash.bind(bcrypt);
    const hash = t.mock.method(bcrypt, 'hash', async (password: string, rounds: number) => {
      hashing.resolve();
      await resume.promise;
      return realHash(password, rounds);
    });
    const pending = recovery.completeReset(latestToken(), 'new-password');
    try {
      await Promise.race([hashing.promise, pending]);
      const changed = await credentials.changeEmail(user.id, { sessionVersion: user.sessionVersion }, { email: newEmail, currentPassword });
      assert.deepEqual(changed, { ok: true, email: newEmail, sessionVersion: { from: 0, to: 1 } });
    } finally {
      resume.resolve();
      hash.mock.restore();
      await pending;
    }
    assert.equal(await pending, false);
    const updated = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(updated.email, newEmail);
    assert.equal(updated.sessionVersion, 1);
    assert.equal(updated.passwordHash, passwordHash);
    assert.equal(await db.passwordResetToken.count({ where: { userId: user.id } }), 0);

    assert.equal(await recovery.requestReset(oldEmail), 'ignored');
    assert.equal(await recovery.requestReset(newEmail), 'sent');
    assert.deepEqual(messages.map((message) => message.to), [[oldEmail], [newEmail]]);
    assert.equal(await recovery.completeReset(latestToken(), 'new-password'), true);
  });
});

test('reset issuance discards an address lookup made during a concurrent email change', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await db.user.create({ data: { email: oldEmail, passwordHash: 'fixture-hash' } });
    const lookedUp = Promise.withResolvers<void>();
    const { recovery, messages } = recoveryFixture(db, () => {
      lookedUp.resolve();
      return new Date();
    });
    const pending = await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { email: newEmail, sessionVersion: { increment: 1 } } });
      const issuance = recovery.requestReset(oldEmail);
      await Promise.race([lookedUp.promise, issuance]);
      return { issuance };
    });

    assert.equal(await pending.issuance, 'ignored');
    assert.deepEqual(messages, []);
    assert.equal(await db.passwordResetToken.count({ where: { userId: user.id } }), 0);
  });
});
