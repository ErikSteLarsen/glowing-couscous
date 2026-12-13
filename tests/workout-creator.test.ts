import assert from 'node:assert/strict';
import test from 'node:test';
import { createExecutionSteps } from '../lib/athlete-execution.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { createRidePlan, targetWattsAt } from '../lib/ride/ride-plan.ts';
import { decideTrainerCommand } from '../lib/ride/trainer-command.ts';
import { resistanceTarget } from '../lib/ride/ftms-control.ts';
import { createSessionEditorDraftFromPersisted } from '../lib/session-editor.ts';
import { buildIntervalSet, checkField, defaultSet, validateIntervalSet } from '../lib/workout-creator/fields.ts';
import { intervalPresets, pieces } from '../lib/workout-creator/presets.ts';
import {
  createStep, creatorBlocksMatch, creatorMetrics, creatorName, creatorProfile, creatorSessionDraft,
  flattenCreatorTree, openCreatorDraft, parseCreatorTree, repeat, serializeCreatorTree,
  type CreatorDraft,
} from '../lib/workout-creator/tree.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const short = buildIntervalSet({
  ...defaultSet, ...intervalPresets[0].values, workLength: 45, nested: true,
});
const threshold = buildIntervalSet({
  ...defaultSet, ...intervalPresets[2].values, reps: 2, workLength: 480, restLength: 240,
});
const benchmark: CreatorDraft = {
  title: '', summary: '', auto: true,
  items: [pieces.warmup.make(), short, pieces.rest.make(), threshold, pieces.cooldown.make()],
};

test('the benchmark expands to the approved execution order and reopens as the original tree', () => {
  const flat = flattenCreatorTree(benchmark.items);
  assert.equal(flat.length, 45);
  assert.deepEqual(flat.slice(0, 4).map((block) => block.durationSec), [600, 45, 15, 45]);
  assert.deepEqual(flat.slice(-5).map((block) => block.durationSec), [300, 480, 240, 480, 600]);
  assert.equal(flat[20].durationSec, 300);
  assert.deepEqual(flat[1].target, { metric: 'power', mode: 'relative', reference: 'ftp', low: 120, high: 120 });
  const profile = creatorProfile(benchmark.items);
  assert.equal(profile.duration, 4170);
  assert.equal(profile.brackets.length, 4);
  assert.equal(creatorMetrics(profile).tss, 96);
  assert.equal(creatorMetrics(profile).intensity.toFixed(2), '0.91');
  assert.equal(creatorName(benchmark), 'VO2 2×10×45 s + 2×8 min');
  assert.deepEqual(openCreatorDraft(creatorSessionDraft(benchmark), serializeCreatorTree(benchmark)).items, benchmark.items);
  const withLast = buildIntervalSet({ ...defaultSet, ...intervalPresets[0].values, workLength: 45, last: true, nested: true });
  assert.equal(creatorProfile([withLast]).duration, creatorProfile([short]).duration + 30);
});

test('legacy one-level grouping and stale-tree fallback preserve the executable rows', () => {
  const work = { kind: 'work', durationSec: 480, zone: 4, targetType: 'power', targetMode: 'absolute', targetLow: 200, targetHigh: 230, note: 'Hold smooth' };
  const recovery = { kind: 'recovery', durationSec: 240, zone: 1, targetType: 'hr', targetLow: 100, targetHigh: 124 };
  const legacy = createSessionEditorDraftFromPersisted('create', {
    title: 'Rider’s original',
    blocks: [
      { kind: 'warmup', durationSec: 600, zone: 1, targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: 50, targetHigh: 75 },
      work, recovery, work, recovery,
      { ...work, reps: 3, skipped: true },
      { kind: 'pause', durationSec: 30, zone: 1 },
    ],
  });
  for (const source of [null, 'broken storage', serializeCreatorTree(benchmark)]) {
    const derived = openCreatorDraft(legacy, source);
    assert.equal(derived.title, legacy.title);
    assert.equal(derived.items[1].kind, 'repeat');
    assert.ok(creatorBlocksMatch(flattenCreatorTree(derived.items), legacy.blocks));
    assert.deepEqual(openCreatorDraft(legacy, serializeCreatorTree(derived)).items, derived.items);
  }
  const tooDeep = repeat(2, [repeat(2, [repeat(2, [repeat(2, [createStep('steady', 60, 90)])])])]);
  assert.equal(parseCreatorTree(serializeCreatorTree({ ...benchmark, items: [tooDeep] })), null);
});

test('numeric inputs parse units on commit and report clamps without accepting partial text', () => {
  assert.deepEqual(checkField('duration', '1:30', 250), { value: 90 });
  assert.deepEqual(checkField('duration', '45 sec', 250), { value: 45 });
  assert.deepEqual(checkField('duration', '8', 250), { value: 480 });
  assert.deepEqual(checkField('optionalDuration', 'None', 250), { value: 0 });
  assert.deepEqual(checkField('power', '288 W', 240), { value: 120 });
  assert.deepEqual(checkField('power', '120%', 250), { value: 120 });
  assert.deepEqual(checkField('reps', '2×', 250), { value: 2 });
  assert.deepEqual(checkField('cadence', '95 rpm', 250), { value: 95 });
  assert.deepEqual(checkField('cadence', '', 250), { value: 0 });
  assert.match((checkField('power', '250%', 250) as { note: string }).note, /Highest is 200%/);
  assert.match((checkField('power', '300 bananas', 250) as { error: string }).error, /watts/);
});

test('repeated Add presses keep a rejected interval field blocked until it is corrected', () => {
  const values = { ...defaultSet, ...intervalPresets[0].values };
  const first = validateIntervalSet(values, { workPower: '300 bananas', restLength: 'incorrect' }, {}, 250);
  assert.equal(first.first, 'workPower');
  assert.equal(first.values.workPower, 120);
  const second = validateIntervalSet(first.values, {}, first.issues, 250);
  assert.equal(second.first, 'workPower');
  const third = validateIntervalSet(second.values, { workPower: '300 W' }, second.issues, 250);
  assert.equal(third.first, 'restLength');
  const fourth = validateIntervalSet(third.values, { restLength: '15s' }, third.issues, 250);
  assert.equal(fourth.first, undefined);
  assert.deepEqual(fourth.values, values);
});

test('explicit ramps, free ride and fixed resistance produce the right per-step trainer commands', () => {
  const draft = creatorSessionDraft({ title: 'Ramp test', summary: '', items: [
    createStep('steady', 60, 50),
    { ...createStep('ramp', 60, 30, 70), cue: 'Pedal smoothly', cadence: 95 },
    createStep('ramp', 60, 70, 30),
    createStep('free', 60, 60),
    { ...createStep('steady', 60, 80), mode: 'resistance' },
  ] });
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 250;
  const { steps } = createRidePlan(draft.blocks, profile);
  assert.equal(steps[1].kind, 'work');
  assert.deepEqual([0, 30, 60].map((offset) => targetWattsAt(steps[1], offset)), [75, 125, 175]);
  assert.deepEqual([0, 30, 60].map((offset) => targetWattsAt(steps[2], offset)), [175, 125, 75]);
  assert.equal(steps[1].cadenceRpm, 95);
  assert.equal(steps[1].cue, 'Pedal smoothly');
  assert.equal(createExecutionSteps(draft.blocks, 'BIKING', profile)[1].cadenceRpm, 95);
  assert.equal(targetWattsAt(steps[3], 0), null);
  const decide = (index: number) => decideTrainerCommand({
    status: 'running', biasPct: 0, ergEnabled: true, freeTrainerMode: 'incline', freeGradePct: 4,
    commandStepIndex: index, targetWatts: targetWattsAt(steps[index], 30), controlMode: steps[index].controlMode,
  }, null)?.command;
  assert.deepEqual(decide(1), { mode: 'erg', watts: 125 });
  assert.deepEqual(decide(3), { mode: 'free' });
  assert.deepEqual(decide(4), { mode: 'resistance' });
  const range = new DataView(new Uint8Array([0, 0, 100, 0, 5, 0]).buffer);
  assert.deepEqual([...resistanceTarget(range)!], [4, 25, 0]);
});

test('the saved tree and its flat rows stay together through publishing, copying, editing and start', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const { createWorkoutLibraryService } = await import('../lib/workout-library-service.ts');
    const { createCommunityService } = await import('../lib/community-service.ts');
    const { createStartedWorkoutService } = await import('../lib/started-workout-service.ts');
    const owner = await db.user.create({ data: { email: 'creator-owner@example.test' } });
    const viewer = await db.user.create({ data: { email: 'creator-viewer@example.test' } });
    const library = createWorkoutLibraryService({ db });
    const community = createCommunityService({ db });
    const started = createStartedWorkoutService({ db });
    const structureJson = serializeCreatorTree(benchmark);
    const data = { title: 'Benchmark', summary: 'Keep pressure even.', structureJson, requestKey: 'creator-benchmark-1' };
    const saved = await library.saveForOwner(owner.id, data);
    assert.ok(saved.ok);
    assert.deepEqual(await library.saveForOwner(owner.id, data), saved);
    const own = await library.getForOwner(owner.id, saved.sessionId);
    assert.ok(own);
    assert.equal(own.structureJson, structureJson);
    assert.equal(own.blocks.length, 45);
    assert.ok((await community.setWorkoutPublic(owner.id, own.id, true)).ok);
    const publicCopy = await community.copyWorkout(viewer.id, own.id, 'creator-copy-request');
    assert.ok(publicCopy.ok);
    const copy = await library.getForOwner(viewer.id, publicCopy.workoutId);
    assert.ok(copy);
    assert.equal(copy.structureJson, structureJson);
    const ride = await started.start(viewer.id, { kind: 'workout', id: copy.id });
    assert.ok(ride.ok);
    const rideSession = await db.session.findUniqueOrThrow({ where: { id: ride.sessionId }, include: { blocks: { orderBy: { sortOrder: 'asc' } } } });
    assert.equal(rideSession.structureJson, structureJson);
    assert.equal(rideSession.blocks.length, 45);
    assert.equal(rideSession.blocks[0].rampDirection, 'up');
    const changed = { ...benchmark, items: [{ ...createStep('ramp', 60, 70, 30), cadence: 95, cue: 'Smooth circles' }] };
    assert.ok((await library.saveForOwner(viewer.id, {
      ...data, structureJson: serializeCreatorTree(changed), expectedUpdatedAt: copy.updatedAt.toISOString(),
    }, copy.id)).ok);
    const updated = await library.getForOwner(viewer.id, copy.id);
    assert.equal(updated?.blocks.length, 1);
    assert.equal(updated?.blocks[0].cadenceRpm, 95);
    assert.equal(updated?.blocks[0].note, 'Smooth circles');
    assert.equal(updated?.blocks[0].rampDirection, 'down');
    assert.equal((await library.getForOwner(owner.id, own.id))?.structureJson, structureJson);
  });
});
