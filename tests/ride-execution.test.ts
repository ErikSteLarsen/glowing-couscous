// Must stay the first import: it sets DATABASE_URL before the shared client is built.
import { sharedClientSchema } from './shared-client-schema.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { activityImportService, validateActivityImport } from '../lib/activity-import-service.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { rideTimelineBuckets, rideTimelinePlan } from '../lib/ride/ride-chart.ts';
import { completedWorkoutCompliance, describeRideWork, readRideExecution, summarizeRideStructure } from '../lib/ride/ride-execution.ts';
import { createRidePlan } from '../lib/ride/ride-plan.ts';
import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import { advanceStep, createFreeRideRecording, createRecording, finishRecording, freeRidePlan, previousStep, restoreRecording, resumeRecording, startRecording, startWorkoutSegment, summarizeRecording, tick, toImportPayload } from '../lib/ride/recorder.ts';
import { sessionComparisonService } from '../lib/session-comparison-service.ts';
import { createSessionEditorDraftFromPersisted } from '../lib/session-editor.ts';
import { buildStravaPostDraft, statsFromPoints } from '../lib/strava-post.ts';
import { stravaPostService } from '../lib/strava-post-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const date = new Date('2026-12-06T12:00:00Z');
const start = date.getTime();
const profile = createEmptyPerformanceProfile();
profile.cycling.ftpWatts = 250;
profile.heartRateMaxBpm = 190;
const reading = { powerWatts: 200, heartRateBpm: 140, cadenceRpm: 90, speedMetersPerSecond: null };

const plannedBlocks = [
  { kind: 'work', zone: 4, durationSec: 900 },
  { kind: 'recovery', zone: 1, durationSec: 120 },
  { kind: 'work', zone: 4, durationSec: 900 },
  { kind: 'recovery', zone: 1, durationSec: 120 },
  { kind: 'work', zone: 4, durationSec: 900 },
  { kind: 'cooldown', zone: 1, durationSec: 300 },
].map((block, sortOrder) => ({ ...block, sortOrder }));

function rideExtraInterval(id: number, blocks = plannedBlocks.map((block, index) => ({ ...block, id: index + 1 }))) {
  const plan = createRidePlan(createSessionEditorDraftFromPersisted('planned', { id, sport: 'BIKING', blocks }).blocks, profile);
  let recording = startRecording(createRecording(id, 'Threshold ride', plan), plan, start);
  let now = start;
  function rideSeconds(seconds: number) {
    for (let index = 0; index < seconds; index += 1) {
      now += 1000;
      recording = tick(recording, plan, now, reading);
    }
  }
  rideSeconds(2940 + 10); // Three efforts, two recoveries and the start of the cool-down.
  const originalTss = summarizeRecording(recording, profile.cycling.ftpWatts).tss;
  recording = previousStep(recording, plan, now);
  rideSeconds(450);
  const checkpoint = parseCheckpoint(serializeCheckpoint(recording, now));
  assert.ok(checkpoint);
  recording = resumeRecording(restoreRecording(checkpoint.recording), plan, now);
  rideSeconds(450);
  rideSeconds(30);
  recording = finishRecording(recording, plan, now);
  const payload = toImportPayload(recording);
  assert.ok(payload.rideExecution);
  return { plan, recording, originalTss, payload, execution: payload.rideExecution };
}

test('a repeated 15-minute interval stays in the ride after restoring a checkpoint', () => {
  const { plan, recording, originalTss, payload, execution } = rideExtraInterval(7);
  const { blocks } = execution.segments[0];
  const work = blocks.filter(({ step }) => step?.kind === 'work');
  assert.deepEqual(work.map(({ step }) => step?.id), [0, 2, 4, 4].map((index) => plan.steps[index].id));
  assert.deepEqual(work.map(({ startSec, endSec }) => [startSec, endSec]), [[0, 900], [1020, 1920], [2040, 2940], [2950, 3850]]);
  assert.equal(describeRideWork(blocks), '4 × 15m');
  assert.equal(completedWorkoutCompliance(execution, 7, plan), 75);
  assert.deepEqual(validateActivityImport(payload).ok, true);
  assert.equal(validateActivityImport({ ...payload, recorder: undefined }).ok, false);
  const brokenSegment = { ...execution.segments[0], blocks: blocks.slice(1) };
  assert.equal(validateActivityImport({ ...payload, rideExecution: { segments: [brokenSegment] } }).ok, false);

  const summary = summarizeRecording(recording, profile.cycling.ftpWatts);
  assert.equal(summary.normalizedPowerWatts, 200);
  assert.equal(summary.timerSec, 3880);
  assert.equal(summary.tss, 69);
  assert.equal(originalTss, 52);
  const chart = rideTimelinePlan(recording, profile.cycling.ftpWatts);
  assert.equal(chart.steps.filter(({ kind }) => kind === 'work').length, 4);
  assert.equal(rideTimelineBuckets(recording, summary.timerSec, summary.timerSec).length, summary.timerSec);

  // Checkpoints written before the step snapshot remain recoverable.
  const legacy = { ...recording, laps: recording.laps.map(({ startSec, endSec, stepIndex }) => ({ startSec, endSec, stepIndex })) };
  const recovered = parseCheckpoint(serializeCheckpoint(legacy, start));
  assert.ok(recovered);
  assert.equal(toImportPayload(recovered.recording).rideExecution, undefined);
  const { description } = buildStravaPostDraft({
    title: payload.title,
    blocks: plannedBlocks.map((block) => ({ ...block, reps: null })),
    stats: statsFromPoints(payload.points, payload.durationSec, summary.tss),
    recordedRide: { execution: null, points: payload.points },
  });
  assert.doesNotMatch(description, /3 × 15/);
});

test('jumping over one effort and repeating another cannot replace it in compliance', () => {
  const blocks = [0, 1].map((id) => ({ id: id + 1, kind: 'work', zone: 4, durationSec: 60 }));
  const plan = createRidePlan(createSessionEditorDraftFromPersisted('planned', { id: 7, sport: 'BIKING', blocks }).blocks, profile);
  let recording = startRecording(createRecording(7, 'Two efforts', plan), plan, start);
  recording = tick(recording, plan, start + 60_000);
  recording = advanceStep(recording, plan); // zero seconds in the second effort
  recording = previousStep(previousStep(recording, plan), plan);
  recording = finishRecording(recording, plan, start + 120_000);
  const execution = toImportPayload(recording).rideExecution;
  assert.ok(execution);
  assert.equal(execution.segments[0].blocks.length, 2);
  assert.ok(execution.segments[0].blocks.every(({ step }) => step?.id === plan.steps[0].id));
  assert.equal(completedWorkoutCompliance(execution, 7, plan), 33);
  assert.equal(summarizeRecording(recording, profile.cycling.ftpWatts).tss, null);
});

test('labels repeated sets by their ridden efforts and keeps the longer recoveries between sets', () => {
  const interval = { kind: 'work', zone: 5, durationSec: 60 };
  const short = { kind: 'recovery', zone: 1, durationSec: 15 };
  const long = { kind: 'recovery', zone: 1, durationSec: 180 };
  const set = Array.from({ length: 10 }, () => [interval, short]).flat();
  const blocks = [...set, long, ...set, long, ...set.slice(0, -1)];
  const plan = createRidePlan(createSessionEditorDraftFromPersisted('planned', { id: 7, sport: 'BIKING', blocks }).blocks);
  const started = startRecording(createRecording(7, 'Sets', plan), plan, start);
  const execution = toImportPayload(finishRecording(started, plan, start + plan.totalSec * 1000)).rideExecution;
  assert.ok(execution);
  assert.equal(describeRideWork(execution.segments[0].blocks), '3 × 10 × 1m');
});

test('workout segments keep their own steps and compliance inside one power recording', () => {
  const workout = (sessionId: number, title: string, durationSec: number) => ({
    sessionId, title,
    plan: createRidePlan(createSessionEditorDraftFromPersisted('planned', {
      id: sessionId, blocks: [{ id: sessionId, kind: 'work', zone: 4, durationSec }],
    }).blocks, profile),
  });
  const free = freeRidePlan(profile.cycling.ftpWatts);
  const first = workout(7, 'Threshold', 60);
  const second = workout(8, 'Tempo', 40);
  let recording = startRecording(createFreeRideRecording(profile.cycling.ftpWatts), free, start);
  const rideTo = (second: number, plan = free) => {
    for (let index = recording.timerSec + 1; index <= second; index += 1) {
      recording = tick(recording, plan, start + index * 1000, reading);
    }
  };
  rideTo(10);
  recording = startWorkoutSegment(recording, free, first, start + 10_000);
  rideTo(70, first.plan);
  rideTo(80);
  recording = startWorkoutSegment(recording, free, second, start + 80_000);
  rideTo(100, second.plan);
  recording = finishRecording(recording, second.plan, start + 100_000);
  const payload = toImportPayload(recording);
  const execution = payload.rideExecution;
  assert.ok(execution);
  assert.equal(payload.plannedSessionId, 7);
  assert.equal(payload.points.length, 100);
  assert.equal(validateActivityImport(payload).ok, true);
  assert.deepEqual(execution.segments.map((segment) => [segment.kind, segment.startSec, segment.endSec, segment.blocks[0].step?.id]), [
    ['free', 0, 10, undefined], ['workout', 10, 70, first.plan.steps[0].id],
    ['free', 70, 80, undefined], ['workout', 80, 100, second.plan.steps[0].id],
  ]);
  assert.deepEqual(summarizeRideStructure(execution, 7)?.workouts.map(({ work, compliancePct }) => [work, compliancePct]), [['1m', 100], ['20s', 50]]);
  assert.equal(completedWorkoutCompliance(execution, 7, first.plan), 100);
  const summary = summarizeRecording(recording, profile.cycling.ftpWatts);
  assert.equal(summary.tss, 2);
  const draft = buildStravaPostDraft({ title: payload.title, blocks: [], stats: statsFromPoints(payload.points, payload.durationSec, summary.tss), recordedRide: { execution, points: payload.points } });
  assert.match(draft.description, /^Threshold · 1m\nTempo · 20s\nFree ride · 20s\n/);
});

test('the saved extra interval reaches Calendar, My activities, Compare and Strava with measured TSS', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const owner = await db.user.create({ data: { email: 'ride-execution@example.test', performanceProfileJson: JSON.stringify(profile) } });
    const workout = await db.session.create({
      data: { athleteId: owner.id, title: 'Threshold ride', sport: 'BIKING', source: 'athlete', date, blocks: { create: plannedBlocks } },
      include: { blocks: { orderBy: { sortOrder: 'asc' } } },
    });
    const { payload, execution } = rideExtraInterval(workout.id, workout.blocks);
    const saved = await activityImportService.importForUser(owner.id, payload);
    assert.ok(saved.ok);
    assert.deepEqual(await activityImportService.importForUser(owner.id, payload), { ...saved, duplicate: true });
    const row = await db.activity.findUniqueOrThrow({ where: { id: saved.activityId } });
    assert.deepEqual(readRideExecution(row.rideExecutionJson, row.durationSec), execution);
    assert.equal(row.tss, 69);
    assert.equal(row.compliancePct, 75);

    const athletes = createAthleteService({ db, now: () => date });
    const week = await athletes.loadCalendarView(owner.id, date);
    const entry = week?.days.flatMap((day) => day.sessions).find((session) => session.id === workout.id);
    assert.equal(entry?.rideStructure?.work, '4 × 15m');
    assert.equal(entry?.compliance, 'partial');
    const preview = await athletes.loadCalendarWorkoutPreview(owner.id, workout.id);
    assert.equal(preview?.structure.steps.filter(({ kind }) => kind === 'work').length, 3);
    assert.equal(preview?.result?.rideStructure?.segments.filter(({ kind }) => kind === 'work').length, 4);
    const history = await athletes.loadActivityFeed(owner.id);
    assert.equal(history?.activities[0].rideWork, '4 × 15m');
    assert.equal(history?.activities[0].compliancePct, 75);
    const comparison = await sessionComparisonService.loadComparison(owner.id, workout.id);
    assert.ok(comparison.ok);
    assert.equal(comparison.totals.recorded?.rideStructure?.work, '4 × 15m');
    assert.equal(comparison.totals.recorded?.tss, 69);
    const post = await stravaPostService.loadForUser(owner.id, saved.activityId);
    assert.match(post?.draft.description ?? '', /^4 × 15m\nEffort power 200, 200, 200, 200 W\nAvg 200 W, NP 200 W, TSS 69/m);

    const hrOnly = await activityImportService.importForUser(owner.id, { ...payload, plannedSessionId: null, startedAt: new Date(Date.parse(payload.startedAt) - 86_400_000).toISOString(), points: payload.points.map(({ elapsedSec, heartRateBpm }) => ({ elapsedSec, heartRateBpm })), distanceModel: undefined });
    assert.ok(hrOnly.ok);
    assert.equal((await db.activity.findUniqueOrThrow({ where: { id: hrOnly.activityId } })).tss, null);
  }, sharedClientSchema);
});

test('going back into a finished workout after free riding scores the workout once', () => {
  const step = (id: string, kind: 'work' | 'recovery', durationSec: number) => ({ id, kind, zone: kind === 'work' ? 4 : 1, plannedDurationSec: durationSec, startWatts: null, endWatts: null });
  const work = (index: number) => step(`effort-${index}`, 'work', 900);
  const workout = { kind: 'workout' as const, sessionId: 7, title: 'Threshold ride', planSignature: 'plan-a', prescribed: [1, 2, 3].map((index) => ({ id: `effort-${index}`, durationSec: 900 })) };
  const execution = readRideExecution(JSON.stringify({ segments: [
    { ...workout, startSec: 0, endSec: 2940, blocks: [
      { startSec: 0, endSec: 900, step: work(1) }, { startSec: 900, endSec: 1020, step: step('rec-1', 'recovery', 120) },
      { startSec: 1020, endSec: 1920, step: work(2) }, { startSec: 1920, endSec: 2040, step: step('rec-2', 'recovery', 120) },
      { startSec: 2040, endSec: 2940, step: work(3) },
    ] },
    { kind: 'free', startSec: 2940, endSec: 3000, blocks: [{ startSec: 2940, endSec: 3000, step: null }] },
    { ...workout, startSec: 3000, endSec: 3900, blocks: [{ startSec: 3000, endSec: 3900, step: work(3) }] },
  ] }), 3900);
  assert.ok(execution);
  const structure = summarizeRideStructure(execution, 7);
  assert.equal(structure?.work, '4 × 15m');
  assert.deepEqual(structure?.workouts.map(({ work: label, compliancePct }) => [label, compliancePct]), [['4 × 15m', completedWorkoutCompliance(execution, 7)]]);
  assert.equal(completedWorkoutCompliance(execution, 7), 75);
  const draft = buildStravaPostDraft({ title: 'Threshold ride', blocks: [], stats: statsFromPoints([{ elapsedSec: 0 }], 3900, null), recordedRide: { execution, points: [{ elapsedSec: 0 }] } });
  assert.match(draft.description, /^Threshold ride · 4 × 15m\nFree ride · 1m$/m);
});

test('a ride that was all free riding keeps its measured bar instead of a ridden structure', () => {
  const execution = readRideExecution(JSON.stringify({ segments: [{ kind: 'free', startSec: 0, endSec: 3600, blocks: [{ startSec: 0, endSec: 3600, step: null }] }] }), 3600);
  assert.ok(execution);
  assert.equal(summarizeRideStructure(execution), null);
});

test('stored executions reject oversized text', () => {
  const segment = { kind: 'workout', sessionId: 7, title: 'x'.repeat(201), planSignature: '', startSec: 0, endSec: 60, blocks: [{ startSec: 0, endSec: 60 }] };
  assert.equal(readRideExecution(JSON.stringify({ segments: [segment] }), 60), null);
  assert.ok(readRideExecution(JSON.stringify({ segments: [{ ...segment, title: 'Ride' }] }), 60));
});
