// Explicit integration acceptance: synthetic accounts in the named disposable DB only.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { createPrismaClient } from '../lib/prisma-client.ts';
import { createAccountDeletionService } from '../lib/account-deletion-service.ts';

const database = new URL(process.env.DATABASE_URL ?? '');
if (!['localhost', '127.0.0.1'].includes(database.hostname) || database.port !== '55432' || database.pathname !== '/tempo_acceptance') throw new Error('Deletion acceptance requires the named disposable local PostgreSQL database.');
const db = createPrismaClient();
const ids: number[] = [];
const password = 'Disposable-test-password';
const passwordHash = await bcrypt.hash(password, 4);
const identity = { sessionVersion: 0 };
const input = { confirmation: 'DELETE', password };
async function user(withPassword = true) {
  const result = await db.user.create({ data: { email: `deletion-${crypto.randomUUID()}@example.test`, name: 'PRIVATE_NAME', passwordHash: withPassword ? passwordHash : null, image: 'PRIVATE_IMAGE', prefsJson: '{"private":"preferences"}', performanceProfileJson: '{"private":"health"}' } });
  ids.push(result.id); return result;
}
async function session(athleteId: number) {
  return db.session.create({ data: { athleteId, title: 'PRIVATE_NAME workout', summary: 'PRIVATE_EMAIL', source: 'personal', blocks: { create: { kind: 'work', zone: 2, durationSec: 300, reps: 2, note: 'PRIVATE_ADDRESS', sortOrder: 0 } } } });
}
after(async () => {
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

test('account erasure removes owned data and preserves independent Community copies', async () => {
  const owner = await user(); const other = await user();
  const source = await session(owner.id); const independent = await session(other.id);
  const linkedWorkout = await session(owner.id);
  const copy = await db.communityCopyRequest.create({
    data: { userId: other.id, requestKey: crypto.randomUUID(), sourceKind: 'workout', sourceId: source.id, resultId: independent.id },
  });
  await db.communityCopyRequest.create({
    data: { userId: owner.id, requestKey: crypto.randomUUID(), sourceKind: 'workout', sourceId: independent.id, resultId: linkedWorkout.id },
  });
  await db.feedback.create({ data: { userId: owner.id, message: 'PRIVATE_FEEDBACK' } });
  const providerId = crypto.randomUUID();
  await db.account.create({ data: { userId: owner.id, type: 'oauth', provider: 'google', providerAccountId: providerId, access_token: 'PRIVATE_GOOGLE_TOKEN', refresh_token: 'PRIVATE_REFRESH' } });
  await db.passwordResetToken.create({ data: { userId: owner.id, tokenHash: crypto.randomUUID(), expiresAt: new Date(Date.now() + 60_000) } });
  await db.placementRequest.create({ data: { userId: owner.id, requestKey: crypto.randomUUID(), payloadHash: 'hash', sessionIdsJson: '[]' } });
  await db.workoutSaveRequest.create({ data: { userId: owner.id, owner: 'athlete', requestKey: crypto.randomUUID(), payloadHash: 'hash' } });
  await db.activity.create({ data: { recordedWith: 'ride', sessionId: source.id, athleteId: owner.id, completedAt: new Date(), durationSec: 300, tss: 1, zoneDistributionJson: '{}', segmentsJson: '[]', notes: 'PRIVATE_OUTCOME', telemetryJson: '{"private":"sensor"}', workoutLinks: { create: {
    sessionId: linkedWorkout.id, riddenSec: 60, compliancePct: 50, previousStatus: 'planned',
  } } } });
  const athleteId = `${Date.now()}${owner.id}`;
  await db.stravaConnection.create({ data: { userId: owner.id, athleteId, athleteName: 'PRIVATE_STRAVA_NAME', accessTokenEncrypted: 'PRIVATE_ACCESS', refreshTokenEncrypted: 'PRIVATE_REFRESH', expiresAt: 1, scopes: 'activity:write' } });
  let revoked = 0;
  const deletion = createAccountDeletionService({ db, revokeStrava: async (encrypted) => {
    assert.equal(encrypted, 'PRIVATE_REFRESH'); assert.equal(await db.user.count({ where: { id: owner.id } }), 0); revoked++; throw new Error('Provider unavailable');
  } });
  const result = await deletion.deleteAccount(owner.id, input, identity);
  assert.deepEqual(result, { ok: true, providerRevoked: false }); assert.equal(revoked, 1);
  assert.equal(await db.user.count({ where: { id: owner.id } }), 0);
  for (const model of [db.account, db.passwordResetToken, db.placementRequest, db.workoutSaveRequest, db.accountDeletionAttempt, db.stravaConnection, db.communityCopyRequest, db.feedback]) assert.equal(await (model as typeof db.account).count({ where: { userId: owner.id } }), 0);
  assert.equal(await db.activity.count({ where: { athleteId: owner.id } }), 0);
  assert.equal(await db.session.count({ where: { athleteId: owner.id } }), 0);
  assert.equal(await db.block.count({ where: { sessionId: { in: [source.id, linkedWorkout.id] } } }), 0);
  assert.equal(await db.activityWorkoutLink.count({ where: { sessionId: linkedWorkout.id } }), 0);
  assert.ok(await db.session.findUnique({ where: { id: independent.id } }));
  assert.deepEqual(await db.communityCopyRequest.findUnique({ where: { id: copy.id } }), copy);
  assert.equal((await deletion.deleteAccount(owner.id, input, identity)).ok, false);
});

test('password checks are bounded before hashing and session/password changes invalidate deletion', async () => {
  const owner = await user(); let checks = 0;
  const deletion = createAccountDeletionService({ db, verifyPassword: async () => { checks++; return false; } });
  for (let i = 0; i < 5; i++) assert.equal((await deletion.deleteAccount(owner.id, { ...input, password: 'wrong' }, identity)).ok, false);
  const limited = await deletion.deleteAccount(owner.id, input, identity); assert.equal(limited.ok, false); if (!limited.ok) assert.equal(limited.status, 429); assert.equal(checks, 5);
  await db.accountDeletionAttempt.delete({ where: { userId: owner.id } });
  const changed = createAccountDeletionService({ db, verifyPassword: async () => { await db.user.update({ where: { id: owner.id }, data: { sessionVersion: 1 } }); return true; } });
  assert.equal((await changed.deleteAccount(owner.id, input, identity)).ok, false);
  assert.ok(await db.user.findUnique({ where: { id: owner.id } }));
});

test('Google deletion requires a fresh server-authenticated provider sign-in', async () => {
  const owner = await user(false); const timestamp = Date.now();
  await db.account.create({ data: { userId: owner.id, type: 'oauth', provider: 'google', providerAccountId: crypto.randomUUID() } });
  const deletion = createAccountDeletionService({ db, now: () => timestamp });
  for (const proof of [identity, { ...identity, signInProvider: 'credentials', authenticatedAt: timestamp }, { ...identity, signInProvider: 'google', authenticatedAt: timestamp - 300001 }, { ...identity, signInProvider: 'google', authenticatedAt: timestamp + 1 }]) assert.equal((await deletion.deleteAccount(owner.id, { confirmation: 'DELETE' }, proof)).ok, false);
  assert.equal((await deletion.deleteAccount(owner.id, { confirmation: 'DELETE' }, { ...identity, signInProvider: 'google', authenticatedAt: timestamp })).ok, true);
});

test('a failure after dependent data removal rolls back every deletion write; concurrent submissions delete once', async () => {
  const owner = await user(); const source = await session(owner.id);
  const failingDb = {
    ...db,
    $transaction: async (operation: (tx: unknown) => unknown, options: object) => db.$transaction(async (tx) => operation({
      ...tx,
      user: { ...tx.user, delete: async (args: { where: { id: number } }) => {
        await tx.user.delete(args);
        throw new Error('Injected deletion failure');
      } },
    }), options),
  };
  const deletion = createAccountDeletionService({ db: failingDb as never });
  await assert.rejects(deletion.deleteAccount(owner.id, input, identity), /Injected deletion failure/);
  assert.deepEqual(await db.session.findUniqueOrThrow({ where: { id: source.id } }), source);
  assert.equal(await db.block.count({ where: { sessionId: source.id } }), 1);
  assert.ok(await db.user.findUnique({ where: { id: owner.id } }));
  const working = createAccountDeletionService({ db });
  const results = await Promise.all([working.deleteAccount(owner.id, input, identity), working.deleteAccount(owner.id, input, identity)]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(await db.user.count({ where: { id: owner.id } }), 0);
});
