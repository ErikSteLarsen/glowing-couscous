import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommunityService, publicAuthorName } from '../lib/community-service.ts';
import { createTemplateService } from '../lib/template-service.ts';
import { createAthletePlannerService } from '../lib/athlete-planner-service.ts';
import { createWorkoutLibraryService } from '../lib/workout-library-service.ts';
import { templateDatesForSelection } from '../lib/template-period.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('authors appear by first name and last initial', () => {
  assert.equal(publicAuthorName('Erik Stensrud Larsen'), 'Erik L.');
  assert.equal(publicAuthorName('  Mara  '), 'Mara');
  assert.equal(publicAuthorName(null), 'A TempoBuilder athlete');
  assert.equal(publicAuthorName(''), 'A TempoBuilder athlete');
  assert.equal(publicAuthorName('mara@example.test'), 'A TempoBuilder athlete');
  assert.equal(publicAuthorName('Mara mara@example.test'), 'A TempoBuilder athlete');
});

test('PostgreSQL community sharing: plans share their workouts, others see and copy them, private stays private', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const community = createCommunityService({ db });
    const templates = createTemplateService({ db });
    const library = createWorkoutLibraryService({ db });
    const planner = createAthletePlannerService({ db });
    const author = await db.user.create({ data: { email: 'author@example.test', name: 'Mara Lind Berg', role: 'ATHLETE' } });
    const viewer = await db.user.create({ data: { email: 'viewer@example.test', name: 'Jonas', role: 'ATHLETE' } });
    const block = { kind: 'work', zone: 2, durationSec: 1800, targetType: 'pace', targetMode: 'relative', targetReference: 'profile-pace-zone-2', targetLow: 100, targetHigh: 100, targetLowDecimal: '99.5', targetHighDecimal: '100.5', note: 'Steady', sortOrder: 0 };
    const easy = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Easy run', sport: 'RUNNING', athleteNotes: 'private note', blocks: { create: [block] } } });
    const hills = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Hills', sport: 'RUNNING', blocks: { create: [{ ...block, zone: 4, durationSec: 120, reps: 6 }] } } });
    const unrelated = await db.session.create({ data: { source: 'athlete-library', athleteId: author.id, title: 'Private ride', sport: 'BIKING', blocks: { create: [block] } } });
    assert.deepEqual(await templates.saveForOwner(author.id, { name: 'Base week', summary: 'Two runs', entries: [{ weekday: 0, workoutId: easy.id }, { weekday: 2, workoutId: easy.id }, { weekday: 4, catalogWorkoutSlug: 'easy-run' }] }), { error: null });
    const plan = await db.template.findFirstOrThrow({ where: { ownerId: author.id } });

    // Everything starts private.
    assert.deepEqual(await community.listWorkouts(viewer.id), []);
    assert.deepEqual(await community.listPlans(viewer.id), []);
    assert.equal((await community.copyWorkout(viewer.id, easy.id)).ok, false);
    assert.equal((await community.copyPlan(viewer.id, plan.id)).ok, false);

    // Only the owner can change visibility.
    assert.equal((await community.setPlanPublic(viewer.id, plan.id, true)).ok, false);
    assert.equal((await community.setWorkoutPublic(viewer.id, easy.id, true)).ok, false);

    // The owner must have reviewed every workout the plan would share.
    const stale = await community.setPlanPublic(author.id, plan.id, true, []);
    assert.equal(stale.ok, false);
    assert.equal((await db.template.findUniqueOrThrow({ where: { id: plan.id } })).publishedAt, null);
    const shared = await community.setPlanPublic(author.id, plan.id, true, [easy.id]);
    assert.deepEqual(shared, { ok: true, sharedWorkouts: 1 });
    const workouts = await community.listWorkouts(viewer.id);
    assert.deepEqual(workouts.map(workout => workout.title), ['Easy run']);
    assert.equal(workouts[0].author, 'Mara B.');
    assert.equal('athleteNotes' in workouts[0], false);
    assert.equal('athlete' in workouts[0], false);
    assert.deepEqual(await community.listWorkouts(author.id), [], 'your own shared workouts are not listed back to you');
    const plans = await community.listPlans(viewer.id);
    assert.equal(plans.length, 1);
    assert.equal(plans[0].author, 'Mara B.');
    assert.deepEqual(plans[0].entries.map(entry => [entry.weekday, entry.title]), [[0, 'Easy run'], [2, 'Easy run'], [4, plans[0].entries[2].title]]);
    assert.equal('routineJson' in plans[0], false);
    assert.equal(await db.session.count({ where: { id: unrelated.id, publishedAt: { not: null } } }), 0);

    // A workout a shared plan uses stays public until the plan is private.
    const refused = await community.setWorkoutPublic(author.id, easy.id, false);
    assert.equal(refused.ok, false);
    assert.match(refused.ok ? '' : refused.error, /Base week/);

    // Editing a shared plan shares workouts added to it, once the owner confirmed them.
    const edited = { name: 'Base week', entries: [{ weekday: 0, workoutId: easy.id }, { weekday: 3, workoutId: hills.id }] };
    assert.ok((await templates.saveForOwner(author.id, edited, plan.id)).error);
    assert.equal((await db.session.findUniqueOrThrow({ where: { id: hills.id } })).publishedAt, null);
    assert.deepEqual(await templates.saveForOwner(author.id, { ...edited, shareWorkoutIds: [hills.id] }, plan.id), { error: null });
    assert.ok((await db.session.findUniqueOrThrow({ where: { id: hills.id } })).publishedAt);

    // Copying a plan copies its own workouts so the copy stays editable and placeable.
    const copy = await community.copyPlan(viewer.id, plan.id);
    assert.equal(copy.ok, true);
    if (!copy.ok) return;
    assert.equal(copy.copiedWorkouts, 2);
    const copied = await db.template.findUniqueOrThrow({ where: { id: copy.templateId } });
    assert.equal(copied.ownerId, viewer.id);
    assert.equal(copied.publishedAt, null);
    const viewerWorkouts = await library.listForOwner(viewer.id);
    assert.deepEqual(viewerWorkouts.map(workout => workout.title).sort(), ['Easy run', 'Hills']);
    assert.ok(viewerWorkouts.every(workout => workout.publishedAt === null && workout.athleteNotes === null));
    assert.equal(viewerWorkouts.find(workout => workout.title === 'Easy run')?.blocks[0].targetReference, 'profile-pace-zone-2');
    const routine = JSON.parse(copied.routineJson);
    assert.deepEqual(new Set(routine.entries.map((entry: { workoutId: number }) => entry.workoutId)), new Set(viewerWorkouts.map(workout => workout.id)));
    // The copy can be edited and saved by its new owner, and placed on their Calendar.
    assert.deepEqual(await templates.saveForOwner(viewer.id, { name: 'My base', entries: routine.entries.map(({ weekday, workoutId }: { weekday: number; workoutId: number }) => ({ weekday, workoutId })) }, copied.id), { error: null });
    const placed = await planner.assignSource(viewer.id, { sourceKind: 'template', sourceId: copied.id, requestKey: crypto.randomUUID(), dates: templateDatesForSelection('week', '2026-12-07') });
    assert.equal(placed.ok, true);
    // The viewer can't place or edit the author's plan directly.
    assert.equal((await planner.assignSource(viewer.id, { sourceKind: 'template', sourceId: plan.id, requestKey: crypto.randomUUID(), dates: templateDatesForSelection('week', '2026-12-07') })).ok, false);
    assert.ok((await templates.saveForOwner(viewer.id, { name: 'Stolen', entries: [{ weekday: 0, workoutId: easy.id }] }, plan.id)).error);

    // Copying one workout; later edits to a shared workout are live, while copies keep the original.
    const single = await community.copyWorkout(viewer.id, hills.id);
    assert.equal(single.ok, true);
    const original = await library.getForOwner(author.id, hills.id);
    assert.ok(original?.publishedAt);
    const saved = await library.saveForOwner(author.id, { mode: 'create', sport: 'RUNNING', title: 'Hill repeats', summary: 'Updated', blocks: [{ kind: 'work', zone: 4, durationSec: 90, reps: 8 }] }, hills.id);
    assert.equal(saved.ok, true, JSON.stringify(saved));
    assert.equal((await community.getWorkout(viewer.id, hills.id))?.title, 'Hill repeats');
    assert.ok((await db.session.findUniqueOrThrow({ where: { id: hills.id } })).publishedAt, 'editing keeps a workout public');
    if (single.ok) assert.equal((await library.getForOwner(viewer.id, single.workoutId))?.title, 'Hills');

    // Making the plan private keeps its workouts shared until each is made private.
    assert.deepEqual(await community.setPlanPublic(author.id, plan.id, false), { ok: true, sharedWorkouts: 0 });
    assert.deepEqual(await community.listPlans(viewer.id), []);
    assert.equal((await community.copyPlan(viewer.id, plan.id)).ok, false);
    assert.equal((await community.listWorkouts(viewer.id)).length, 2);
    assert.deepEqual(await community.setWorkoutPublic(author.id, easy.id, false), { ok: true });
    assert.deepEqual((await community.listWorkouts(viewer.id)).map(workout => workout.title), ['Hill repeats']);
    assert.equal(await community.getWorkout(viewer.id, easy.id), null);
    assert.equal((await community.getWorkout(author.id, hills.id))?.mine, true);

    // Duplicating a shared plan makes a private copy; copies others saved survive deletion.
    assert.deepEqual(await community.setPlanPublic(author.id, plan.id, true, [easy.id]), { ok: true, sharedWorkouts: 1 });
    assert.deepEqual(await templates.duplicateForOwner(author.id, plan.id), { error: null });
    assert.equal((await db.template.findFirstOrThrow({ where: { ownerId: author.id, name: 'Base week (Copy)' } })).publishedAt, null);
    assert.deepEqual(await library.deleteForOwner(author.id, hills.id), { ok: true, sessionId: hills.id });
    assert.equal(await db.template.count({ where: { id: copy.templateId } }), 1);
    assert.equal((await library.listForOwner(viewer.id)).length, 3);

    // Calendar copies of a shared workout are private.
    const scheduled = await planner.assignSource(author.id, { sourceKind: 'workout', sourceId: easy.id, requestKey: crypto.randomUUID(), dates: ['2026-12-08'] });
    assert.equal(scheduled.ok, true);
    if (scheduled.ok) assert.equal((await db.session.findUniqueOrThrow({ where: { id: scheduled.sessionIds[0] } })).publishedAt, null);
  });
});

test('PostgreSQL concurrent plan sharing and workout unsharing never leave a shared plan on a private workout', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const community = createCommunityService({ db });
    const templates = createTemplateService({ db });
    const owner = await db.user.create({ data: { email: 'race@example.test', name: 'Race Owner', role: 'ATHLETE' } });
    const workout = await db.session.create({ data: { source: 'athlete-library', athleteId: owner.id, title: 'Tempo', sport: 'RUNNING', blocks: { create: [{ kind: 'work', zone: 3, durationSec: 1200, sortOrder: 0 }] } } });
    assert.deepEqual(await templates.saveForOwner(owner.id, { name: 'Week', entries: [{ weekday: 1, workoutId: workout.id }] }), { error: null });
    const plan = await db.template.findFirstOrThrow({ where: { ownerId: owner.id } });
    for (let round = 0; round < 8; round++) {
      await db.template.update({ where: { id: plan.id }, data: { publishedAt: null } });
      await db.session.update({ where: { id: workout.id }, data: { publishedAt: new Date() } });
      await Promise.all([
        community.setPlanPublic(owner.id, plan.id, true, [workout.id]),
        community.setWorkoutPublic(owner.id, workout.id, false),
      ]);
      const [planRow, workoutRow] = await Promise.all([
        db.template.findUniqueOrThrow({ where: { id: plan.id } }),
        db.session.findUniqueOrThrow({ where: { id: workout.id } }),
      ]);
      assert.ok(!planRow.publishedAt || workoutRow.publishedAt, `round ${round}: shared plan uses a private workout`);
    }
  });
});
