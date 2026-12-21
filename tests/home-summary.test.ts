import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivityTrace } from '../lib/activity-review.ts';
import { createCommunityService } from '../lib/community-service.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createStartedWorkoutService } from '../lib/started-workout-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const when = (day: number) => new Date(Date.UTC(2026, 11, day, 23, 30));
const blocks = [{ kind: 'work', zone: 3, durationSec: 60, sortOrder: 0 }];
const free = { kind: 'free', startSec: 0, endSec: 60, blocks: [{ startSec: 0, endSec: 60, step: null }] };
test('Home does not query outcomes for an absent account', async () => {
  const service = createAthleteService({ db: { user: { async findUnique() { return null; } }, activity: { async findMany() { assert.fail('unexpected outcome read'); } } } as never });
  assert.equal(await service.loadHomeDashboard(123), null);
});

test('Home lists three owned workouts and counts rides beyond the newest fifteen',
  { skip: disposableDatabaseSkip }, async () => {
    await withDisposableDatabase(async (db) => {
      const rider = await db.user.create({ data: { email: 'rider@home.test', onboardedAt: when(1) } });
      const other = await db.user.create({ data: { email: 'other@home.test', onboardedAt: when(1) } });
      const athlete = createAthleteService({ db });
      const starter = createStartedWorkoutService({ db, now: () => when(12) });

      const makeWorkout = (athleteId: number, title: string, updatedAt: Date, publishedAt?: Date) => db.session.create({
        data: { athleteId, title, source: 'athlete-library', createdAt: updatedAt, updatedAt, publishedAt, blocks: { create: blocks } },
      });
      const shared = await makeWorkout(other.id, 'Newest shared cycling workout', when(4), when(4));
      await makeWorkout(other.id, 'Older shared cycling workout', when(3), when(3));
      await makeWorkout(other.id, 'Third shared cycling workout', when(2), when(2));
      await makeWorkout(other.id, 'Fourth shared cycling workout', when(1), when(1));
      const privateWorkout = await makeWorkout(other.id, 'Unpublished', when(10));
      const welcome = await athlete.loadHomeDashboard(rider.id);
      assert.equal(welcome?.newRider, true);
      assert.equal(welcome?.ftpWatts, null);
      assert.equal(welcome?.stravaConnected, false);

      const communityStart = await starter.start(rider.id, { id: shared.id, kind: 'community' });
      assert.ok(communityStart.ok);
      assert.deepEqual(await starter.start(rider.id, { id: shared.id, kind: 'community' }), communityStart);
      assert.deepEqual(await starter.start(rider.id, { id: privateWorkout.id, kind: 'community' }), { ok: false, error: 'Workout not found.', status: 404 });
      const startedShared = await db.session.findUniqueOrThrow({ where: { id: communityStart.sessionId } });
      assert.equal(startedShared.athleteId, rider.id);
      assert.equal(startedShared.publishedAt, null);

      const saved = await createCommunityService({ db }).copyWorkout(rider.id, shared.id, crypto.randomUUID());
      assert.ok(saved.ok);
      const welcomeWithCopy = await athlete.loadHomeDashboard(rider.id);
      assert.equal(welcomeWithCopy?.newRider, false);
      assert.deepEqual(welcomeWithCopy?.workouts.map(({ id, title }) => [id, title]), [[saved.workoutId, shared.title]]);
      await db.session.delete({ where: { id: saved.workoutId } });

      const trace = buildActivityTrace([{ elapsedSec: 0, powerWatts: 206 }], 60);
      const record = (sessionId: number, completedAt: Date, extra: Record<string, unknown> = {}) => db.activity.create({
        data: { athleteId: rider.id, sessionId, completedAt, durationSec: 60, segmentsJson: '[]', zoneDistributionJson: '[]', traceJson: JSON.stringify(trace), recordedWith: 'ride', ...extra },
      });
      const freeIds: number[] = [];
      for (const day of [4, 5, 6, 7]) {
        const session = await db.session.create({ data: { athleteId: rider.id, title: 'Free ride', source: 'activity-import', date: when(day) } });
        freeIds.push(session.id);
        await record(session.id, when(day), {
          rideExecutionJson: JSON.stringify({ segments: [free] }),
          stravaPostActivityId: day === 7 ? '741' : null,
          stravaPostUploadId: day === 6 ? '742' : null,
        });
      }
      const ridesOnly = await athlete.loadHomeDashboard(rider.id);
      assert.equal(ridesOnly?.newRider, false);
      assert.deepEqual(ridesOnly?.workouts, []);
      assert.equal(ridesOnly?.activityCount, 4);

      const missing = await db.activity.update({ where: { sessionId: freeIds[3] }, data: { traceJson: null } });
      const firstRead = await athlete.loadHomeDashboard(rider.id);
      assert.deepEqual(firstRead?.missingTraceIds, [missing.id]);
      assert.equal(firstRead?.recentActivities[0].trace, null);
      assert.equal((await db.activity.findUniqueOrThrow({ where: { id: missing.id } })).traceJson, null);
      await athlete.fillActivityTraces(rider.id, [missing.id]);
      assert.deepEqual((await athlete.loadHomeDashboard(rider.id))?.missingTraceIds, []);
      await db.activity.update({ where: { id: missing.id }, data: { traceJson: JSON.stringify(trace) } });

      const original = await makeWorkout(rider.id, 'Tempo intervals', when(10));
      const start = await starter.start(rider.id, { id: original.id, kind: 'workout' });
      assert.ok(start.ok);
      const ridden = await db.session.update({ where: { id: start.sessionId }, data: { status: 'completed', date: when(3) } });
      await record(ridden.id, when(3), { importTitle: 'Recorded ride title' });
      for (const day of [4, 8, 6, 7, 5]) await makeWorkout(rider.id, `Saved ${day}`, when(day));

      const home = await athlete.loadHomeDashboard(rider.id, { timeZone: 'Europe/Oslo' });
      assert.equal(home?.newRider, false);
      assert.deepEqual(home?.workouts.map(({ title }) => title), [original.title, 'Saved 8', 'Saved 7']);
      assert.deepEqual(home?.recentActivities.map(({ sessionId }) => sessionId), [...freeIds].reverse().concat(ridden.id));
      assert.ok(home?.recentActivities.every((ride) => ride.strava === null && ride.trace?.averagePowerWatts === 206));

      await db.stravaConnection.create({ data: {
        userId: rider.id, athleteId: '41', accessTokenEncrypted: 'fixture', refreshTokenEncrypted: 'fixture', scopes: 'activity:write', expiresAt: 1,
      } });
      const connected = await athlete.loadHomeDashboard(rider.id);
      assert.deepEqual(connected?.recentActivities.slice(0, 3).map(({ strava }) => strava?.kind), ['posted', 'processing', 'ready']);
      for (let day = 8; day <= 18; day++) {
        const session = await db.session.create({ data: { athleteId: rider.id, title: 'Free ride', source: 'activity-import', date: when(day) } });
        await record(session.id, when(day));
      }
      const full = await athlete.loadHomeDashboard(rider.id);
      assert.equal(full?.activityCount, 16);
      assert.equal(full?.recentActivities.length, 15);
      assert.equal(full?.recentActivities.at(-1)?.sessionId, freeIds[0]);

      // A completed activity cannot be used as a saved-workout source.
      assert.deepEqual(await starter.start(rider.id, { id: ridden.id, kind: 'workout' }), { ok: false, error: 'Workout not found.', status: 404 });
      assert.equal(home?.workouts[0].edited, false);

      // Editing a saved workout updates its displayed timestamp and duration.
      await db.session.update({
        where: { id: original.id },
        data: { updatedAt: when(13), blocks: { updateMany: { where: {}, data: { durationSec: 120 } } } },
      });
      const edited = await athlete.loadHomeDashboard(rider.id);
      assert.deepEqual(edited?.workouts.map(({ title, durationSec, edited }) => [title, durationSec, edited]), [
        [original.title, 120, true], ['Saved 8', 60, false], ['Saved 7', 60, false],
      ]);
    });
  });
