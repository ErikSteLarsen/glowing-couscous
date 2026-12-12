import assert from 'node:assert/strict';
import test from 'node:test';
import { activityImportService, createActivityImportService, validateActivityImport } from '../lib/activity-import-service.ts';
import { createTrainingLoadService } from '../lib/training-load-service.ts';
import { parseActivityFilters } from '../lib/activity-navigation.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { rideTimelineBuckets, rideTimelinePlan } from '../lib/ride/ride-chart.ts';
import { describeRideWork, readRideExecution, recordedRideTitle, summarizeRideStructure, workoutCompletion } from '../lib/ride/ride-execution.ts';
import { buildRideReview, describeRidePlan } from '../lib/activity-review.ts';
import { createRidePlan, planSignature } from '../lib/ride/ride-plan.ts';
import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import { advanceStep, createFreeRideRecording, createRecording, finishRecording, freeRidePlan, previousStep, restoreRecording, resumeRecording, startRecording, startWorkoutSegment, summarizeRecording, tick, toImportPayload } from '../lib/ride/recorder.ts';
import { createSessionComparisonService, sessionComparisonService } from '../lib/session-comparison-service.ts';
import { createSessionEditorDraftFromPersisted } from '../lib/session-editor.ts';
import { buildStravaPostDraft, statsFromPoints } from '../lib/strava-post.ts';
import { createStravaPostService } from '../lib/strava-post-service.ts';
import { createStartedWorkoutService } from '../lib/started-workout-service.ts';
import { createRideWorkoutService } from '../lib/ride/ride-workout-service.ts';
import { createWorkoutLibraryService } from '../lib/workout-library-service.ts';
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
  // The finish summary shows what the saved review shows: time ridden, % done and the ≥50% credit, plus free riding.
  const structure = summarizeRideStructure(execution);
  assert.deepEqual(structure?.workouts.map(({ title, riddenSec, completionPct, counted }) => [title, riddenSec, completionPct, counted]), [
    ['Threshold', 60, 100, true], ['Tempo', 20, 50, true],
  ]);
  assert.equal(structure?.freeRideSec, 20);
  const summary = summarizeRecording(recording, profile.cycling.ftpWatts);
  assert.equal(summary.tss, 2);
  const draft = buildStravaPostDraft({ title: payload.title, blocks: [], stats: statsFromPoints(payload.points, payload.durationSec, summary.tss), recordedRide: { execution, points: payload.points } });
  assert.match(draft.description, /^Free ride 0–0:10 min · Threshold 0:10–1:10 min, 100% · Free ride 1:10–1:20 min · Tempo 1:20–1:40 min, 50%\n/);
});

test('the saved extra interval reaches Calendar, My activities, Compare and Strava with measured TSS', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    // Inject the disposable database: the shared client binds to whatever DATABASE_URL held
    // when its engine started, which may be before this test switched schemas.
    const imports = createActivityImportService({ db: db as never });
    const posts = createStravaPostService({
      db: db as never,
      strava: { writeAccessForUser: async () => ({ state: 'not-connected', canConnect: false }), writeTokenForUser: async () => { throw new Error('not connected'); } },
    });
    const owner = await db.user.create({ data: { email: 'ride-execution@example.test', performanceProfileJson: JSON.stringify(profile) } });
    const workout = await db.session.create({
      data: { athleteId: owner.id, title: 'Threshold ride', sport: 'BIKING', source: 'athlete', date, blocks: { create: plannedBlocks } },
      include: { blocks: { orderBy: { sortOrder: 'asc' } } },
    });
    const { payload, execution } = rideExtraInterval(workout.id, workout.blocks);
    const saved = await imports.importForUser(owner.id, payload);
    assert.ok(saved.ok);
    assert.deepEqual(await imports.importForUser(owner.id, payload), { ...saved, duplicate: true });
    const row = await db.activity.findUniqueOrThrow({ where: { id: saved.activityId } });
    const savedExecution = readRideExecution(row.rideExecutionJson, row.durationSec);
    assert.ok(savedExecution);
    assert.deepEqual(savedExecution.segments.map(({ blocks }) => blocks), execution.segments.map(({ blocks }) => blocks));
    const review = buildRideReview(savedExecution, payload.points, row.durationSec, null);
    assert.ok(review.groups[0].rows.some((block) => block.title.endsWith(' again')));
    assert.match(describeRidePlan(savedExecution) ?? '', /repeated/);
    assert.equal(row.tss, 69);
    assert.equal(row.compliancePct, 91);

    const athletes = createAthleteService({ db, now: () => date });
    const week = await athletes.loadCalendarView(owner.id, date);
    const entry = week?.days.flatMap((day) => day.sessions).find((session) => session.id === workout.id);
    assert.equal(entry?.rideWork, '4 × 15m');
    assert.equal(entry?.compliance, 'complete');
    const preview = await athletes.loadCalendarWorkoutPreview(owner.id, workout.id);
    assert.equal(preview?.structure.steps.filter(({ kind }) => kind === 'work').length, 3);
    assert.equal(preview?.result?.ride?.workouts[0].completionPct, 91);
    assert.equal(preview?.result?.trace?.averagePowerWatts, 200);
    await db.activity.update({ where: { id: row.id }, data: { traceJson: null } });
    const beforeBackfill = await db.activity.findUniqueOrThrow({ where: { id: row.id } });
    // The feed never writes while it renders: it names the missing traces, which are filled after the response.
    const unfilled = await athletes.loadActivityFeed(owner.id);
    assert.deepEqual(unfilled?.missingTraceIds, [row.id]);
    assert.equal(unfilled?.activities[0].trace, null);
    assert.equal((await db.activity.findUniqueOrThrow({ where: { id: row.id } })).traceJson, null);
    await athletes.fillActivityTraces(owner.id, unfilled?.missingTraceIds ?? []);
    const backfilled = await db.activity.findUniqueOrThrow({ where: { id: row.id } });
    assert.ok(backfilled.traceJson);
    assert.deepEqual(backfilled.updatedAt, beforeBackfill.updatedAt);
    const history = await athletes.loadActivityFeed(owner.id);
    assert.deepEqual(history?.missingTraceIds, []);
    assert.match(history?.activities[0].ridePlanLine ?? '', /repeated/);
    assert.equal(history?.activities[0].trace?.averagePowerWatts, 200);
    assert.equal(history?.activities[0].compliancePct, 91);
    const comparison = await createSessionComparisonService({ db: db as never }).loadComparison(owner.id, workout.id);
    assert.ok(comparison.ok);
    assert.equal(comparison.totals.recorded?.rideStructure?.workouts[0].completionPct, 91);
    assert.equal(comparison.totals.recorded?.tss, 69);
    const post = await posts.loadForUser(owner.id, saved.activityId);
    assert.equal(post?.draft.name, row.importTitle);
    assert.equal((await posts.tcxForUser(owner.id, row.id))?.xml.match(/<Lap /g)?.length, savedExecution.segments[0].blocks.length);
    assert.match(post?.draft.description ?? '', /^Threshold ride 0–64:40 min, 91% \(counted as done\)\nEffort power 200, 200, 200, 200 W\nAvg 200 W, NP 200 W, TSS 69/m);

    // An imported file with no telemetry gets a JSON null trace once, so the feed stops asking for it.
    // Matched to a workout, it posts to Strava under the workout's title, not the file's "Morning Ride".
    const bare = await db.session.create({ data: { athleteId: owner.id, title: 'Totals only', sport: 'BIKING', source: 'athlete', date, status: 'completed' } });
    const bareActivity = await db.activity.create({ data: {
      athleteId: owner.id, sessionId: bare.id, completedAt: new Date(date.getTime() - 3 * 86_400_000), durationSec: 600, importTitle: 'Morning Ride',
      metricsSource: 'file-import', importedSessionStatus: 'planned', zoneDistributionJson: '{}', segmentsJson: '[]',
    } });
    assert.ok((await athletes.loadActivityFeed(owner.id))?.missingTraceIds.includes(bareActivity.id));
    await athletes.fillActivityTraces(owner.id, [bareActivity.id]);
    assert.equal((await db.activity.findUniqueOrThrow({ where: { id: bareActivity.id } })).traceJson, 'null');
    assert.equal((await athletes.loadActivityFeed(owner.id))?.missingTraceIds.includes(bareActivity.id), false);
    assert.equal((await posts.loadForUser(owner.id, bareActivity.id))?.draft.name, 'Totals only');

    const hrOnly = await imports.importForUser(owner.id, { ...payload, plannedSessionId: null, standalone: true, startedAt: new Date(Date.parse(payload.startedAt) - 86_400_000).toISOString(), points: payload.points.map(({ elapsedSec, heartRateBpm }) => ({ elapsedSec, heartRateBpm })), distanceModel: undefined });
    assert.ok(hrOnly.ok);
    assert.equal((await db.activity.findUniqueOrThrow({ where: { id: hrOnly.activityId } })).tss, null);
  });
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
  const structure = summarizeRideStructure(execution);
  assert.equal(describeRideWork(execution.segments.flatMap((segment) => (segment.kind === 'workout' ? segment.blocks : []))), '4 × 15m');
  assert.deepEqual(structure?.workouts.map(({ riddenSec, completionPct }) => [riddenSec, completionPct]), [[3840, 100]]);
  assert.equal(structure?.freeRideSec, 60);
  const draft = buildStravaPostDraft({ title: 'Threshold ride', blocks: [], stats: statsFromPoints([{ elapsedSec: 0 }], 3900, null), recordedRide: { execution, points: [{ elapsedSec: 0 }] } });
  assert.equal(draft.description, 'Threshold ride 0–49 min, 100% · Free ride 49–50 min · Threshold ride 50–65 min, 100%');
});

test('a ride that was all free riding keeps its measured bar instead of a ridden structure', () => {
  const execution = readRideExecution(JSON.stringify({ segments: [{ kind: 'free', startSec: 0, endSec: 3600, blocks: [{ startSec: 0, endSec: 3600, step: null }] }] }), 3600);
  assert.ok(execution);
  assert.equal(summarizeRideStructure(execution), null);
  assert.equal(recordedRideTitle([]), 'Free ride');
  assert.equal(recordedRideTitle(['Tempo', 'VO2']), 'Tempo + VO2');
  assert.equal(recordedRideTitle(['Tempo', 'VO2', 'Spin', 'Hills']), 'Tempo + 3 more workouts');
});

test('stored executions reject oversized text', () => {
  const segment = { kind: 'workout', sessionId: 7, title: 'x'.repeat(201), planSignature: '', startSec: 0, endSec: 60, blocks: [{ startSec: 0, endSec: 60 }] };
  assert.equal(readRideExecution(JSON.stringify({ segments: [segment] }), 60), null);
  assert.ok(readRideExecution(JSON.stringify({ segments: [{ ...segment, title: 'Ride' }] }), 60));
});

function workoutVisit(sessionId: number, title: string, plan: ReturnType<typeof createRidePlan>, startSec: number, seconds: number, stepIndex = 0) {
  const step = plan.steps[stepIndex];
  const endSec = startSec + seconds;
  return {
    kind: 'workout' as const, sessionId, title, planSignature: planSignature(plan), startSec, endSec,
    blocks: [{ startSec, endSec, step: { ...step, plannedDurationSec: step.durationSec } }],
  };
}

test('workout credit uses every timed step and the exact 50% threshold, capping restarts per step', () => {
  const timed = [
    { kind: 'warmup', zone: 2, durationSec: 49 },
    { kind: 'work', zone: 4, durationSec: 40 },
    { kind: 'cooldown', zone: 1, durationSec: 11 },
  ];
  const plan = createRidePlan(createSessionEditorDraftFromPersisted('planned', { blocks: timed }).blocks, profile);
  const visit = (startSec: number, seconds: number, step = 0) => workoutVisit(7, 'Intervals', plan, startSec, seconds, step);
  assert.deepEqual(workoutCompletion([visit(0, 49), visit(49, 40)], plan), {
    riddenSec: 89, plannedSec: 100, creditedSec: 49, completionPct: 49, qualifies: false,
  });
  assert.equal(workoutCompletion([visit(0, 49), visit(49, 1, 1)], plan).qualifies, true);

  const near = createRidePlan(createSessionEditorDraftFromPersisted('planned', { blocks: [{ kind: 'work', zone: 4, durationSec: 201 }] }).blocks);
  const rounded = workoutCompletion([workoutVisit(7, 'Near threshold', near, 0, 100)], near);
  assert.equal(rounded.completionPct, 49);
  assert.equal(rounded.qualifies, false);
});

test('one ride counts qualified workouts, appears once in Calendar and load, and restores each claim on removal', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const imports = createActivityImportService({ db: db as never });
    const owner = await db.user.create({ data: { email: 'multi-ride@example.test', performanceProfileJson: JSON.stringify(profile) } });
    const stranger = await db.user.create({ data: { email: 'outside-ride@example.test' } });
    const originalDay = new Date('2026-12-02T07:30:00Z');
    const rideDay = new Date('2026-12-06T12:00:00Z');
    const originalPlan = await db.plan.create({ data: { athleteId: owner.id, name: 'Original plan', startDate: originalDay, endDate: originalDay } });
    async function workout(title: string, durationSec: number, athleteId = owner.id, status = 'planned', started = false) {
      const session = await db.session.create({ data: {
        athleteId, title, status, date: started ? null : originalDay, planId: athleteId === owner.id ? originalPlan.id : null,
        source: started ? 'athlete-started' : 'athlete', sport: 'BIKING',
        blocks: { create: [{ kind: 'work', durationSec, zone: 4, sortOrder: 0 }, { kind: 'cooldown', durationSec, zone: 1, sortOrder: 1 }] },
      }, include: { blocks: { orderBy: { sortOrder: 'asc' } } } });
      return { session, plan: createRidePlan(createSessionEditorDraftFromPersisted('planned', session).blocks, profile) };
    }
    const linked = await workout('Tempo Trio', 60, owner.id, 'adjusted');
    const primary = await workout('Longest Workout', 180);
    const partial = await workout('Uncredited “Spin”', 90);
    const foreign = await workout('Someone else', 60, stranger.id);
    const completed = await workout('Already complete', 60, owner.id, 'completed');
    const started = await workout('Saved from Workouts', 60, owner.id, 'planned', true);
    await db.activity.create({ data: {
      athleteId: owner.id, sessionId: completed.session.id, completedAt: originalDay,
      durationSec: 60, metricsSource: 'manual-paired', zoneDistributionJson: '{}', segmentsJson: '[]',
    } });
    let clockSec = 20;
    const append = (source: typeof linked, seconds: number, stepIndex = 0) => {
      const visit = workoutVisit(source.session.id, source.session.title, source.plan, clockSec, seconds, stepIndex);
      clockSec += seconds;
      return visit;
    };
    const execution = { segments: [
      { kind: 'free' as const, startSec: 0, endSec: 20, blocks: [{ startSec: 0, endSec: 20, step: null }] },
      append(linked, 60), append(primary, 180), append(partial, 35), append(linked, 30),
      append(foreign, 60), append(completed, 60), append(started, 60),
    ] };
    const payload = {
      title: 'Client title', sport: 'BIKING', recorder: 'ride', localDay: '2026-12-06',
      startedAt: rideDay.toISOString(), durationSec: clockSec, plannedSessionId: primary.session.id,
      points: Array.from({ length: clockSec }, (_, elapsedSec) => ({ elapsedSec, powerWatts: 190 })),
      rideExecution: execution,
    };
    const saved = await imports.importForUser(owner.id, payload);
    assert.ok(saved.ok);
    assert.deepEqual(await imports.importForUser(owner.id, payload), { ...saved, duplicate: true });
    const activity = await db.activity.findUniqueOrThrow({ where: { id: saved.activityId }, include: { workoutLinks: { orderBy: { sessionId: 'asc' } } } });
    assert.equal(activity.sessionId, primary.session.id);
    // "Already complete" qualified but could not be credited: it is shown as ridden, outside the title.
    assert.equal(activity.importTitle, 'Longest Workout + 2 more workouts');
    assert.equal(saved.title, activity.importTitle);
    assert.deepEqual(activity.workoutLinks.map(({ sessionId, riddenSec, compliancePct }) => [sessionId, riddenSec, compliancePct]), [
      [linked.session.id, 90, 50], [started.session.id, 60, 50],
    ]);
    for (const { session } of [linked, started]) {
      const savedSession = await db.session.findUniqueOrThrow({ where: { id: session.id } });
      assert.equal(savedSession.status, 'completed');
      assert.equal(savedSession.date?.toISOString().slice(0, 10), '2026-12-06');
    }
    for (const { session } of [partial, foreign, completed]) {
      assert.equal((await db.session.findUniqueOrThrow({ where: { id: session.id } })).status, session.status);
    }

    const athletes = createAthleteService({ db, now: () => rideDay });
    const detail = await athletes.loadSessionDetail(owner.id, linked.session.id);
    assert.equal(detail?.session.importedActivityId, activity.id);
    assert.equal(detail.session.activitySessionId, primary.session.id);
    assert.equal(detail.session.compliancePct, 50);
    assert.equal(await athletes.loadSessionDetail(stranger.id, linked.session.id), null);
    const week = await athletes.loadCalendarView(owner.id, rideDay);
    assert.deepEqual(week?.days.at(-1)?.sessions.map(({ id, title }) => ({ id, title })), [{ id: primary.session.id, title: activity.importTitle }]);
    const month = await athletes.loadCalendarView(owner.id, rideDay, 'month');
    assert.deepEqual(month?.weeks.flat().find(({ isoDate }) => isoDate === '2026-12-06')?.sessions.map(({ id }) => id), [primary.session.id]);
    const preview = await athletes.loadCalendarWorkoutPreview(owner.id, primary.session.id);
    assert.equal(preview?.result?.durationSec, clockSec);
    assert.equal(preview?.result?.ride?.freeRideSec, 20);
    assert.equal(preview?.result?.ride?.workouts.find(({ sessionId }) => sessionId === foreign.session.id)?.counted, false);
    assert.equal(preview?.result?.ride?.workouts.find(({ sessionId }) => sessionId === partial.session.id)?.counted, false);
    assert.equal(preview?.result?.ride?.workouts.find(({ sessionId }) => sessionId === linked.session.id)?.countedDone, true);
    assert.equal(preview?.result?.ride?.workouts.find(({ sessionId }) => sessionId === completed.session.id)?.countedDone, false);
    assert.equal(preview?.result?.ride?.workouts.find(({ sessionId }) => sessionId === foreign.session.id)?.stillPlanned, false);
    assert.equal((await athletes.loadCalendarWorkoutPreview(owner.id, linked.session.id))?.result?.activityId, activity.id);
    const home = await athletes.loadHomeDashboard(owner.id);
    assert.equal(home?.recentActivities[0]?.title, activity.importTitle);
    assert.equal(home?.completedTotals.durationSec, clockSec + 60);
    const load = await createTrainingLoadService({ db }).loadOverview(owner.id, { now: rideDay, historyDays: 7 });
    assert.equal(load.sessions.find((session) => session.sessionId === linked.session.id)?.actualDurationSec, 90);
    assert.equal(load.weeks.find((week) => week.weekStart === '2026-11-30')?.completed.durationSec, clockSec + 60);
    const comparison = await createSessionComparisonService({ db: db as never }).loadComparison(owner.id, linked.session.id);
    assert.ok(comparison.ok);
    assert.equal(comparison.totals.recorded?.compliancePct, 50);
    assert.equal(comparison.totals.recorded?.durationSec, 90);
    // The primary is held against its own ridden time; the whole ride against every counted plan summed.
    const whole = await createSessionComparisonService({ db: db as never }).loadComparison(owner.id, primary.session.id);
    assert.ok(whole.ok);
    assert.equal(whole.totals.recorded?.durationSec, 180);
    assert.equal(typeof whole.totals.recorded?.tss, 'number');
    assert.deepEqual(whole.totals.ride?.workouts.map(({ sessionId, plannedOn }) => [sessionId, plannedOn]), [
      [primary.session.id, null], [linked.session.id, '2026-12-02'], [started.session.id, null],
    ]);
    assert.deepEqual(whole.totals.ride?.planned.durationSec, 360 + 120 + 120);
    assert.equal(whole.totals.ride?.recorded.durationSec, clockSec);
    assert.equal(whole.totals.ride?.freeRideSec, 20);

    // A workout moved in from another day names that day; the ride's own card says where it came from.
    assert.equal(preview?.result?.ride?.workouts.find(({ sessionId }) => sessionId === linked.session.id)?.plannedOn, '2026-12-02');
    assert.equal(detail.session.plannedOn, '2026-12-02');
    assert.equal(week?.days.at(-1)?.sessions[0].rideCardDetail, '+ Tempo Trio from Wed · + 20s free ride');
    // A workout started but under half done says when and in which ride.
    const attempt = (await athletes.loadSessionDetail(owner.id, partial.session.id, { includeRideAttempt: true }))?.session.rideAttempt;
    assert.equal(attempt?.rideSessionId, primary.session.id);
    assert.equal(attempt?.freeRide, false);
    assert.ok((attempt?.completionPct ?? 100) < 50);

    for (const q of ['TEMPO trio', 'uncredited “spin”']) {
      const match = await athletes.loadActivityFeed(owner.id, parseActivityFilters({ q }));
      assert.deepEqual(match?.activities.map(({ id }) => id), [activity.id]);
      assert.equal((await athletes.loadActivityFeed(stranger.id, parseActivityFilters({ q })))?.count, 0);
    }
    const review = buildRideReview(detail.session.rideExecution!, payload.points, clockSec, started.session.id);
    assert.equal(review.groups[0].sessionId, started.session.id);
    assert.equal(review.bands.length, 8);
    assert.ok(review.groups.some((group) => group.rows.some((row) => row.kind === 'not-done')));

    assert.equal((await imports.deleteActivityForUser(stranger.id, activity.id)).ok, false);
    assert.equal((await imports.deleteActivityForUser(owner.id, activity.id)).ok, true);
    assert.equal(await db.activityWorkoutLink.count({ where: { activityId: activity.id } }), 0);
    for (const { session } of [primary, linked, started]) {
      const restored = await db.session.findUniqueOrThrow({ where: { id: session.id } });
      assert.equal(restored.status, session.status);
      assert.deepEqual(restored.date, session.date);
      assert.equal(restored.planId, session.planId);
    }
  });
});

test('a saved workout started mid-ride rides the copy planned that week, and a started copy saves to it', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const owner = await db.user.create({ data: { email: 'planned-copy-ride@example.test', performanceProfileJson: JSON.stringify(profile) } });
    const stranger = await db.user.create({ data: { email: 'planned-copy-other@example.test' } });
    const today = '2026-12-06';
    const blocks = [{ kind: 'work', durationSec: 60, zone: 4, sortOrder: 0 }, { kind: 'cooldown', durationSec: 60, zone: 1, sortOrder: 1 }];
    const library = await db.session.create({ data: { athleteId: owner.id, title: 'Short B', sport: 'BIKING', source: 'athlete', blocks: { create: blocks } } });
    const plan = await db.plan.create({ data: { athleteId: owner.id, name: 'Week', startDate: new Date('2026-11-30T00:00:00Z'), endDate: new Date('2026-12-13T00:00:00Z') } });
    const planned = (day: string, athleteId = owner.id) => db.session.create({ data: {
      athleteId, planId: athleteId === owner.id ? plan.id : null, date: new Date(`${day}T00:00:00Z`), title: 'Short B', sport: 'BIKING', source: 'athlete-library-copy', blocks: { create: blocks },
    } });
    const tomorrow = await planned('2026-12-07');
    const nextWeek = await planned('2026-12-12');
    const missed = await planned('2026-12-04');
    const outside = await planned('2026-12-20');
    await planned('2026-12-07', stranger.id);

    const choices = await createRideWorkoutService({ db, library: createWorkoutLibraryService({ db }) }).listChoices(owner.id, today);
    assert.deepEqual(choices.map(({ source, id, plannedDay }) => [source, id, plannedDay]), [
      ['planned', tomorrow.id, '2026-12-07'], ['planned', nextWeek.id, '2026-12-12'], ['planned', missed.id, '2026-12-04'],
      ['saved', library.id, '2026-12-07'],
    ]);
    assert.ok(!choices.some(({ id }) => id === outside.id));

    const started = createStartedWorkoutService({ db, now: () => date });
    assert.deepEqual(await started.start(owner.id, { kind: 'workout', id: library.id }, { date: today, nearby: true }), {
      ok: true, sessionId: tomorrow.id, planned: true, plannedDay: '2026-12-07',
    });
    // Without `nearby` (Follow along, My workouts) only a copy planned that day is used.
    const copy = await started.start(owner.id, { kind: 'workout', id: library.id }, { date: today });
    assert.ok(copy.ok && !copy.planned);

    // A ride that already started the copy (an older picker) still saves to tomorrow's planned workout.
    const copySession = await db.session.findUniqueOrThrow({ where: { id: copy.sessionId }, include: { blocks: { orderBy: { sortOrder: 'asc' } } } });
    const copyPlan = createRidePlan(createSessionEditorDraftFromPersisted('planned', copySession).blocks, profile);
    const execution = { segments: [
      { kind: 'free' as const, startSec: 0, endSec: 30, blocks: [{ startSec: 0, endSec: 30, step: null }] },
      { ...workoutVisit(copySession.id, 'Short B', copyPlan, 30, 90), blocks: [
        { ...workoutVisit(copySession.id, 'Short B', copyPlan, 30, 60).blocks[0] },
        { ...workoutVisit(copySession.id, 'Short B', copyPlan, 90, 30, 1).blocks[0] },
      ] },
    ] };
    const saved = await createActivityImportService({ db: db as never }).importForUser(owner.id, {
      title: 'Ride', sport: 'BIKING', recorder: 'ride', localDay: today, startedAt: '2026-12-06T07:00:00Z', durationSec: 120,
      points: Array.from({ length: 120 }, (_, elapsedSec) => ({ elapsedSec, powerWatts: 200 })), rideExecution: execution,
    });
    assert.ok(saved.ok, JSON.stringify(saved));
    assert.equal(saved.sessionId, tomorrow.id);
    const claimed = await db.session.findUniqueOrThrow({ where: { id: tomorrow.id }, include: { activity: true } });
    assert.equal(claimed.status, 'completed');
    assert.equal(claimed.date?.toISOString().slice(0, 10), today);
    assert.equal(await db.session.count({ where: { id: copySession.id } }), 0, 'no orphan started copy');
    const stored = readRideExecution(claimed.activity?.rideExecutionJson, 120);
    assert.deepEqual(stored?.segments.flatMap((segment) => segment.kind === 'workout' ? [segment.sessionId] : []), [tomorrow.id]);
    for (const other of [nextWeek, missed, outside]) {
      assert.equal((await db.session.findUniqueOrThrow({ where: { id: other.id } })).status, 'planned');
    }

    assert.equal((await createActivityImportService({ db: db as never }).deleteActivityForUser(owner.id, saved.activityId)).ok, true);
    const restored = await db.session.findUniqueOrThrow({ where: { id: tomorrow.id } });
    assert.equal(restored.status, 'planned');
    assert.equal(restored.date?.toISOString().slice(0, 10), '2026-12-07');
  });
});

test('a ride belongs to the longest workout it credits, a recovery save still credits planned workouts, and an older ride claims its one workout', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const imports = createActivityImportService({ db: db as never });
    const owner = await db.user.create({ data: { email: 'credited-owner@example.test', performanceProfileJson: JSON.stringify(profile) } });
    const day = new Date('2026-12-06T00:00:00Z');
    async function workout(title: string, durationSec: number, status = 'planned') {
      const session = await db.session.create({ data: {
        athleteId: owner.id, title, status, date: day, source: 'athlete', sport: 'BIKING',
        blocks: { create: [{ kind: 'work', durationSec, zone: 4, sortOrder: 0 }] },
      }, include: { blocks: true } });
      return { session, plan: createRidePlan(createSessionEditorDraftFromPersisted('planned', session).blocks, profile) };
    }
    const ride = (startedAt: string, segments: ReturnType<typeof workoutVisit>[], extra: Record<string, unknown> = {}) => {
      const durationSec = segments.at(-1)!.endSec;
      return {
        title: 'Client title', sport: 'BIKING', recorder: 'ride', localDay: '2026-12-06', startedAt, durationSec,
        points: Array.from({ length: durationSec }, (_, elapsedSec) => ({ elapsedSec, powerWatts: 200 })),
        rideExecution: { segments }, ...extra,
      };
    };

    // The longest workout was already done elsewhere: the entry is the shorter one it credits, under that one's name.
    const done = await workout('Done A', 180, 'completed');
    await db.activity.create({ data: { athleteId: owner.id, sessionId: done.session.id, completedAt: day, durationSec: 180, metricsSource: 'manual-paired', zoneDistributionJson: '{}', segmentsJson: '[]' } });
    const b = await workout('Short B', 60);
    const first = await imports.importForUser(owner.id, ride('2026-12-06T06:00:00Z', [
      workoutVisit(done.session.id, 'Done A', done.plan, 0, 180), workoutVisit(b.session.id, 'Short B', b.plan, 180, 60),
    ]));
    assert.ok(first.ok);
    assert.equal(first.sessionId, b.session.id);
    assert.equal(first.title, 'Short B');
    const firstActivity = await db.activity.findUniqueOrThrow({ where: { id: first.activityId }, include: { workoutLinks: true } });
    assert.equal(firstActivity.importTitle, 'Short B');
    assert.deepEqual(firstActivity.workoutLinks, []);
    assert.deepEqual(readRideExecution(firstActivity.rideExecutionJson, 240)?.segments.map((segment) => segment.kind === 'workout' ? segment.counted : null), [false, true]);
    assert.equal(await db.activity.count({ where: { sessionId: done.session.id } }), 1);

    // A recovery save of a ride opened for a workout skipped since still credits the planned one ridden in full.
    const skipped = await workout('Skipped A', 60, 'skipped');
    const c = await workout('Planned C', 60);
    const recovered = await imports.importForUser(owner.id, ride('2026-12-06T08:00:00Z', [
      workoutVisit(skipped.session.id, 'Skipped A', skipped.plan, 0, 60), workoutVisit(c.session.id, 'Planned C', c.plan, 60, 60),
    ], { standalone: true }));
    assert.ok(recovered.ok);
    assert.equal(recovered.sessionId, c.session.id);
    assert.equal((await db.session.findUniqueOrThrow({ where: { id: c.session.id } })).status, 'completed');
    assert.equal((await db.session.findUniqueOrThrow({ where: { id: skipped.session.id } })).status, 'skipped');

    // A ride from an older client or checkpoint has no ridden timeline: it claims the workout it names.
    const d = await workout('Older D', 60);
    const { rideExecution: _ignored, ...older } = ride('2026-12-06T10:00:00Z', [workoutVisit(d.session.id, 'Older D', d.plan, 0, 60)], { title: 'Older D', plannedSessionId: d.session.id });
    const legacy = await imports.importForUser(owner.id, older);
    assert.ok(legacy.ok);
    assert.equal(legacy.sessionId, d.session.id);
    assert.equal(legacy.title, 'Older D');
    assert.equal((await db.session.findUniqueOrThrow({ where: { id: d.session.id } })).status, 'completed');
  });
});

test('an all-free recording saves as Free ride with no workout claims', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const { id } = await db.user.create({ data: { email: 'free-only-ride@example.test', performanceProfileJson: JSON.stringify(profile) } });
    const saved = await createActivityImportService({ db: db as never }).importForUser(id, {
      title: 'Client title', sport: 'BIKING', recorder: 'ride', startedAt: date.toISOString(), durationSec: 60,
      points: [{ elapsedSec: 0, powerWatts: 175 }, { elapsedSec: 59, powerWatts: 175 }],
      rideExecution: { segments: [{ kind: 'free', startSec: 0, endSec: 60, blocks: [{ startSec: 0, endSec: 60, step: null }] }] },
    });
    assert.ok(saved.ok);
    const activity = await db.activity.findUniqueOrThrow({ where: { id: saved.activityId }, include: { workoutLinks: true, session: true } });
    assert.equal(activity.importTitle, 'Free ride');
    assert.equal(activity.session.title, 'Free ride');
    assert.deepEqual(activity.workoutLinks, []);
    const calendar = await createAthleteService({ db, now: () => date }).loadCalendarView(id, date);
    const entry = calendar?.days.flatMap((day) => day.sessions).find(({ id }) => id === activity.sessionId);
    assert.equal(entry?.isFreeRide, true);
    assert.equal(entry?.recordedZone, 2);
  });
});

test('a longer unfinished workout stays planned, and a ride with zero qualifying workouts gets one Free ride entry', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const { id } = await db.user.create({ data: { email: 'subthreshold-ride@example.test', performanceProfileJson: JSON.stringify(profile) } });
    const imports = createActivityImportService({ db: db as never });
    const today = '2026-12-06';
    async function workout(title: string, durationSec: number) {
      const session = await db.session.create({ data: {
        athleteId: id, title, date, source: 'athlete', sport: 'BIKING',
        blocks: { create: [{ durationSec, kind: 'work', zone: 3, sortOrder: 0 }] },
      }, include: { blocks: true } });
      return { id: session.id, plan: createRidePlan(createSessionEditorDraftFromPersisted('planned', session).blocks, profile) };
    }
    const long = await workout('Long tempo', 401);
    const short = await workout('Short surge', 90);
    const partial = workoutVisit(long.id, 'Long tempo', long.plan, 0, 120);
    const counts = workoutVisit(short.id, 'Short surge', short.plan, 120, 45);
    const points = (durationSec: number) => Array.from({ length: durationSec }, (_, elapsedSec) => ({ elapsedSec, powerWatts: 220 }));
    const base = { title: 'Long tempo', sport: 'BIKING', recorder: 'ride', localDay: today, plannedSessionId: long.id };

    const saved = await imports.importForUser(id, {
      ...base, startedAt: '2026-12-06T05:00:00Z', durationSec: 165, points: points(165),
      rideExecution: { segments: [partial, counts] },
    });
    assert.ok(saved.ok);
    assert.equal(saved.sessionId, short.id);
    assert.equal((await db.activity.findUniqueOrThrow({ where: { id: saved.activityId } })).importTitle, 'Short surge');

    const free = await imports.importForUser(id, {
      ...base, localDay: '2026-12-07', startedAt: '2026-12-06T23:50:00Z', durationSec: 120, points: points(120),
      rideExecution: { segments: [partial] },
    });
    assert.ok(free.ok);
    assert.notEqual(free.sessionId, long.id);
    const freeRow = await db.session.findUniqueOrThrow({ where: { id: free.sessionId }, include: { activity: true } });
    assert.equal(freeRow.date?.toISOString().slice(0, 10), '2026-12-07');
    assert.equal(freeRow.activity?.importTitle, 'Free ride');
    const unchanged = await db.session.findUniqueOrThrow({ where: { id: long.id }, include: { activity: true } });
    assert.equal(unchanged.status, 'planned');
    assert.equal(unchanged.activity, null);

    const athletes = createAthleteService({ db, now: () => date });
    const preview = await athletes.loadCalendarWorkoutPreview(id, free.sessionId);
    assert.deepEqual(preview?.result?.ride?.workouts.map(({ title, counted, completionPct }) => [title, counted, completionPct]), [['Long tempo', false, 29]]);
    assert.equal(preview?.result?.ride?.freeRideSec, 0);
    assert.equal(preview?.result?.ride?.workouts[0].stillPlanned, true);
    const calendar = await athletes.loadCalendarView(id, '2026-12-07');
    const entry = calendar?.days.flatMap((day) => day.sessions).find(({ id }) => id === free.sessionId);
    assert.equal(entry?.rideWork, null);
    assert.equal((await athletes.loadHomeDashboard(id))?.recentActivities[0]?.sessionId, free.sessionId);
    assert.equal(preview?.result?.trace?.averagePowerWatts, 220);
    assert.equal((await athletes.loadActivityFeed(id, parseActivityFilters({ q: 'long tempo' })))?.count, 2);
  });
});

test('ride review keeps free spans in order and hatches only the plan where the recording stops', () => {
  const step = { id: 'first', kind: 'work' as const, zone: 3, plannedDurationSec: 60, startWatts: 210, endWatts: 210 };
  const missing = { ...step, id: 'second' };
  const before = { kind: 'free' as const, startSec: 0, endSec: 40, blocks: [{ startSec: 0, endSec: 40, step: null }] };
  const workout = {
    kind: 'workout' as const, sessionId: 11, title: 'Tempo', startSec: 40, endSec: 80, planSignature: 'tempo',
    plannedSteps: [step, missing], blocks: [{ startSec: 40, endSec: 80, step }],
  };
  const after = { kind: 'free' as const, startSec: 80, endSec: 115, blocks: [{ startSec: 80, endSec: 115, step: null }] };

  const movedOn = buildRideReview({ segments: [before, workout, after] }, [], 115, null);
  assert.deepEqual(movedOn.groups.map(({ title, startSec, endSec }) => [title, startSec, endSec]), [
    ['Free ride', 0, 40], ['Tempo', 40, 80], ['Free ride', 80, 115],
  ]);
  assert.equal(movedOn.notDoneSec, 0);
  assert.deepEqual(movedOn.shapes.map(({ startSec }) => startSec), [40]);
  assert.equal(movedOn.groups[1].rows.at(-1)?.kind, 'not-done');

  const stopped = buildRideReview({ segments: [before, workout] }, [], 80, 11);
  assert.deepEqual(stopped.groups.map(({ title }) => title), ['Tempo', 'Free ride']);
  assert.equal(stopped.notDoneSec, 60);
  assert.deepEqual(stopped.shapes.map(({ startSec, endSec }) => [startSec, endSec]), [[40, 80], [80, 140]]);
});
