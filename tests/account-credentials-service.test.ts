import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountCredentialsService } from '../lib/account-credentials-service.ts';
import { acceptSessionRotation, signSessionRotation } from '../lib/auth-session-rotation.ts';

type Row = { id: number; email: string; passwordHash: string | null; sessionVersion: number };

function setup({ rows = [{ id: 7, email: 'rider@example.cmo', passwordHash: 'hash:old-password', sessionVersion: 2 }] as Row[], allowed = true } = {}) {
  const users = rows.map((row) => ({ ...row }));
  const calls = { consumed: 0, cleared: 0, compared: 0, resetTokensDeleted: 0 };
  const db = {
    user: {
      async findUnique({ where }: { where: { id: number } }) { return users.find((user) => user.id === where.id) ?? null; },
      async findFirst({ where }: { where: { email: { equals: string }; id: { not: number } } }) {
        return users.find((user) => user.email.toLowerCase() === where.email.equals && user.id !== where.id.not) ?? null;
      },
      async updateMany({ where, data }: { where: { id: number; sessionVersion: number; passwordHash?: string }; data: { email?: string; passwordHash?: string; sessionVersion?: { increment: number } } }) {
        const user = users.find((entry) => entry.id === where.id && entry.sessionVersion === where.sessionVersion && (where.passwordHash === undefined || entry.passwordHash === where.passwordHash));
        if (!user) return { count: 0 };
        if (data.email) user.email = data.email;
        if (data.passwordHash) user.passwordHash = data.passwordHash;
        if (data.sessionVersion) user.sessionVersion += data.sessionVersion.increment;
        return { count: 1 };
      },
    },
    passwordResetToken: { async deleteMany() { calls.resetTokensDeleted += 1; return { count: 1 }; } },
    async $transaction<T>(work: (tx: unknown) => Promise<T>) { return work(db); },
  };
  const service = createAccountCredentialsService({
    db: db as never,
    limiter: { async consume() { calls.consumed += 1; return allowed; }, async clear() { calls.cleared += 1; } },
    hashPassword: async (password) => `hash:${password}`,
    comparePassword: async (password, hash) => { calls.compared += 1; return hash === `hash:${password}`; },
    adminEmails: 'boss@example.com',
  });
  return { service, users, calls };
}

const identity = { sessionVersion: 2 };
const change = (input: Record<string, unknown>) => ({ currentPassword: 'old-password', newPassword: 'new-password', confirmPassword: 'new-password', ...input });

test('change password reports each problem on its own field before checking the password', async () => {
  const { service, calls } = setup();
  assert.deepEqual(await service.changePassword(7, identity, change({ currentPassword: '' })), { ok: false, status: 400, error: 'Enter your current password.', field: 'currentPassword' });
  assert.deepEqual(await service.changePassword(7, identity, change({ newPassword: 'short', confirmPassword: 'short' })), { ok: false, status: 400, error: 'Use at least 8 characters for your password.', field: 'newPassword' });
  assert.equal((await service.changePassword(7, identity, change({ confirmPassword: 'new-passwrod' })) as { field?: string }).field, 'confirmPassword');
  assert.equal((await service.changePassword(7, identity, change({ newPassword: 'old-password', confirmPassword: 'old-password' })) as { field?: string }).field, 'newPassword');
  assert.equal(calls.consumed, 0, 'input mistakes do not use up attempts');
  assert.equal(calls.compared, 0);
});

test('a wrong current password is a field error and counts as an attempt', async () => {
  const { service, users, calls } = setup();
  const result = await service.changePassword(7, identity, change({ currentPassword: 'guess-password' }));
  assert.deepEqual(result, { ok: false, status: 400, error: 'That isn’t your current password. Check it and try again.', field: 'currentPassword' });
  assert.equal(calls.consumed, 1);
  assert.equal(users[0].passwordHash, 'hash:old-password');
});

test('change password stops when attempts run out, before comparing', async () => {
  const { service, calls } = setup({ allowed: false });
  assert.deepEqual(await service.changePassword(7, identity, change({})), { ok: false, status: 429, error: 'Too many attempts. Try again in 15 minutes.' });
  assert.equal(calls.compared, 0);
});

test('change password stores the new hash, signs out other sessions and drops reset links', async () => {
  const { service, users, calls } = setup();
  assert.deepEqual(await service.changePassword(7, identity, change({})), { ok: true, sessionVersion: { from: 2, to: 3 } });
  assert.equal(users[0].passwordHash, 'hash:new-password');
  assert.equal(users[0].sessionVersion, 3);
  assert.equal(calls.resetTokensDeleted, 1);
  assert.equal(calls.cleared, 1);
});

test('a signed-out session cannot change the password', async () => {
  const { service, users } = setup();
  assert.equal((await service.changePassword(7, { sessionVersion: 1 }, change({}))).ok, false);
  assert.equal(users[0].passwordHash, 'hash:old-password');
});

test('change email fixes the address, signs out other sessions and drops reset links', async () => {
  const { service, users, calls } = setup();
  assert.deepEqual(await service.changeEmail(7, identity, { email: ' Rider@Example.com ', currentPassword: 'old-password' }), {
    ok: true, email: 'rider@example.com', sessionVersion: { from: 2, to: 3 },
  });
  assert.equal(users[0].email, 'rider@example.com');
  assert.equal(users[0].sessionVersion, 3);
  assert.equal(calls.resetTokensDeleted, 1);
  assert.equal((await service.changeEmail(7, identity, { email: 'other@example.com', currentPassword: 'old-password' })).ok, false);
});

test('change email refuses invalid, unchanged, taken and admin addresses', async () => {
  const { service, users, calls } = setup({ rows: [
    { id: 7, email: 'rider@example.cmo', passwordHash: 'hash:old-password', sessionVersion: 2 },
    { id: 8, email: 'taken@example.com', passwordHash: null, sessionVersion: 0 },
  ] });
  const attempt = (email: string, currentPassword = 'old-password') => service.changeEmail(7, identity, { email, currentPassword });
  assert.deepEqual(await attempt('rider@example'), { ok: false, status: 400, error: 'Enter a valid email address', field: 'email' });
  assert.deepEqual(await attempt('Boss@example.com'), { ok: false, status: 409, error: 'An account with this email already exists.', field: 'email' });
  assert.equal(calls.consumed, 0, 'admin addresses are refused before any password check');
  assert.equal((await attempt('TAKEN@example.com') as { status?: number }).status, 409);
  assert.equal((await attempt('rider@example.cmo') as { field?: string }).field, 'email');
  assert.equal((await attempt('new@example.com', 'wrong-password') as { field?: string }).field, 'currentPassword');
  assert.equal(users[0].email, 'rider@example.cmo');
});

test('session rotation proofs apply only to the signed account, version and time', () => {
  const secret = 'rotation-test-secret';
  const proof = signSessionRotation({ userId: 7, from: 2, to: 3 }, { secret, now: 1_000 });
  assert.equal(acceptSessionRotation({ sessionRotation: proof }, { userId: 7, sessionVersion: 2 }, { secret, now: 1_000 }), 3);
  assert.equal(acceptSessionRotation({ sessionRotation: proof }, { userId: 8, sessionVersion: 2 }, { secret, now: 1_000 }), null);
  assert.equal(acceptSessionRotation({ sessionRotation: proof }, { userId: 7, sessionVersion: 3 }, { secret, now: 1_000 }), null, 'cannot be replayed after rotating');
  assert.equal(acceptSessionRotation({ sessionRotation: proof }, { userId: 7, sessionVersion: 2 }, { secret, now: 62_000 }), null, 'expires');
  assert.equal(acceptSessionRotation({ sessionRotation: proof }, { userId: 7, sessionVersion: 2 }, { secret: 'other', now: 1_000 }), null);
  assert.equal(acceptSessionRotation({ sessionRotation: proof.replace('.3.', '.9.') }, { userId: 7, sessionVersion: 2 }, { secret, now: 1_000 }), null);
  assert.equal(acceptSessionRotation({}, { userId: 7, sessionVersion: 2 }, { secret }), null);
});
