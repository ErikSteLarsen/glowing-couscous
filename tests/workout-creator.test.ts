import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { intensityFactorFromNpPct, normalizedPowerPct } from '../lib/planned-power-load.ts';
import { createExecutionSteps } from '../lib/athlete-execution.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { cadenceTargetChip, cadenceTargetHint, createRidePlan, stepWattsText, targetWattsAt } from '../lib/ride/ride-plan.ts';
import { decideTrainerCommand } from '../lib/ride/trainer-command.ts';
import { resistanceTarget } from '../lib/ride/ftms-control.ts';
import { createSessionEditorDraftFromPersisted, deriveSessionEditorMetrics, validateSessionEditorDraft } from '../lib/session-editor.ts';
import { summarizeOwnedWorkout } from '../lib/owned-workout-summary.ts';
import { derivePersistedWorkoutMetrics } from '../lib/workout-block-metrics.ts';
import { buildWorkoutProfile, stepTitle } from '../lib/workout-profile.ts';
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

test('creator saved steps and time in zone share power boundaries', () => {
  const steady = [64.9, 65, 74.9, 75, 89.9, 90, 104.9, 105].map(pct => createStep('steady', 60, pct));
  assert.deepEqual(flattenCreatorTree(steady).map(block => block.zone), [1, 2, 2, 3, 3, 4, 4, 5]);
  assert.deepEqual(creatorMetrics(creatorProfile(steady)).zones, [60, 120, 120, 120, 60]);
  for (const [start, end] of [[50, 110], [110, 50]]) {
    const ramp = creatorProfile([createStep('ramp', 600, start, end)]);
    assert.deepEqual(creatorMetrics(ramp).zones, [150, 100, 150, 150, 50]);
  }
});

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
  assert.equal(creatorMetrics(profile).tss, 80);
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
  assert.deepEqual([...resistanceTarget(range)!], [4, 25]);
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

const mixed = creatorSessionDraft({ title: 'Mixed', summary: '', items: [
  pieces.warmup.make(),
  createStep('ramp', 300, 90, 60),
  { ...createStep('free', 300, 60), mode: 'free' },
  createStep('ramp', 300, 60, 90),
  createStep('steady', 480, 95),
  pieces.cooldown.make(),
] });

test('saved-workout views draw free ride apart and leave it out of load figures', () => {
  const owned = summarizeOwnedWorkout({ id: 1, sport: 'BIKING', title: 'Mixed', summary: null, blocks: mixed.blocks });
  const free = owned.profile.steps.filter((step) => step.free);
  assert.equal(free.length, 1);
  assert.equal(stepTitle(free[0]), 'Free ride');
  assert.equal(free[0].label, '5m free ride');
  assert.equal(owned.profile.phases.some((phase) => phase.title === 'Free ride'), true);
  const withoutFree = summarizeOwnedWorkout({ id: 1, sport: 'BIKING', title: 'Mixed', summary: null, blocks: mixed.blocks.filter((block) => block.controlMode !== 'free') });
  assert.equal(owned.npPct, withoutFree.npPct);
  assert.equal(owned.tss, withoutFree.tss);
  assert.equal(owned.workSec, withoutFree.workSec);
  assert.equal(owned.effortCount, withoutFree.effortCount);
  assert.deepEqual(owned.zoneSec, withoutFree.zoneSec);
});

test('opposite ramps do not fold into a repeat in the profile', () => {
  const ramps = createSessionEditorDraftFromPersisted('create', { title: 'Ramps', blocks: [
    { kind: 'work', durationSec: 300, zone: 3, targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: 60, targetHigh: 90, rampDirection: 'up' },
    { kind: 'work', durationSec: 300, zone: 3, targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: 60, targetHigh: 90, rampDirection: 'down' },
  ] });
  const model = buildWorkoutProfile(ramps.blocks.map((block) => ({ ...block, id: block.clientId })));
  assert.equal(model.sets.length, 0);
  assert.deepEqual(model.steps.map((step) => [step.startPct, step.endPct]), [[60, 90], [90, 60]]);
});

test('persisted metrics, editor metrics, the creator and the saved card agree on TSS', () => {
  const persisted = mixed.blocks.map((block) => ({
    kind: block.kind, zone: block.zone, durationSec: block.durationSec, reps: block.reps, skipped: block.skipped,
    targetType: block.target?.metric ?? null, targetMode: block.target?.mode ?? null, targetReference: block.target?.reference ?? null,
    targetLow: block.target?.low ?? null, targetHigh: block.target?.high ?? null,
    controlMode: block.controlMode ?? null, rampDirection: block.rampDirection ?? null,
  }));
  const fromPersisted = derivePersistedWorkoutMetrics(persisted, 'BIKING', { ftpWatts: 250 });
  assert.equal(fromPersisted.tss, deriveSessionEditorMetrics(mixed, 250).tss);
  const reverse = derivePersistedWorkoutMetrics(persisted.filter((block) => block.kind === 'work' && block.rampDirection === 'down'), 'BIKING', { ftpWatts: 250 });
  assert.equal(reverse.tss, Math.round(300 / 3600 * ((90 ** 2 + 90 * 60 + 60 ** 2) / 3) / 100));
  const items = [pieces.warmup.make(), short, pieces.rest.make(), threshold, pieces.cooldown.make(), createStep('ramp', 300, 90, 60), { ...createStep('free', 300, 60), mode: 'free' as const }];
  for (const set of [benchmark.items, items]) {
    const saved = creatorSessionDraft({ title: 'x', summary: '', items: set });
    const card = summarizeOwnedWorkout({ id: 1, sport: 'BIKING', title: 'x', summary: null, blocks: saved.blocks });
    const creator = creatorMetrics(creatorProfile(set));
    assert.equal(creator.tss, card.tss);
    assert.equal(creator.intensity, card.intensityFactor);
  }
});

test('step repeats and field bounds are capped', () => {
  const block = { ...mixed.blocks[1], reps: 51 };
  assert.match(validateSessionEditorDraft({ ...mixed, blocks: [block] }) ?? '', /1 to 50/);
  assert.equal(validateSessionEditorDraft({ ...mixed, blocks: [{ ...block, reps: 50 }] }), null);
  const legacy = { ...createStep('steady', 60, 90), legacy: { kind: 'work' as const, zone: 4 as const, reps: 51, target: null, skipped: false } };
  assert.equal(parseCreatorTree(serializeCreatorTree({ title: '', summary: '', items: [legacy] })), null);
});

test('the checks reject nonsense and clamp with a visible note', () => {
  for (const [kind, raw] of [['duration', '1:99'], ['duration', '-5'], ['duration', 'abc'], ['power', 'abc'], ['reps', '0.5'], ['reps', 'abc'], ['cadence', 'fast']] as const) {
    assert.ok('error' in checkField(kind, raw, 250), `${kind} ${raw}`);
  }
  assert.deepEqual(checkField('reps', '0', 250), { value: 1, note: 'Lowest is 1×, so it is set to 1×.' });
  assert.match((checkField('reps', '99', 250) as { note: string }).note, /Highest is 30×/);
  assert.match((checkField('cadence', '20', 250) as { note: string }).note, /Lowest is 40 rpm/);
  assert.match((checkField('cadence', '200', 250) as { note: string }).note, /Highest is 140 rpm/);
  assert.match((checkField('duration', '2s', 250) as { note: string }).note, /Lowest is 5 s/);
  assert.match((checkField('duration', '9h', 250) as { note: string }).note, /Highest is 6h|Highest is 360 min/);
});

test('FTMS resistance is one unsigned byte in 0.1 units, inside the supported range', () => {
  const bytes = (...values: number[]) => new DataView(Uint8Array.from(values).buffer);
  // Spec layout: SINT8 min, SINT8 max, UINT8 increment (all 0.1 units).
  assert.deepEqual([...resistanceTarget(bytes(0, 100, 5))!], [4, 25]);
  assert.deepEqual([...resistanceTarget(bytes(10, 100, 10))!], [4, 30]);
  assert.deepEqual([...resistanceTarget(bytes(0xf6, 0x7f, 1))!], [4, 31], 'negative minimum clamps to zero');
  assert.deepEqual([...resistanceTarget(bytes(0, 0, 1))!], [4, 0]);
  // Wider SINT16 layout some trainers report.
  assert.deepEqual([...resistanceTarget(bytes(0, 0, 0xe8, 0x03, 10, 0))!], [4, 250]);
  assert.deepEqual([...resistanceTarget(bytes(0, 0, 0xff, 0x7f, 1, 0))!], [4, 255], 'one byte cannot carry more than 255');
  assert.equal(resistanceTarget(bytes(0, 100)), null);
  assert.equal(resistanceTarget(bytes(50, 10, 1)), null);
});

test('ride plans read a missing control mode as ERG and keep legacy warm-up and cool-down ramps', () => {
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 200;
  const target = (low: number, high: number) => ({ targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: low, targetHigh: high });
  const draft = createSessionEditorDraftFromPersisted('create', { title: 'Legacy', blocks: [
    { kind: 'warmup', durationSec: 600, zone: 1, ...target(50, 75), rampDirection: null, controlMode: null },
    { kind: 'work', durationSec: 300, zone: 4, ...target(95, 95), controlMode: null },
    { kind: 'cooldown', durationSec: 600, zone: 1, ...target(45, 65), rampDirection: null },
  ] });
  const { steps } = createRidePlan(draft.blocks, profile);
  assert.deepEqual([steps[0].startWatts, steps[0].endWatts], [100, 150], 'a legacy warm-up still ramps up');
  assert.deepEqual([steps[2].startWatts, steps[2].endWatts], [130, 90], 'a legacy cool-down still ramps down');
  assert.equal(steps[1].controlMode, undefined);
  assert.deepEqual(decideTrainerCommand({
    status: 'running', biasPct: 0, ergEnabled: true, freeTrainerMode: 'erg', freeGradePct: 0, commandStepIndex: 1,
    targetWatts: targetWattsAt(steps[1], 10), controlMode: steps[1].controlMode,
  }, null)?.command, { mode: 'erg', watts: 190 });
});

test('the ride screen names the next ramp as a range and shows the cue and cadence strings', () => {
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 250;
  const { steps } = createRidePlan(creatorSessionDraft({ title: 'Cues', summary: '', items: [
    { ...createStep('steady', 300, 55), cadence: 90, cue: 'Stay seated' },
    createStep('ramp', 60, 30, 70),
    createStep('steady', 60, 60),
  ] }).blocks, profile);
  assert.equal(stepWattsText(steps[1]), '75→175');
  assert.equal(stepWattsText(steps[1], 10), '83→193');
  assert.equal(stepWattsText(steps[0]), '138');
  assert.equal(stepWattsText(undefined), null);
  assert.equal(cadenceTargetChip(steps[0]), '90 rpm');
  assert.equal(cadenceTargetHint(steps[0]), 'target 90');
  assert.equal(cadenceTargetChip(steps[1]), null);
  const client = readFileSync(new URL('../app/(app)/athlete/ride/[sessionId]/RideClient.tsx', import.meta.url), 'utf8');
  for (const used of ['cadenceTargetChip(currentStep)', 'cadenceTargetHint(currentStep)', 'currentStep.cue', 'stepWattsText(nextStep']) {
    assert.ok(client.includes(used), `${used} is rendered on the ride screen`);
  }
});

test('the creator sheet reserves its status row and collapses it only for the keyboard', () => {
  const css = readFileSync(new URL('../components/workout-creator/creator.css', import.meta.url), 'utf8');
  assert.match(css, /\.creator-dialog \{[^}]*grid-template-rows: auto minmax\(0, 1fr\) auto auto;/, 'header, scroll, status row, footer');
  assert.match(css, /\.creator-dialog \.creator-status \{[^}]*min-height: 36px/);
  assert.match(css, /@media \(width < 768px\) \{[\s\S]*\.creator-dialog \.creator-status \{ min-height: 44px; \}/);
  assert.match(css, /\.creator-dialog\[data-keyboard\] \.creator-status \{ display: none; \}/);
  assert.doesNotMatch(css, /\.creator-dialog \.creator-status[^{]*\{[^}]*position: (sticky|absolute|fixed)/, 'the status row is in flow, never over the form');
  assert.doesNotMatch(css.replace(/url\("data:[^)]*\)/g, ''), /#[0-9a-fA-F]{3,8}\b|rgba?\(/, 'colours come from tokens');
});

test('creator IF rounds NP to 0.1% first, as the saved card does', () => {
  // NP 84.49% of FTP: a direct 2-decimal round shows 0.84, the card shows 0.85.
  const npPct = normalizedPowerPct(0.8449 ** 4);
  assert.equal(npPct, 84.5);
  assert.equal(intensityFactorFromNpPct(npPct), 0.85);
  assert.notEqual((0.8449).toFixed(2), '0.85');
  const steady = [createStep('steady', 600, 84.49)];
  assert.equal(creatorMetrics(creatorProfile(steady)).intensity, 0.85);
});
