import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { createAccountService } from '../lib/account-service.ts';
import {
  ONBOARDING_FTP, ONBOARDING_PATH,
  isOnboardingFtp, onboardingDestination, recommendedFollowMode,
} from '../lib/onboarding.ts';
import { createOnboardingService } from '../lib/onboarding-service.ts';
import { parsePerformanceProfileJson } from '../lib/performance-profile.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const root = process.cwd();
// Thursday 10 December 2026, midday UTC.
const NOW = new Date('2026-12-10T12:00:00Z');

test('onboarding starts with 200 W and validates slider values', () => {
  assert.equal(ONBOARDING_FTP.initial, 200);
  assert.ok(isOnboardingFtp(200));
  for (const value of [95, 455, 202, 200.5, '200', null]) assert.equal(isOnboardingFtp(value), false, String(value));
});

test('onboarding continues to an allowed sign-in destination, otherwise Home', () => {
  assert.equal(onboardingDestination(undefined), '/athlete');
  assert.equal(onboardingDestination('/'), '/athlete');
  assert.equal(onboardingDestination('https://evil.example/athlete/ride/4'), '/athlete/ride/4', 'only the path survives, and it must be allowed');
  assert.equal(onboardingDestination('http://localhost:3000/athlete/ride/12?from=activity'), '/athlete/ride/12?from=activity', 'Auth.js passes newUser an absolute callbackUrl');
  assert.equal(onboardingDestination('//evil.example/athlete'), '/athlete');
  assert.equal(onboardingDestination('/athlete/settings'), '/athlete');
});

test('the recommended way to follow a workout matches the Start workout chooser', () => {
  assert.equal(recommendedFollowMode({ os: 'windows', webBluetooth: true, inDesktopApp: false }), 'trainer');
  assert.equal(recommendedFollowMode({ os: 'linux', webBluetooth: false, inDesktopApp: false }), 'trainer', 'the desktop app is the trainer route');
  assert.equal(recommendedFollowMode({ os: 'other', webBluetooth: true, inDesktopApp: false }), 'trainer', 'Android Chrome');
  assert.equal(recommendedFollowMode({ os: 'other', webBluetooth: false, inDesktopApp: false }), 'timer', 'iPhone');
});

test('new accounts reach onboarding from credentials sign-up and a first Google sign-in', async () => {
  const [authConfig, signup, schema, migration] = await Promise.all([
    readFile(path.join(root, 'auth.config.ts'), 'utf8'),
    readFile(path.join(root, 'app/(auth)/signup/page.tsx'), 'utf8'),
    readFile(path.join(root, 'prisma/schema.prisma'), 'utf8'),
    readFile(path.join(root, 'prisma/migrations/20261211150000_user_onboarded_at/migration.sql'), 'utf8'),
  ]);
  assert.match(authConfig, new RegExp(`newUser: '${ONBOARDING_PATH}'`));
  assert.match(signup, /router\.push\(callbackUrl \? `\/athlete\/welcome\?callbackUrl=\$\{encodeURIComponent\(callbackUrl\)\}` : '\/athlete\/welcome'\)/);
  assert.match(schema, /onboardedAt\s+DateTime\?\s+@db\.Timestamptz\(3\)/);
  assert.match(migration, /UPDATE "User" SET "onboardedAt" = "createdAt";/, 'existing accounts are never shown onboarding');
});

type FakeUser = { onboardedAt: Date | null; performanceProfileJson: string | null };

function fakeService(user: FakeUser, options: { profileFails?: boolean } = {}) {
  const calls = { transactions: 0, profile: [] as unknown[] };
  const tx = {
    user: {
      updateMany: async ({ where }: { where: { onboardedAt: null } }) => {
        if (where.onboardedAt !== null || user.onboardedAt !== null) return { count: 0 };
        user.onboardedAt = NOW;
        return { count: 1 };
      },
      findUnique: async () => user,
    },
  };
  const service = createOnboardingService({
    db: {
      user: { findUnique: async () => user },
      $transaction: async (run: (client: typeof tx) => Promise<unknown>) => {
        calls.transactions += 1;
        const before = { ...user };
        try {
          return await run(tx);
        } catch (error) {
          Object.assign(user, before);
          throw error;
        }
      },
    } as never,
    accounts: { updateProfile: async (userId: number, input: Record<string, unknown>, transaction: unknown) => { calls.profile.push({ userId, input, transaction }); return options.profileFails ? { ok: false as const, status: 400, error: 'FTP update failed.' } : { ok: true as const, updatedAt: NOW.toISOString() }; } } as never,
    now: () => NOW,
  });
  return { service, calls };
}

test('completion validates choices before claiming the account', async () => {
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: null };
  const { service, calls } = fakeService(user);
  assert.equal((await service.complete(5, { ftpWatts: 203 })).ok, false);
  assert.equal(calls.transactions, 0);
  assert.equal(user.onboardedAt, null);
});

test('completion saves FTP through the profile service inside the claim transaction', async () => {
  const profileJson = JSON.stringify({ heartRateMaxBpm: 188, cycling: { ftpWatts: null, thresholdHrBpm: 170 } });
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: profileJson };
  const { service, calls } = fakeService(user);
  const result = await service.complete(5, { ftpWatts: 215 });
  assert.deepEqual(result, { ok: true, onboarded: true });
  assert.equal(user.onboardedAt, NOW);

  const [profileCall] = calls.profile as { input: { performanceProfile: ReturnType<typeof parsePerformanceProfileJson> }; transaction: unknown }[];
  assert.equal(profileCall.input.performanceProfile.cycling.ftpWatts, 215);
  assert.equal(profileCall.input.performanceProfile.heartRateMaxBpm, 188, 'other targets are kept');
  assert.equal(profileCall.input.performanceProfile.cycling.thresholdHrBpm, 170);
  assert.ok(profileCall.transaction, 'the profile save joins the transaction');

  const again = await service.complete(5, { ftpWatts: 300 });
  assert.deepEqual(again, { ok: true, onboarded: false }, 'a finished onboarding is never applied twice');
  assert.equal(calls.profile.length, 1);
});

test('Skip setup only marks the account onboarded', async () => {
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: null };
  const { service, calls } = fakeService(user);
  assert.deepEqual(await service.complete(5, { ftpWatts: null }), { ok: true, onboarded: true });
  assert.equal(user.onboardedAt, NOW);
  assert.equal(calls.profile.length, 0);
  assert.equal(await service.getStart(5), null);
});

test('a failed FTP write rolls back the claim, so the request can be retried', async () => {
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: null };
  const { service } = fakeService(user, { profileFails: true });
  assert.deepEqual(await service.complete(5, { ftpWatts: 220 }), { ok: false, status: 400, error: 'FTP update failed.' });
  assert.equal(user.onboardedAt, null);
  assert.deepEqual(await service.getStart(5), { ftpWatts: null });
});

test('parallel completions apply once per account', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const existing = await db.user.create({ data: { email: 'onboarded-before@example.test', onboardedAt: new Date('2026-01-01T00:00:00Z') } });
    const fresh = await db.user.create({ data: { email: 'onboarding-new@example.test', performanceProfileJson: JSON.stringify({ heartRateMaxBpm: 190 }) } });
    const service = createOnboardingService({
      db,
      accounts: createAccountService({ db }),
      now: () => NOW,
    });

    assert.equal(await service.getStart(existing.id), null);
    assert.deepEqual(await service.getStart(fresh.id), { ftpWatts: null });

    const choices = { ftpWatts: 230 };
    const results = await Promise.all([1, 2, 3].map(() => service.complete(fresh.id, choices)));
    assert.ok(results.every((result) => result.ok));
    assert.equal(results.filter((result) => result.ok && result.onboarded).length, 1, 'one tab wins the claim');

    const saved = await db.user.findUniqueOrThrow({ where: { id: fresh.id }, select: { onboardedAt: true, performanceProfileJson: true } });
    assert.ok(saved.onboardedAt);
    const profile = parsePerformanceProfileJson(saved.performanceProfileJson);
    assert.equal(profile.cycling.ftpWatts, 230);
    assert.equal(profile.heartRateMaxBpm, 190);

  });
});
