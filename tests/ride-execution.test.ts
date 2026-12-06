import assert from 'node:assert/strict';
import test from 'node:test';
import { activityImportService, validateActivityImport } from '../lib/activity-import-service.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { powerBuckets, recordedRideProfile } from '../lib/ride/ride-chart.ts';
import { describeRideWork, readRideExecution, rideStructureCompliance } from '../lib/ride/ride-execution.ts';
import { createRidePlan } from '../lib/ride/ride-plan.ts';
import { advanceStep, createRecording, finishRecording, parseCheckpoint, previousStep, restoreRecording, resumeRecording, serializeCheckpoint, startRecording, summarizeRecording, tick, toImportPayload } from '../lib/ride/recorder.ts';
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
  const work = execution.blocks.filter(({ step }) => step?.kind === 'work');
  assert.deepEqual(work.map(({ step }) => step?.id), [0, 2, 4, 4].map((index) => plan.steps[index].id));
  assert.deepEqual(work.map(({ startSec, endSec }) => [startSec, endSec]), [[0, 900], [1020, 1920], [2040, 2940], [2950, 3850]]);
  assert.equal(describeRideWork(execution.blocks), '4 × 15m');
  assert.equal(rideStructureCompliance(execution.blocks, plan), 75);
  assert.deepEqual(validateActivityImport(payload).ok, true);
  assert.equal(validateActivityImport({ ...payload, recorder: undefined }).ok, false);
  assert.equal(validateActivityImport({ ...payload, rideExecution: { ...execution, blocks: execution.blocks.slice(1) } }).ok, false);

  const summary = summarizeRecording(recording, profile.cycling.ftpWatts);
  assert.equal(summary.normalizedPowerWatts, 200);
  assert.equal(summary.timerSec, 3880);
  assert.equal(summary.tss, 69);
  assert.equal(originalTss, 52);
  const chart = recordedRideProfile(execution, summary.timerSec, profile.cycling.ftpWatts);
  assert.equal(chart.steps.filter(({ kind }) => kind === 'work').length, 4);
  assert.equal(powerBuckets(recording, plan, summary.timerSec, summary.timerSec, 'recorded').length, summary.timerSec);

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
  assert.equal(execution.blocks.length, 2);
  assert.ok(execution.blocks.every(({ step }) => step?.id === plan.steps[0].id));
  assert.equal(rideStructureCompliance(execution.blocks, plan), 33);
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
  assert.equal(describeRideWork(execution.blocks), '3 × 10 × 1m');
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

    const hrOnly = await activityImportService.importForUser(owner.id, { ...payload, plannedSessionId: null, points: payload.points.map(({ elapsedSec, heartRateBpm }) => ({ elapsedSec, heartRateBpm })), distanceModel: undefined });
    assert.ok(hrOnly.ok);
    assert.equal((await db.activity.findUniqueOrThrow({ where: { id: hrOnly.activityId } })).tss, null);
  });
});
