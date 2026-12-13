import test from 'node:test';
import assert from 'node:assert/strict';
import { isWorkoutRide } from '../lib/home-summary.ts';
import { buildActivityTrace } from '../lib/activity-review.ts';
import { createCommunityService } from '../lib/community-service.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createStartedWorkoutService } from '../lib/started-workout-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const when = (day: number) => new Date(Date.UTC(2026, 11, day, 23, 30));
const blocks = [{ kind: 'work', zone: 3, durationSec: 60, sortOrder: 0 }];
const free = { kind: 'free', startSec: 0, endSec: 60, blocks: [{ startSec: 0, endSec: 60, step: null }] };
const workout = { kind: 'workout', sessionId: 123, title: 'Tempo', planSignature: '[]', counted: true, startSec: 0, endSec: 60, blocks: free.blocks };

test('Replay distinguishes Free ride, counted workouts and older recorded activities', () => {
  const activity = { completedAt: when(1), durationSec: 60, externalSource: null, importedSessionStatus: 'planned', recordedWith: 'ride', rideExecutionJson: null };
  const execution = (segment: typeof free | typeof workout) => JSON.stringify({ segments: [segment] });
  assert.equal(isWorkoutRide({ ...activity, rideExecutionJson: execution(free) }, 'athlete-started'), false);
  assert.equal(isWorkoutRide({ ...activity, rideExecutionJson: execution({ ...workout, counted: false }) }, 'athlete-started'), false);
  assert.equal(isWorkoutRide({ ...activity, rideExecutionJson: execution(workout), recordedWith: null }, 'athlete-started'), true);
  assert.equal(isWorkoutRide(activity, 'athlete-started'), true);
  assert.equal(isWorkoutRide({ ...activity, recordedWith: 'live' }, 'athlete-started'), true);
  assert.equal(isWorkoutRide({ ...activity, recordedWith: null, externalSource: 'STRAVA' }, 'activity-import'), false);
});

test('Home does not query outcomes for an absent account', async () => {
  const service = createAthleteService({ db: { user: { async findUnique() { return null; } }, activity: { async findMany() { assert.fail('unexpected outcome read'); } } } as never });
  assert.equal(await service.loadHomeDashboard(123), null);
});

test('Home lists the three newest owned workouts and rides, and Community fills a new rider’s card',
  { skip: disposableDatabaseSkip }, async () => {
    await withDisposableDatabase(async (db) => {
      const rider = await db.user.create({ data: { email: 'rider@home.test', onboardedAt: when(1) } });
      const other = await db.user.create({ data: { email: 'other@home.test', onboardedAt: when(1) } });
      const athlete = createAthleteService({ db });
      const starter = createStartedWorkoutService({ db, now: () => when(12) });

      const makeWorkout = (athleteId: number, title: string, updatedAt: Date, publishedAt?: Date, sport = 'BIKING') => db.session.create({
        data: { athleteId, title, sport, source: 'athlete-library', updatedAt, publishedAt, blocks: { create: blocks } },
      });
      const shared = await makeWorkout(other.id, 'Newest shared cycling workout', when(4), when(4));
      await makeWorkout(other.id, 'Older shared cycling workout', when(3), when(3));
      await makeWorkout(other.id, 'Third shared cycling workout', when(2), when(2));
      await makeWorkout(other.id, 'Fourth shared cycling workout', when(1), when(1));
      const privateWorkout = await makeWorkout(other.id, 'Unpublished', when(10));
      await makeWorkout(other.id, 'Retired shared run', when(5), when(5), 'RUNNING');
      const welcome = await athlete.loadHomeDashboard(rider.id);
      assert.equal(welcome?.newRider, true);
      assert.equal(welcome?.ftpWatts, null);
      assert.equal(welcome?.stravaConnected, false);
      assert.deepEqual(welcome?.community.map(({ title }) => title), [shared.title, 'Older shared cycling workout', 'Third shared cycling workout']);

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
      assert.deepEqual(welcomeWithCopy?.community, []);
      assert.deepEqual(welcomeWithCopy?.workouts.map(({ id, title }) => [id, title]), [[saved.workoutId, shared.title]]);
      await db.session.delete({ where: { id: saved.workoutId } });

      const original = await makeWorkout(rider.id, 'Ride again workout', when(10));
      const start = await starter.start(rider.id, { id: original.id, kind: 'workout' });
      assert.ok(start.ok);
      const ridden = await db.session.update({ where: { id: start.sessionId }, data: { status: 'completed', date: when(3) } });
      const trace = buildActivityTrace([{ elapsedSec: 0, powerWatts: 206 }], 60);
      const record = (sessionId: number, completedAt: Date, extra: Record<string, unknown> = {}) => db.activity.create({
        data: { athleteId: rider.id, sessionId, completedAt, durationSec: 60, segmentsJson: '[]', zoneDistributionJson: '[]', traceJson: JSON.stringify(trace), recordedWith: 'ride', ...extra },
      });
      await record(ridden.id, when(3), { importedSessionStatus: 'planned', importTitle: 'Recorded ride title' });
      const freeIds: number[] = [];
      for (const day of [4, 5, 6, 7]) {
        const session = await db.session.create({ data: { athleteId: rider.id, title: 'Free ride', sport: 'BIKING', source: 'activity-import', date: when(day) } });
        freeIds.push(session.id);
        await record(session.id, when(day), {
          rideExecutionJson: JSON.stringify({ segments: [free] }),
          stravaPostActivityId: day === 7 ? '741' : null,
          stravaPostUploadId: day === 6 ? '742' : null,
        });
      }
      const manual = await makeWorkout(rider.id, 'Old hand log', when(11));
      await db.session.update({ where: { id: manual.id }, data: { date: when(11) } });
      await record(manual.id, when(11), { recordedWith: null });
      const retired = await makeWorkout(rider.id, 'Old run', when(12), undefined, 'RUNNING');
      await record(retired.id, when(12));
      for (const day of [4, 8, 6, 7, 5]) await makeWorkout(rider.id, `Saved ${day}`, when(day));

      const home = await athlete.loadHomeDashboard(rider.id, { timeZone: 'Europe/Oslo' });
      assert.equal(home?.newRider, false);
      assert.deepEqual(home?.workouts.map(({ title }) => title), [original.title, 'Saved 8', 'Saved 7']);
      assert.deepEqual(home?.recentActivities.map(({ sessionId }) => sessionId), freeIds.slice(1).reverse());
      assert.ok(home?.recentActivities.every((ride) => ride.strava === null && ride.trace?.averagePowerWatts === 206));
      assert.deepEqual(home?.community, []);

      await db.stravaConnection.create({ data: {
        userId: rider.id, athleteId: '41', accessTokenEncrypted: 'fixture', refreshTokenEncrypted: 'fixture', scopes: 'activity:write', expiresAt: 1,
      } });
      const connected = await athlete.loadHomeDashboard(rider.id);
      assert.deepEqual(connected?.recentActivities.map(({ strava }) => strava?.kind), ['posted', 'processing', 'ready']);
      assert.deepEqual(await starter.start(other.id, { id: ridden.id, kind: 'replay' }), { ok: false, error: 'Workout not found.', status: 404 });
      assert.deepEqual(await starter.start(rider.id, { id: freeIds[0], kind: 'replay' }), { ok: false, error: 'Workout not found.', status: 404 });
      const replay = await starter.start(rider.id, { id: ridden.id, kind: 'replay' });
      assert.ok(replay.ok);
      assert.notEqual(replay.sessionId, ridden.id);
      assert.deepEqual(await starter.start(rider.id, { id: ridden.id, kind: 'replay' }), replay);

      await db.session.update({ where: { id: replay.sessionId }, data: { status: 'completed', date: when(12) } });
      await record(replay.sessionId, when(12), { importedSessionStatus: 'planned' });
      const repeated = await athlete.loadHomeDashboard(rider.id);
      assert.deepEqual(repeated?.workouts.map(({ title }) => title), [original.title, 'Saved 8', 'Saved 7']);
      assert.equal(await db.activity.count({ where: { sessionId: ridden.id } }), 1);

      // Editing a saved workout updates its displayed timestamp and duration.
      await db.session.update({
        where: { id: original.id },
        data: { updatedAt: when(13), blocks: { updateMany: { where: {}, data: { durationSec: 120 } } } },
      });
      const edited = await athlete.loadHomeDashboard(rider.id);
      assert.deepEqual(edited?.workouts.map(({ title, durationSec }) => [title, durationSec]), [
        [original.title, 120], ['Saved 8', 60], ['Saved 7', 60],
      ]);
    });
  });
