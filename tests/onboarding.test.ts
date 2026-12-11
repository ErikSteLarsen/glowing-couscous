import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { createAccountService } from '../lib/account-service.ts';
import { createAthletePlannerService } from '../lib/athlete-planner-service.ts';
import {
  ONBOARDING_FTP, ONBOARDING_PATH, ONBOARDING_WORKOUT_SLUGS,
  isOnboardingFtp, isPlannableOnboardingDay, onboardingDestination, onboardingWeek, recommendedFollowMode,
} from '../lib/onboarding.ts';
import { createOnboardingService } from '../lib/onboarding-service.ts';
import { parsePerformanceProfileJson } from '../lib/performance-profile.ts';
import { workoutCatalog } from '../lib/workout-catalog/index.ts';
import { findCatalogWorkout } from '../lib/workout-catalog/query.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const root = process.cwd();
// Thursday 10 December 2026, midday UTC.
const NOW = new Date('2026-12-10T12:00:00Z');

test('onboarding offers three existing public library rides and a 200 W starting FTP', () => {
  assert.equal(ONBOARDING_WORKOUT_SLUGS.length, 3);
  for (const slug of ONBOARDING_WORKOUT_SLUGS) {
    assert.equal(findCatalogWorkout(workoutCatalog, slug)?.sport, 'BIKING', `${slug} is a library ride`);
  }
  assert.equal(ONBOARDING_FTP.initial, 200);
  assert.ok(isOnboardingFtp(200));
  for (const value of [95, 455, 202, 200.5, '200', null]) assert.equal(isOnboardingFtp(value), false, String(value));
});

test('only today and later days of the current Monday-to-Sunday week can be planned', () => {
  assert.deepEqual(onboardingWeek('2026-12-10'), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
  assert.deepEqual(onboardingWeek('2026-12-13')[0], '2026-12-07', 'Sunday belongs to the week that started on Monday');
  assert.equal(isPlannableOnboardingDay('2026-12-10', '2026-12-10'), true);
  assert.equal(isPlannableOnboardingDay('2026-12-13', '2026-12-10'), true);
  assert.equal(isPlannableOnboardingDay('2026-12-09', '2026-12-10'), false, 'yesterday');
  assert.equal(isPlannableOnboardingDay('2026-12-14', '2026-12-10'), false, 'next week');
});

test('onboarding continues to an allowed sign-in destination, otherwise Home', () => {
  assert.equal(onboardingDestination(undefined), '/athlete');
  assert.equal(onboardingDestination('/'), '/athlete');
  assert.equal(onboardingDestination('https://evil.example/athlete/ride/4'), '/athlete/ride/4', 'only the path survives, and it must be allowed');
  assert.equal(onboardingDestination('http://localhost:3000/athlete/ride/12?from=calendar'), '/athlete/ride/12?from=calendar', 'Auth.js passes newUser an absolute callbackUrl');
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

function fakeService(user: FakeUser, options: { planFails?: boolean } = {}) {
  const calls = { transactions: 0, profile: [] as unknown[], planner: [] as unknown[] };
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
    accounts: { updateProfile: async (userId: number, input: Record<string, unknown>, transaction: unknown) => { calls.profile.push({ userId, input, transaction }); return { ok: true as const, updatedAt: NOW.toISOString() }; } } as never,
    planner: {
      saveSession: async (...args: unknown[]) => {
        calls.planner.push(args);
        return options.planFails ? { ok: false as const, status: 400, error: 'Planning failed.' } : { ok: true as const, sessionIds: [91] };
      },
    } as never,
    now: () => NOW,
  });
  return { service, calls };
}

test('completion validates choices before claiming the account', async () => {
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: null };
  const { service, calls } = fakeService(user);
  assert.equal((await service.complete(5, { ftpWatts: 203 }, 'UTC')).ok, false);
  assert.equal((await service.complete(5, { plan: { slug: 'gentle-spin-30', date: '2026-12-11' } }, 'UTC')).ok, false, 'only the three onboarding rides');
  const yesterday = await service.complete(5, { plan: { slug: ONBOARDING_WORKOUT_SLUGS[0], date: '2026-12-09' } }, 'UTC');
  assert.deepEqual(yesterday, { ok: false, status: 400, error: 'Choose today or a later day this week.' });
  assert.equal((await service.complete(5, { plan: { slug: ONBOARDING_WORKOUT_SLUGS[0], date: '2026-12-14' } }, 'UTC')).ok, false, 'next week');
  // 23:30 on Wednesday in UTC is already Thursday in Oslo.
  const late = createOnboardingService({ db: { user: { findUnique: async () => user }, $transaction: async () => ({ ok: true }) } as never, now: () => new Date('2026-12-09T23:30:00Z') });
  assert.equal((await late.complete(5, { plan: { slug: ONBOARDING_WORKOUT_SLUGS[0], date: '2026-12-09' } }, 'Europe/Oslo')).ok, false);
  assert.equal(calls.transactions, 0);
  assert.equal(user.onboardedAt, null);
});

test('completion saves FTP and the plan through their owners inside the claim transaction', async () => {
  const profileJson = JSON.stringify({ heartRateMaxBpm: 188, cycling: { ftpWatts: null, thresholdHrBpm: 170 } });
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: profileJson };
  const { service, calls } = fakeService(user);
  const result = await service.complete(5, { ftpWatts: 215, plan: { slug: 'thread-the-reed', date: '2026-12-12' } }, 'UTC');
  assert.deepEqual(result, { ok: true, onboarded: true, sessionIds: [91] });
  assert.equal(user.onboardedAt, NOW);

  const [profileCall] = calls.profile as { input: { performanceProfile: ReturnType<typeof parsePerformanceProfileJson> }; transaction: unknown }[];
  assert.equal(profileCall.input.performanceProfile.cycling.ftpWatts, 215);
  assert.equal(profileCall.input.performanceProfile.heartRateMaxBpm, 188, 'other targets are kept');
  assert.equal(profileCall.input.performanceProfile.cycling.thresholdHrBpm, 170);
  assert.ok(profileCall.transaction, 'the profile save joins the transaction');

  const [plannerCall] = calls.planner as unknown[][];
  assert.equal(plannerCall[0], 5);
  assert.deepEqual((plannerCall[1] as { dates: string[] }).dates, ['2026-12-12']);
  assert.equal((plannerCall[1] as { title: string }).title, findCatalogWorkout(workoutCatalog, 'thread-the-reed')?.name);
  assert.deepEqual(plannerCall[3], { catalogWorkoutSlug: 'thread-the-reed' });
  assert.ok(plannerCall[4], 'the planner write joins the transaction');

  const again = await service.complete(5, { ftpWatts: 300, plan: { slug: 'bellows-primer', date: '2026-12-13' } }, 'UTC');
  assert.deepEqual(again, { ok: true, onboarded: false, sessionIds: [] }, 'a finished onboarding is never applied twice');
  assert.equal(calls.profile.length, 1);
  assert.equal(calls.planner.length, 1);
});

test('Skip setup only marks the account onboarded', async () => {
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: null };
  const { service, calls } = fakeService(user);
  assert.deepEqual(await service.complete(5, { ftpWatts: null, plan: null }, 'UTC'), { ok: true, onboarded: true, sessionIds: [] });
  assert.equal(user.onboardedAt, NOW);
  assert.equal(calls.profile.length + calls.planner.length, 0);
  assert.equal(await service.getStart(5), null);
});

test('a failed plan rolls back the claim, so the request can be retried', async () => {
  const user: FakeUser = { onboardedAt: null, performanceProfileJson: null };
  const { service } = fakeService(user, { planFails: true });
  assert.deepEqual(await service.complete(5, { ftpWatts: 220, plan: { slug: 'thread-the-reed', date: '2026-12-11' } }, 'UTC'), { ok: false, status: 400, error: 'Planning failed.' });
  assert.equal(user.onboardedAt, null);
  assert.deepEqual(await service.getStart(5), { ftpWatts: null });
});

test('parallel completions for one account apply once, and a failed plan leaves nothing behind', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const existing = await db.user.create({ data: { email: 'onboarded-before@example.test', onboardedAt: new Date('2026-01-01T00:00:00Z') } });
    const fresh = await db.user.create({ data: { email: 'onboarding-new@example.test', performanceProfileJson: JSON.stringify({ heartRateMaxBpm: 190 }) } });
    const service = createOnboardingService({
      db,
      accounts: createAccountService({ db }),
      planner: createAthletePlannerService({ db }),
      now: () => NOW,
    });

    assert.equal(await service.getStart(existing.id), null);
    assert.deepEqual(await service.getStart(fresh.id), { ftpWatts: null });

    const choices = { ftpWatts: 230, plan: { slug: 'steady-aerobic-hour-60', date: '2026-12-11' } };
    const results = await Promise.all([1, 2, 3].map(() => service.complete(fresh.id, choices, 'UTC')));
    assert.ok(results.every((result) => result.ok));
    assert.equal(results.filter((result) => result.ok && result.onboarded).length, 1, 'one tab wins the claim');

    const sessions = await db.session.findMany({ where: { athleteId: fresh.id }, select: { title: true, date: true, catalogWorkoutSlug: true } });
    assert.equal(sessions.length, 1, 'the workout is planned once');
    assert.equal(sessions[0].catalogWorkoutSlug, 'steady-aerobic-hour-60');
    assert.equal(sessions[0].date?.toISOString().slice(0, 10), '2026-12-11');
    const saved = await db.user.findUniqueOrThrow({ where: { id: fresh.id }, select: { onboardedAt: true, performanceProfileJson: true } });
    assert.ok(saved.onboardedAt);
    const profile = parsePerformanceProfileJson(saved.performanceProfileJson);
    assert.equal(profile.cycling.ftpWatts, 230);
    assert.equal(profile.heartRateMaxBpm, 190);

    const rollback = await db.user.create({ data: { email: 'onboarding-rollback@example.test' } });
    const failing = createOnboardingService({
      db,
      accounts: createAccountService({ db }),
      planner: { saveSession: async () => ({ ok: false as const, status: 400, error: 'Planning failed.' }) } as never,
      now: () => NOW,
    });
    assert.equal((await failing.complete(rollback.id, choices, 'UTC')).ok, false);
    const untouched = await db.user.findUniqueOrThrow({ where: { id: rollback.id }, select: { onboardedAt: true, performanceProfileJson: true } });
    assert.equal(untouched.onboardedAt, null, 'the claim rolls back');
    assert.equal(parsePerformanceProfileJson(untouched.performanceProfileJson).cycling.ftpWatts, null, 'FTP rolls back with it');
  });
});
