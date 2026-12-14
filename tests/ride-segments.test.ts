import test from 'node:test';
import assert from 'node:assert/strict';

import { createRidePlan } from '../lib/ride/ride-plan.ts';
import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import {
  advanceStep, createFreeRideRecording, createRecording, currentSegment, defaultFreeWatts, endWorkoutSegment, finishRecording, finishRideCheckpoint,
  freeRidePlan, pauseRecording, previousStep, rideSaveTarget, resumeRecording, segmentOfLap, setErg,
  setFreeGrade, setFreeTrainerMode, setFreeWatts, startRecording, startWorkoutSegment, summarizeSegments, tick, toImportPayload, type RideRecording,
} from '../lib/ride/recorder.ts';
import { powerBuckets, rideTimelinePlan, rideTimelineBuckets } from '../lib/ride/ride-chart.ts';
import { classifyStoredRides, rideStorageKey, storedRideCheckIds, storedRidePath, storedRideSessionId } from '../lib/ride/recording-store.ts';
import { createSessionEditorBlock } from '../lib/session-editor.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { validateActivityImport } from '../lib/activity-import-service.ts';

const FTP = 200;
const free = freeRidePlan(FTP);
const reading = (powerWatts: number) => ({ powerWatts, heartRateBpm: 140, cadenceRpm: 90, speedMetersPerSecond: 10 });

/** 4 s at 200 W, 3 s at 290 W, 2 s without a target: 9 s. */
function workoutPlan() {
  const profile = createEmptyPerformanceProfile();
  return createRidePlan([
    createSessionEditorBlock({ kind: 'warmup', durationSec: 4, target: { metric: 'power', mode: 'absolute', reference: null, low: 200, high: 200 } }),
    createSessionEditorBlock({ kind: 'work', durationSec: 3, target: { metric: 'power', mode: 'absolute', reference: null, low: 280, high: 300 } }),
    createSessionEditorBlock({ kind: 'recovery', durationSec: 2, target: null }),
  ], { ...profile, cycling: { ...profile.cycling, ftpWatts: FTP } });
}

const threshold = { sessionId: 41, title: 'Threshold', plan: workoutPlan() };
const endurance = { sessionId: 42, title: 'Endurance', plan: workoutPlan() };
const second = (ms: number) => ms * 1000;

/** Ticks one second at a time so every sample carries a reading. */
function ride(recording: RideRecording, plan: typeof free, fromSec: number, toSec: number, watts = 150) {
  let next = recording;
  for (let sec = fromSec + 1; sec <= toSec; sec += 1) next = tick(next, plan, second(sec), reading(watts));
  return next;
}

test('free ride with ERG holds its own target, without ERG none, and + and − move it in 5 W steps within limits', () => {
  let rec = startRecording(createFreeRideRecording(FTP, { ergEnabled: true, freeWatts: 160 }), free, 0);
  assert.equal(rec.sessionId, null);
  assert.equal(currentSegment(rec).kind, 'free');
  rec = ride(rec, free, 0, 3);
  assert.deepEqual(rec.samples.map((sample) => sample.tgt), [160, 160, 160]);
  rec = setErg(rec, false);
  rec = ride(rec, free, 3, 5);
  assert.deepEqual(rec.samples.slice(3).map((sample) => sample.tgt), [null, null]);
  rec = setFreeWatts(setErg(rec, true), rec.freeWatts + 5);
  rec = ride(rec, free, 5, 6);
  assert.equal(rec.samples[5].tgt, 165);
  // ERG on and off is not a segment change: the whole stretch is one free-ride segment and lap.
  assert.equal(rec.segments.length, 1);
  assert.equal(rec.laps.length, 1);
  // Skipping and going back do nothing without a workout.
  assert.equal(advanceStep(rec, free), rec);
  assert.equal(previousStep(rec, free), rec);

  assert.equal(setFreeWatts(rec, 5).freeWatts, 50);
  assert.equal(setFreeWatts(rec, 9999).freeWatts, 1000);
  assert.equal(defaultFreeWatts(FTP), 120);
  assert.equal(defaultFreeWatts(null), 150);
  assert.equal(createFreeRideRecording(FTP).ergEnabled, false);
});

test('free-ride target changes round to whole watts and clamp invalid or out-of-range values', () => {
  let rec = startRecording(createFreeRideRecording(FTP, { ergEnabled: true }), free, 0);
  for (const [sec, watts] of [150.6, 1001, 49, NaN].entries()) {
    rec = ride(setFreeWatts(rec, watts), free, sec, sec + 1);
  }
  assert.deepEqual(rec.samples.map((sample) => sample.tgt), [151, 1000, 50, 50]);
});

test('Incline stays in the current lap and keeps its grade through workout ERG and back to free ride', () => {
  let rec = startRecording(createFreeRideRecording(FTP), free, 0);
  rec = ride(setFreeTrainerMode(rec, 'incline'), free, 0, 2);
  assert.equal(rec.freeTrainerMode, 'incline');
  assert.equal(rec.freeGradePct, 0);
  assert.equal(rec.ergEnabled, false);
  rec = ride(setFreeGrade(rec, 3.4), free, 2, 4);
  assert.equal(rec.freeGradePct, 3.5);
  assert.equal(rec.segments.length, 1);
  assert.equal(rec.laps.length, 1);
  assert.ok(rec.samples.every(({ tgt }) => tgt === null));
  assert.equal(setFreeGrade(rec, -6).freeGradePct, -5);
  assert.equal(setFreeGrade(rec, 21).freeGradePct, 20);
  assert.equal(setFreeGrade(rec, NaN).freeGradePct, 0);

  rec = startWorkoutSegment(rec, free, threshold, second(4));
  assert.equal(rec.ergEnabled, true);
  rec = setErg(ride(rec, threshold.plan, 4, 5), false);
  assert.equal(rec.freeTrainerMode, 'incline');
  assert.equal(rec.freeGradePct, 3.5);
  rec = endWorkoutSegment(rec, threshold.plan, second(5));
  assert.equal(rec.freeTrainerMode, 'incline');
  assert.equal(rec.freeGradePct, 3.5);
  assert.equal(rec.ergEnabled, false);
});

test('free ride → workout → free ride is one recording with contiguous segments, laps and targets', () => {
  let rec = startRecording(createFreeRideRecording(FTP, { ergEnabled: true, freeWatts: 150 }), free, 0);
  rec = ride(rec, free, 0, 5);

  rec = startWorkoutSegment(rec, free, threshold, second(5), reading(150));
  assert.equal(currentSegment(rec).kind, 'workout');
  assert.equal(rec.stepIndex, 0);
  assert.equal(rec.ergEnabled, true);
  rec = ride(rec, threshold.plan, 5, 14, 250);
  // The workout ran out after its 9 s: free ride again, trainer released.
  assert.equal(currentSegment(rec).kind, 'free');
  assert.equal(rec.ergEnabled, false);
  rec = ride(rec, free, 14, 17, 120);
  rec = finishRecording(rec, free, second(17));

  assert.equal(rec.timerSec, 17);
  assert.equal(rec.samples.length, 17);
  assert.deepEqual(rec.samples.map((sample) => sample.t), Array.from({ length: 17 }, (_, index) => index));
  assert.deepEqual(summarizeSegments(rec).map(({ kind, startSec, endSec, durationSec }) => [kind, startSec, endSec, durationSec]), [
    ['free', 0, 5, 5], ['workout', 5, 14, 9], ['free', 14, 17, 3],
  ]);
  assert.deepEqual(rec.samples.map((sample) => sample.tgt), [150, 150, 150, 150, 150, 200, 200, 200, 200, 290, 290, 290, null, null, null, null, null]);
  assert.deepEqual(rec.laps.map(({ stepIndex, startSec, endSec, step }) => [stepIndex, startSec, endSec, step?.id ?? null]), [
    [0, 0, 5, null],
    [0, 5, 9, threshold.plan.steps[0].id],
    [1, 9, 12, threshold.plan.steps[1].id],
    [2, 12, 14, threshold.plan.steps[2].id],
    [0, 14, 17, null],
  ]);
  assert.deepEqual(rec.laps.map((lap) => segmentOfLap(rec, lap)?.kind), ['free', 'workout', 'workout', 'workout', 'free']);
});

test('the active workout chart excludes earlier free samples, leaves skipped blocks empty, and averages revisits', () => {
  const { plan } = threshold;
  let rec = startRecording(createFreeRideRecording(FTP), free, 0);
  rec = ride(rec, free, 0, 2, 90);
  rec = startWorkoutSegment(rec, free, threshold, second(2));
  rec = ride(rec, plan, 2, 4, 200);
  rec = advanceStep(advanceStep(rec, plan), plan);
  rec = ride(rec, plan, 4, 5, 100);
  rec = previousStep(previousStep(rec, plan), plan);
  rec = ride(rec, plan, 5, 6, 260);

  const segmentStartSec = currentSegment(rec).startSec;
  const laps = rec.laps.filter((lap) => lap.startSec >= segmentStartSec);
  assert.deepEqual(powerBuckets({ samples: rec.samples, laps, timerSec: rec.timerSec }, plan, plan.totalSec), [
    { x: 0, width: 1, power: 230, target: 200, heartRate: 140 },
    { x: 1, width: 1, power: 200, target: 200, heartRate: 140 },
    { x: 7, width: 1, power: 100, target: null, heartRate: 140 },
  ]);
  const finished = finishRecording(rec, plan, second(6));
  assert.deepEqual(rideTimelineBuckets(finished, finished.timerSec).map(({ x, power }) => [x, power]), [
    [0, 90], [1, 90], [2, 200], [3, 200], [4, 100], [5, 260],
  ]);
});

test('ending a workout early keeps riding free and pausing in between keeps both clocks right', () => {
  let rec = startRecording(createRecording(threshold.sessionId, threshold.title, threshold.plan), threshold.plan, 0);
  rec = ride(rec, threshold.plan, 0, 2, 220);
  rec = pauseRecording(rec, threshold.plan, second(2));
  rec = endWorkoutSegment(rec, threshold.plan, second(4));
  assert.equal(rec.status, 'paused');
  assert.equal(currentSegment(rec).kind, 'free');
  assert.equal(rec.ergEnabled, false);
  rec = resumeRecording(rec, free, second(6));
  rec = ride(rec, free, 6, 9, 140);
  assert.equal(rec.timerSec, 5);
  assert.equal(rec.elapsedSec, 9);
  assert.deepEqual(summarizeSegments(rec).map(({ kind, durationSec }) => [kind, durationSec]), [['workout', 2], ['free', 3]]);
  assert.equal(endWorkoutSegment(rec, free, second(9)).segments.length, 2, 'already free');
});

test('going back from the free ride after a workout reopens its last block in the same segment', () => {
  let rec = startRecording(createRecording(threshold.sessionId, threshold.title, threshold.plan), threshold.plan, 0);
  rec = ride(rec, threshold.plan, 0, 9, 200);
  assert.equal(currentSegment(rec).kind, 'free');
  const back = previousStep(rec, threshold.plan);
  assert.equal(back.segments.length, 1);
  assert.equal(currentSegment(back).kind, 'workout');
  assert.equal(currentSegment(back).endSec, null);
  assert.equal(back.stepIndex, 2);
  assert.equal(back.ergEnabled, true);
  // After some free riding it starts a new workout segment instead.
  const later = previousStep(ride(rec, threshold.plan, 9, 11), threshold.plan);
  assert.deepEqual(later.segments.map((segment) => [segment.kind, segment.startSec, segment.endSec]), [['workout', 0, 9], ['free', 9, 11], ['workout', 11, null]]);
  // A different plan than the workout just ridden cannot be reopened.
  assert.equal(previousStep(rec, free), rec);
});

test('switching straight from one workout to another drops nothing and resets intensity', () => {
  let rec = startRecording(createRecording(threshold.sessionId, threshold.title, threshold.plan), threshold.plan, 0);
  rec = ride(rec, threshold.plan, 0, 3, 200);
  rec = { ...rec, biasPct: 10 };
  rec = startWorkoutSegment(rec, threshold.plan, endurance, second(3));
  assert.equal(rec.biasPct, 0);
  assert.deepEqual(rec.segments.map((segment) => segment.kind === 'workout' ? segment.sessionId : 'free'), [41, 42]);
  // Starting at the very first second replaces the empty segment instead of keeping a zero-length one.
  const atStart = startWorkoutSegment(startRecording(createFreeRideRecording(FTP), free, 0), free, threshold, 0);
  assert.deepEqual(atStart.segments.map((segment) => [segment.kind, segment.startSec]), [['workout', 0]]);
  assert.deepEqual(atStart.laps.map(({ startSec, endSec, step }) => [startSec, endSec, step?.id]), [[0, null, threshold.plan.steps[0].id]]);
});

test('the saved activity covers every segment and attaches to the workout ridden longest', () => {
  let rec = startRecording(createFreeRideRecording(FTP), free, 0);
  rec = ride(rec, free, 0, 4);
  rec = startWorkoutSegment(rec, free, endurance, second(4));
  rec = ride(rec, endurance.plan, 4, 6);
  rec = startWorkoutSegment(rec, endurance.plan, threshold, second(6));
  rec = ride(rec, threshold.plan, 6, 15);
  rec = finishRecording(ride(rec, free, 15, 20), free, second(20));

  assert.deepEqual(rideSaveTarget(rec), { sessionId: 41, title: 'Threshold' });
  const payload = toImportPayload(rec);
  assert.equal(payload.plannedSessionId, 41);
  assert.equal(payload.title, 'Threshold');
  assert.equal(payload.durationSec, 20);
  assert.equal(payload.points.length, 20);
  assert.equal(payload.laps.at(-1)?.endSec, 20);
  const validated = validateActivityImport(payload);
  assert.equal(validated.ok, true);
  assert.equal(toImportPayload(rec, { standalone: true }).plannedSessionId, undefined);
});

test('a ride that was all free riding saves as its own "Free ride" activity', () => {
  const rec = finishRecording(ride(startRecording(createFreeRideRecording(FTP), free, 0), free, 0, 5), free, second(5));
  assert.equal(rideSaveTarget(rec), null);
  const payload = toImportPayload(rec);
  assert.equal(payload.plannedSessionId, undefined);
  assert.equal(payload.title, 'Free ride');
  assert.equal(validateActivityImport(payload).ok, true);
});

test('segmented checkpoints round-trip, older single-workout checkpoints upgrade, and broken segments are rejected', () => {
  let rec = startRecording(createFreeRideRecording(FTP), free, 0);
  rec = startWorkoutSegment(ride(rec, free, 0, 2), free, threshold, second(2));
  rec = ride(rec, threshold.plan, 2, 4);
  const parsed = parseCheckpoint(serializeCheckpoint(rec, 4000));
  assert.ok(parsed);
  assert.deepEqual(parsed.recording.segments, rec.segments);
  assert.equal(parsed.recording.sessionId, null);

  const v1 = { ...ride(startRecording(createRecording(7, 'Old ride', threshold.plan), threshold.plan, 0), threshold.plan, 0, 3), version: 1 } as Record<string, unknown>;
  delete v1.segments;
  delete v1.freeWatts;
  delete v1.freeTrainerMode;
  delete v1.freeGradePct;
  const upgraded = parseCheckpoint(JSON.stringify({ kind: 'tempo-ride', version: 1, savedAtMs: 1, recording: v1 }));
  assert.ok(upgraded);
  assert.equal(upgraded.recording.version, 2);
  assert.deepEqual(upgraded.recording.segments, [{ kind: 'workout', sessionId: 7, title: 'Old ride', planSignature: v1.planSignature, startSec: 0, endSec: null }]);
  assert.equal(parseCheckpoint(JSON.stringify({ kind: 'tempo-ride', version: 1, savedAtMs: 1, recording: { ...v1, sessionId: null } })), null);

  const broken = (segments: unknown) => parseCheckpoint(JSON.stringify({ kind: 'tempo-ride', version: 1, savedAtMs: 1, recording: { ...rec, segments } }));
  assert.equal(broken([]), null);
  assert.equal(broken([{ kind: 'free', startSec: 0, endSec: 1 }, { kind: 'free', startSec: 2, endSec: null }]), null, 'gap');
  assert.equal(broken([{ kind: 'free', startSec: 0, endSec: null }, { kind: 'free', startSec: 0, endSec: null }]), null, 'two open');
  assert.equal(broken([{ kind: 'workout', sessionId: 0, title: 'x', planSignature: '', startSec: 0, endSec: null }]), null);
  assert.equal(parseCheckpoint(JSON.stringify({ kind: 'tempo-ride', version: 1, savedAtMs: 1, recording: { ...rec, freeWatts: 7 } })), null);
});

test('a free ride is stored under its own key and its notice continues on the free-ride screen', () => {
  assert.match(rideStorageKey(3, null), /^[A-Za-z0-9_-]{1,120}$/);
  assert.notEqual(rideStorageKey(3, null), rideStorageKey(3, 41));
  const freeOnly = ride(startRecording(createFreeRideRecording(FTP), free, 0), free, 0, 3);
  const withWorkout = ride(startWorkoutSegment(freeOnly, free, threshold, second(3)), threshold.plan, 3, 9);
  assert.equal(storedRidePath(freeOnly), '/athlete/ride/free');
  assert.equal(storedRideSessionId(freeOnly), null);
  assert.equal(storedRideSessionId(withWorkout), 41);
  const stored = (recording: RideRecording) => ({ key: 'k', savedAtMs: 1, legacy: false, recording });
  // All free riding needs no server check; a ride with a workout follows that workout's status.
  assert.deepEqual(classifyStoredRides([stored(freeOnly), stored(withWorkout)], new Map([[41, 'completed']])).map(({ state }) => state), ['open', 'closed']);
});

test('the ride timeline charts every lap at the target that was held', () => {
  let rec = startRecording(createFreeRideRecording(FTP, { ergEnabled: true, freeWatts: 150 }), free, 0);
  rec = startWorkoutSegment(ride(rec, free, 0, 3), free, threshold, second(3));
  rec = ride(endWorkoutSegment(ride(rec, threshold.plan, 3, 6, 210), threshold.plan, second(6)), free, 6, 8, 100);
  const chart = rideTimelinePlan(rec, FTP);
  assert.deepEqual(chart.steps.map((step) => [step.startSec, step.durationSec, step.startWatts]), [[0, 3, 150], [3, 3, 200], [6, 2, null]]);
  assert.equal(chart.totalSec, 8);
  const buckets = rideTimelineBuckets(rec, 8);
  assert.equal(buckets.length, 8);
  assert.equal(buckets[4].power, 210);
});

test('going back after a workout keeps the ERG setting the rider had in its last block', () => {
  let rec = startRecording(createRecording(41, 'Threshold', threshold.plan), threshold.plan, 0);
  rec = ride(setErg(rec, false), threshold.plan, 0, 9);
  assert.equal(currentSegment(rec).kind, 'free');
  rec = previousStep(rec, threshold.plan, second(9));
  assert.equal(currentSegment(rec).kind, 'workout');
  assert.equal(rec.ergEnabled, false);

  let on = startRecording(createRecording(41, 'Threshold', threshold.plan), threshold.plan, 0);
  on = previousStep(ride(on, threshold.plan, 0, 9), threshold.plan, second(9));
  assert.equal(on.ergEnabled, true);
});

test('skipping the last block straight away leaves no zero-length lap', () => {
  let rec = startRecording(createRecording(41, 'Threshold', threshold.plan), threshold.plan, 0);
  // At 7 s the last block has just begun: its lap is still empty.
  rec = advanceStep(ride(rec, threshold.plan, 0, 7), threshold.plan, second(7));
  assert.equal(currentSegment(rec).kind, 'free');
  assert.ok(rec.laps.every((lap) => lap.endSec === null || lap.endSec > lap.startSec), JSON.stringify(rec.laps));
});

test('an older checkpoint saved while riding on after the plan resumes in free ride', () => {
  // Before segments, riding on after the last step kept the workout open with stepIndex past the end.
  const old = ride(startRecording(createRecording(7, 'Old ride', threshold.plan), threshold.plan, 0), threshold.plan, 0, 6);
  const legacy = {
    ...old, version: 1, stepIndex: 3, stepElapsedSec: 0,
    laps: [{ stepIndex: 0, startSec: 0, endSec: 4 }, { stepIndex: 3, startSec: 4, endSec: null }],
  } as Record<string, unknown>;
  delete legacy.segments;
  delete legacy.freeWatts;
  delete legacy.freeTrainerMode;
  delete legacy.freeGradePct;
  const upgraded = parseCheckpoint(JSON.stringify({ kind: 'tempo-ride', version: 1, savedAtMs: 1, recording: legacy }));
  assert.ok(upgraded);
  const rec = ride(upgraded.recording, threshold.plan, 6, 8);
  assert.deepEqual(rec.segments.map((segment) => [segment.kind, segment.startSec, segment.endSec]), [['workout', 0, 4], ['free', 4, null]]);
  assert.deepEqual(rec.laps.at(-1), { stepIndex: 0, startSec: 4, endSec: null, step: null });
  assert.equal(rec.ergEnabled, false);
  assert.deepEqual(rec.samples.slice(6).map((sample) => sample.tgt), [null, null]);
});

test('a checkpoint whose lap crosses a segment boundary is rejected', () => {
  let rec = startRecording(createFreeRideRecording(FTP), free, 0);
  rec = ride(startWorkoutSegment(ride(rec, free, 0, 2), free, threshold, second(2)), threshold.plan, 2, 4);
  assert.ok(parseCheckpoint(serializeCheckpoint(rec, 4000)));
  const merged = { ...rec, laps: [{ stepIndex: 0, startSec: 0, endSec: null }] };
  assert.equal(parseCheckpoint(serializeCheckpoint(merged, 4000)), null);
});

test('a ride continues only where it was opened: when that workout is gone, the notice offers saving instead', () => {
  // Started on workout 41, then rode workout 42 longer: it saves to 42 but continues on 41's page.
  let rec = startRecording(createRecording(41, 'Threshold', threshold.plan), threshold.plan, 0);
  rec = startWorkoutSegment(ride(rec, threshold.plan, 0, 2), threshold.plan, endurance, second(2));
  rec = ride(rec, endurance.plan, 2, 8);
  assert.equal(storedRideSessionId(rec), 42);
  assert.deepEqual(storedRideCheckIds(rec), [42, 41]);
  const stored = { key: 'k', savedAtMs: 1, legacy: false, recording: rec };
  assert.deepEqual(classifyStoredRides([stored], new Map([[41, 'completed'], [42, 'planned']])).map(({ state, resumable }) => [state, resumable]), [['open', false]]);
  assert.deepEqual(classifyStoredRides([stored], new Map([[41, 'planned'], [42, 'planned']])).map(({ state, resumable }) => [state, resumable]), [['open', true]]);
});

test('finishing a checkpoint preserves the ridden segments and their save target without a current plan', () => {
  const prior = ride(startRecording(createRecording(41, 'Threshold', threshold.plan), threshold.plan, 0), threshold.plan, 0, 4);
  const switched = startWorkoutSegment(prior, threshold.plan, endurance, second(4));
  const checkpoint = ride(switched, endurance.plan, 4, 10);
  const loaded = parseCheckpoint(serializeCheckpoint(checkpoint, second(10)));
  assert.ok(loaded);
  const finished = finishRideCheckpoint(loaded.recording, loaded.savedAtMs);

  assert.deepEqual(finished.samples, checkpoint.samples);
  assert.deepEqual(finished.segments.map(({ kind, startSec, endSec }) => [kind, startSec, endSec]), [
    ['workout', 0, 4], ['workout', 4, 10],
  ]);
  const lastLap = finished.laps.at(-1);
  assert.deepEqual(lastLap && { stepIndex: lastLap.stepIndex, startSec: lastLap.startSec, endSec: lastLap.endSec }, { stepIndex: 1, startSec: 8, endSec: 10 });
  assert.equal(toImportPayload(finished).plannedSessionId, 42);
  assert.equal(finishRideCheckpoint(finished, second(20)), finished);
});
