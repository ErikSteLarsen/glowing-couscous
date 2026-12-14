import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommunityService, parseCommunityCursor, publicAuthorName } from '../lib/community-service.ts';
import { createWorkoutLibraryService } from '../lib/workout-library-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('authors appear by first name and last initial', () => {
  assert.equal(publicAuthorName('Erik Stensrud Larsen'), 'Erik L.');
  assert.equal(publicAuthorName('  Mara  '), 'Mara');
  assert.equal(publicAuthorName(null), 'A TempoBuilder athlete');
  assert.equal(publicAuthorName(''), 'A TempoBuilder athlete');
  assert.equal(publicAuthorName('mara@example.test'), 'A TempoBuilder athlete');
  assert.equal(publicAuthorName('Mara mara@example.test'), 'A TempoBuilder athlete');
});

test('PostgreSQL Community workouts can be published, copied, edited, and made private', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const community = createCommunityService({ db });
    const library = createWorkoutLibraryService({ db });
    const author = await db.user.create({ data: { email: 'author@example.test', name: 'Mara Lind Berg' } });
    const viewer = await db.user.create({ data: { email: 'viewer@example.test', name: 'Jonas' } });
    const block = { kind: 'work', zone: 2, durationSec: 1800, targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: 100, targetHigh: 100, targetLowDecimal: '99.5', targetHighDecimal: '100.5', note: 'Steady', sortOrder: 0 };
    const easy = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Easy spin', updatedAt: new Date('2026-01-01T00:00:00Z'), athleteNotes: 'private note', blocks: { create: [block] } } });
    const hills = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Hills', blocks: { create: [{ ...block, zone: 4, durationSec: 120, reps: 6 }] } } });
    const unrelated = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Private ride', blocks: { create: [block] } } });

    // Everything starts private.
    assert.deepEqual((await community.listWorkouts(viewer.id)).workouts, []);
    assert.equal((await community.copyWorkout(viewer.id, easy.id, crypto.randomUUID())).ok, false);

    // Only the owner can change visibility.
    assert.equal((await community.setWorkoutPublic(viewer.id, easy.id, true)).ok, false);

    assert.deepEqual(await community.setWorkoutPublic(author.id, easy.id, true), { ok: true });
    assert.deepEqual(await community.setWorkoutPublic(author.id, hills.id, true), { ok: true });
    const published = await db.session.findUniqueOrThrow({ where: { id: easy.id } });
    assert.ok(published.publishedAt);
    assert.deepEqual(published.updatedAt, easy.updatedAt);
    const { workouts } = await community.listWorkouts(viewer.id);
    assert.deepEqual(workouts.map(workout => workout.title).sort(), ['Easy spin', 'Hills']);
    assert.equal(workouts[0].author, 'Mara B.');
    assert.equal('athleteNotes' in workouts[0], false);
    assert.equal('athlete' in workouts[0], false);
    assert.deepEqual((await community.listWorkouts(author.id)).workouts, [], 'your own shared workouts are not listed back to you');
    // Copying one workout; later edits to a shared workout are live, while copies keep the original.
    const single = await community.copyWorkout(viewer.id, hills.id, crypto.randomUUID());
    assert.equal(single.ok, true);
    const original = await library.getForOwner(author.id, hills.id);
    assert.ok(original?.publishedAt);
    const saved = await library.saveForOwner(author.id, { mode: 'create', title: 'Hill repeats', summary: 'Updated', blocks: [{ kind: 'work', zone: 4, durationSec: 90, reps: 8 }] }, hills.id);
    assert.equal(saved.ok, true, JSON.stringify(saved));
    assert.equal((await community.getWorkout(viewer.id, hills.id))?.title, 'Hill repeats');
    assert.ok((await db.session.findUniqueOrThrow({ where: { id: hills.id } })).publishedAt, 'editing keeps a workout public');
    if (single.ok) assert.equal((await library.getForOwner(viewer.id, single.workoutId))?.title, 'Hills');

    assert.deepEqual(await community.setWorkoutPublic(author.id, easy.id, false), { ok: true });
    const unpublished = await db.session.findUniqueOrThrow({ where: { id: easy.id } });
    assert.equal(unpublished.publishedAt, null);
    assert.deepEqual(unpublished.updatedAt, easy.updatedAt);
    assert.deepEqual((await community.listWorkouts(viewer.id)).workouts.map(workout => workout.title), ['Hill repeats']);
    assert.equal(await community.getWorkout(viewer.id, easy.id), null);
    assert.equal((await community.getWorkout(author.id, hills.id))?.mine, true);
    assert.equal(await community.getWorkout(viewer.id, unrelated.id), null);
    assert.deepEqual(await library.deleteForOwner(author.id, hills.id), { ok: true, sessionId: hills.id });
    if (single.ok) assert.equal((await library.getForOwner(viewer.id, single.workoutId))?.title, 'Hills');

  });
});

test('PostgreSQL retried and double-submitted copies return the first copy instead of a duplicate', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const community = createCommunityService({ db });
    const author = await db.user.create({ data: { email: 'retry-author@example.test', name: 'Retry Author' } });
    const viewer = await db.user.create({ data: { email: 'retry-viewer@example.test', name: 'Retry Viewer' } });
    const workout = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Threshold', blocks: { create: [{ kind: 'work', zone: 4, durationSec: 1200, sortOrder: 0 }] } } });
    assert.equal((await community.setWorkoutPublic(author.id, workout.id, true)).ok, true);
    const otherWorkout = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Easy' } });
    const retryKey = crypto.randomUUID();
    const first = await community.copyWorkout(viewer.id, workout.id, retryKey);
    assert.ok(first.ok);
    assert.deepEqual(await community.copyWorkout(viewer.id, workout.id, retryKey), first);
    assert.equal((await community.copyWorkout(viewer.id, otherWorkout.id, retryKey)).ok, false);
    assert.equal((await community.copyWorkout(viewer.id, workout.id, 'short')).ok, false);

    // Concurrent double submits create one copy and both get it.
    const workoutKey = crypto.randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => community.copyWorkout(viewer.id, workout.id, workoutKey)));
    assert.ok(results.every(result => result.ok));
    assert.equal(new Set(results.map(result => result.ok ? result.workoutId : 0)).size, 1);
    // Replaying a copy the viewer deleted reports it once; trying again makes a new copy.
    const deleteKey = crypto.randomUUID();
    const doomed = await community.copyWorkout(viewer.id, workout.id, deleteKey);
    assert.equal(doomed.ok, true);
    if (doomed.ok) await db.session.delete({ where: { id: doomed.workoutId } });
    const gone = await community.copyWorkout(viewer.id, workout.id, deleteKey);
    assert.equal(gone.ok, false);
    assert.equal(gone.ok ? 0 : gone.status, 410);
    const again = await community.copyWorkout(viewer.id, workout.id, deleteKey);
    assert.equal(again.ok, true);
    if (again.ok && doomed.ok) assert.notEqual(again.workoutId, doomed.workoutId);

    // Keys belong to one account: another viewer's key never returns this copy.
    const other = await db.user.create({ data: { email: 'retry-other@example.test' } });
    const otherCopy = await community.copyWorkout(other.id, workout.id, retryKey);
    assert.equal(otherCopy.ok, true);
    if (otherCopy.ok && first.ok) assert.notEqual(otherCopy.workoutId, first.workoutId);
  });
});

test('Community reaches older workouts through tied publication dates even when the boundary goes private', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const community = createCommunityService({ db });
    const author = await db.user.create({ data: { email: 'publisher@example.test' } });
    const viewer = await db.user.create({ data: { email: 'reader@example.test' } });
    const shared = { source: 'athlete-library', athleteId: author.id, publishedAt: new Date() };
    await db.session.createMany({ data: [
      ...Array.from({ length: 305 }, (_, i) => ({ ...shared, title: 'Shared ' + i })),
      { ...shared, title: 'Private', publishedAt: null },
      { ...shared, title: 'My workout', athleteId: viewer.id },
    ] });
    assert.equal(await community.countWorkouts(viewer.id), 305);
    let page = await community.listWorkouts(viewer.id);
    const cards = [...page.workouts];
    assert.ok(page.next);
    await community.setWorkoutPublic(author.id, cards.at(-1)!.id, false);
    while (page.next) {
      const cursor = parseCommunityCursor(page.next);
      assert.ok(cursor);
      page = await community.listWorkouts(viewer.id, cursor);
      cards.push(...page.workouts);
      assert.ok(cards.length <= 305);
    }
    assert.deepEqual(cards.map(card => card.title), Array.from({ length: 305 }, (_, i) => 'Shared ' + (304 - i)));
    assert.ok(cards.every(card => !('blocks' in card) && !('athleteId' in card)));
  });
});
