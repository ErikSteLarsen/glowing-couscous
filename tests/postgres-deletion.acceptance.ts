// Explicit integration acceptance: synthetic accounts in the named disposable DB only.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { createAccountDeletionService } from '../lib/account-deletion-service.ts';

const database = new URL(process.env.DATABASE_URL ?? '');
if (!['localhost', '127.0.0.1'].includes(database.hostname) || database.port !== '55432' || database.pathname !== '/tempo_acceptance') throw new Error('Deletion acceptance requires the named disposable local PostgreSQL database.');
const db = new PrismaClient();
const ids: number[] = [];
const linkIds: number[] = [];
const password = 'Disposable-test-password';
const passwordHash = await bcrypt.hash(password, 4);
const identity = { sessionVersion: 0 };
const input = { confirmation: 'DELETE', password };
async function user(withPassword = true) {
  const result = await db.user.create({ data: { email: `deletion-${crypto.randomUUID()}@example.test`, name: 'PRIVATE_NAME', passwordHash: withPassword ? passwordHash : null, image: 'PRIVATE_IMAGE', prefsJson: '{"private":"preferences"}', performanceProfileJson: '{"private":"health"}' } });
  ids.push(result.id); return result;
}
async function session(athleteId: number) {
  return db.session.create({ data: { athleteId, sport: 'RUNNING', title: 'PRIVATE_NAME workout', summary: 'PRIVATE_EMAIL', source: 'personal', blocks: { create: { kind: 'work', zone: 2, durationSec: 300, reps: 2, note: 'PRIVATE_ADDRESS', sortOrder: 0 } } } });
}
async function seedRetiredLink(createdById: number, sessionId: number) {
  const link = await db.shareLink.create({ data: { createdById, sessionId, tokenHash: crypto.randomUUID(), snapshotJson: '{}' } });
  linkIds.push(link.id);
  return link;
}
after(async () => {
  await db.shareLink.deleteMany({ where: { id: { in: linkIds } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

test('account erasure preserves independent copies and removes retired sharing and provider records', async () => {
  const owner = await user(); const other = await user();
  const source = await session(owner.id); const independent = await session(other.id);
  const ownedLink = await seedRetiredLink(owner.id, source.id);
  const incomingLink = await seedRetiredLink(other.id, source.id);
  const outgoingLink = await seedRetiredLink(owner.id, independent.id);
  const unrelatedLink = await seedRetiredLink(other.id, independent.id);
  const providerId = crypto.randomUUID();
  await db.account.create({ data: { userId: owner.id, type: 'oauth', provider: 'google', providerAccountId: providerId, access_token: 'PRIVATE_GOOGLE_TOKEN', refresh_token: 'PRIVATE_REFRESH' } });
  await db.passwordResetToken.create({ data: { userId: owner.id, tokenHash: crypto.randomUUID(), expiresAt: new Date(Date.now() + 60_000) } });
  await db.placementRequest.create({ data: { userId: owner.id, requestKey: crypto.randomUUID(), payloadHash: 'hash', sessionIdsJson: '[]' } });
  await db.workoutSaveRequest.create({ data: { userId: owner.id, owner: 'athlete', requestKey: crypto.randomUUID(), payloadHash: 'hash' } });
  await db.activity.create({ data: { sessionId: source.id, athleteId: owner.id, completedAt: new Date(), durationSec: 300, tss: 1, zoneDistributionJson: '{}', segmentsJson: '[]', notes: 'PRIVATE_OUTCOME', telemetryJson: '{"private":"sensor"}' } });
  const athleteId = `${Date.now()}${owner.id}`;
  const connection = await db.stravaConnection.create({ data: { userId: owner.id, athleteId, athleteName: 'PRIVATE_STRAVA_NAME', accessTokenEncrypted: 'PRIVATE_ACCESS', refreshTokenEncrypted: 'PRIVATE_REFRESH', expiresAt: 1, scopes: 'activity:write' } });
  await db.stravaInboxActivity.create({ data: { connectionId: connection.id, stravaActivityId: '9', title: 'PRIVATE_IMPORT', sportType: 'Run', startedAt: new Date(), durationSec: 3 } });
  await db.stravaWebhookEvent.create({ data: { eventKey: crypto.randomUUID(), ownerAthleteId: athleteId, objectId: '9', objectType: 'activity', aspectType: 'create', eventTime: 1, subscriptionId: 1 } });
  let revoked = 0;
  const deletion = createAccountDeletionService({ db, revokeStrava: async (encrypted) => {
    assert.equal(encrypted, 'PRIVATE_REFRESH'); assert.equal(await db.user.count({ where: { id: owner.id } }), 0); revoked++; throw new Error('Provider unavailable');
  } });
  const result = await deletion.deleteAccount(owner.id, input, identity);
  assert.deepEqual(result, { ok: true, providerRevoked: false }); assert.equal(revoked, 1);
  assert.equal(await db.user.count({ where: { id: owner.id } }), 0);
  for (const model of [db.account, db.passwordResetToken, db.placementRequest, db.workoutSaveRequest, db.accountDeletionAttempt, db.stravaConnection]) assert.equal(await (model as typeof db.account).count({ where: { userId: owner.id } }), 0);
  assert.equal(await db.activity.count({ where: { athleteId: owner.id } }), 0);
  assert.equal(await db.session.count({ where: { athleteId: owner.id } }), 0);
  assert.equal(await db.stravaInboxActivity.count({ where: { connectionId: connection.id } }), 0);
  assert.equal(await db.stravaWebhookEvent.count({ where: { ownerAthleteId: athleteId } }), 0);
  assert.ok(await db.session.findUnique({ where: { id: independent.id } }));
  assert.equal(await db.shareLink.count({ where: { id: { in: [ownedLink.id, incomingLink.id, outgoingLink.id] } } }), 0);
  assert.ok(await db.shareLink.findUnique({ where: { id: unrelatedLink.id } }));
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
  const before = await seedRetiredLink(owner.id, source.id);
  const failingDb = { ...db, $transaction: async (operation: (tx: unknown) => unknown, options: object) => db.$transaction(async (tx) => operation({ ...tx, user: { ...tx.user, delete: async () => { throw new Error('Injected deletion failure'); } } }), options) };
  const deletion = createAccountDeletionService({ db: failingDb as never });
  await assert.rejects(deletion.deleteAccount(owner.id, input, identity), /Injected deletion failure/);
  assert.deepEqual(await db.shareLink.findUniqueOrThrow({ where: { id: before.id } }), before);
  assert.ok(await db.user.findUnique({ where: { id: owner.id } }));
  const working = createAccountDeletionService({ db });
  const results = await Promise.all([working.deleteAccount(owner.id, input, identity), working.deleteAccount(owner.id, input, identity)]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(await db.user.count({ where: { id: owner.id } }), 0);
});
