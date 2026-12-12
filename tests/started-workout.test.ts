import test from 'node:test';
import assert from 'node:assert/strict';

import { createActivityImportService } from '../lib/activity-import-service.ts';
import { createAthleteCompletionService } from '../lib/athlete-completion-service.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createStartedWorkoutService, type StartSource } from '../lib/started-workout-service.ts';
import { createWorkoutLibraryService } from '../lib/workout-library-service.ts';
import { workoutCatalog } from '../lib/workout-catalog/index.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const SLUG = 'falling-ridgeline';
const DAY = '2026-11-19';
const now = () => new Date(2026, 10, 19, 12);
const ride = (plannedSessionId: number) => ({
  title: 'Ride', recorder: 'ride', sport: 'BIKING', startedAt: '2026-11-19T10:00:00.000Z', localDay: DAY, durationSec: 600,
  distanceMeters: null, elevationGainMeters: null, points: [{ elapsedSec: 0, powerWatts: 200 }], plannedSessionId,
});

test('a started workout stays outside the library until the ride is saved to activity history', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { email: 'started@example.test' } });
    const started = createStartedWorkoutService({ db, now });
    const athletes = createAthleteService({ db, now });
    const imports = createActivityImportService({ db: db as never });
    const previousSchedule = await db.session.create({ data: {
      athleteId: athlete.id, sport: 'BIKING', title: 'A dated copy', date: new Date(DAY),
      catalogWorkoutSlug: SLUG, source: 'athlete-library-copy',
    } });

    const results = await Promise.all(Array.from({ length: 4 }, () => started.start(athlete.id, { kind: 'catalog', slug: SLUG })));
    const ids = new Set(results.map((result) => (result.ok ? result.sessionId : 0)));
    assert.equal(ids.size, 1, 'concurrent starts share a session');
    const [sessionId] = ids;
    assert.notEqual(sessionId, previousSchedule.id);
    assert.deepEqual(await createWorkoutLibraryService({ db }).listForOwner(athlete.id), []);
    assert.equal(await athletes.loadSessionDetail(athlete.id, sessionId), null);
    assert.equal((await athletes.loadSessionDetail(athlete.id, sessionId, { includeUnsaved: true }))?.session.unsaved, true);
    assert.deepEqual((await athletes.listRideSessionStates(athlete.id, [sessionId])).map(({ status }) => status), ['planned']);

    const saved = await imports.importForUser(athlete.id, ride(sessionId));
    assert.ok(saved.ok);
    assert.equal(saved.sessionId, sessionId);
    const dated = await db.session.findUniqueOrThrow({ where: { id: sessionId }, include: { plan: true } });
    assert.equal(dated.date?.toISOString(), `${DAY}T00:00:00.000Z`);
    assert.equal(dated.plan, null);
    const feed = await athletes.loadActivityFeed(athlete.id);
    assert.deepEqual(feed?.activities.map((activity) => activity.sessionId), [sessionId]);

    const again = await started.start(athlete.id, { kind: 'catalog', slug: SLUG });
    assert.ok(again.ok && again.sessionId !== sessionId, 'a saved one is not reused');

    assert.deepEqual(await imports.deleteActivityForUser(athlete.id, saved.activityId), { ok: true, deletedSession: true });
  });
});

test('starting a public workout again resumes the unfinished session after a title-only change', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { email: 'renamed@example.test' } });
    const slug = 'run-intervals-75-5x8-lt2';
    const workout = workoutCatalog.find(workout => workout.slug === slug);
    assert.ok(workout);
    const source: StartSource = { kind: 'catalog', slug };
    const startWith = (catalog: typeof workoutCatalog) => createStartedWorkoutService({ db, now, catalog }).start(athlete.id, source);
    const original = await startWith([{ ...workout, name: 'Threshold Run 5 × 8' }]);
    assert.ok(original.ok);

    assert.deepEqual(await startWith([workout]), original);
    const changed = await startWith([{ ...workout, summary: 'Updated workout instructions.' }]);
    assert.ok(changed.ok);
    assert.notEqual(changed.sessionId, original.sessionId);
  });
});

test('marking a started workout as done puts it on the athlete\u2019s day', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { email: 'done@example.test' } });
    const result = await createStartedWorkoutService({ db, now }).start(athlete.id, { kind: 'catalog', slug: SLUG });
    assert.ok(result.ok);
    const completion = createAthleteCompletionService({ db: db as never });
    assert.equal((await completion.completeSession(athlete.id, result.sessionId, {})).ok, false);
    assert.equal((await completion.completeSession(athlete.id, result.sessionId, { localDay: DAY })).ok, true);
    const saved = await db.session.findUniqueOrThrow({ where: { id: result.sessionId } });
    assert.equal(saved.date?.toISOString(), `${DAY}T00:00:00.000Z`);
    assert.equal(saved.status, 'completed');
  });
});

test('rejects unknown workouts', async () => {
  const service = createStartedWorkoutService({ db: {} as never });
  assert.equal((await service.start(1, { kind: 'catalog', slug: 'missing' })).ok, false);
});
