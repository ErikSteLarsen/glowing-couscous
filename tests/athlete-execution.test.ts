import test from 'node:test';
import assert from 'node:assert/strict';

import {
  advanceExecution,
  createExecutionState,
  createExecutionSteps,
  decodeExecutionProgress,
  executionElapsedSeconds,
  getExecutionTimerRemainingMs,
  idleExecutionTimer,
  isExecutionComplete,
  pauseExecutionTimer,
  previousExecution,
  remainingExecutionSeconds,
  restartExecution,
  serializeExecutionProgress,
  settleExecution,
  startExecutionBlock,
  startExecutionTimer,
  type ExecutionTimer,
} from '../lib/athlete-execution.ts';
import { createSessionEditorBlock, createEmptySessionEditorDraft, deriveSessionEditorMetrics } from '../lib/session-editor.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { createRidePlan, planSignature } from '../lib/ride/ride-plan.ts';

test('execution starts at the first block with no completed blocks', () => {
  assert.deepEqual(createExecutionState(3), { currentIndex: 0, completed: [false, false, false], skipped: [false, false, false] });
  assert.deepEqual(createExecutionState(0), { currentIndex: 0, completed: [], skipped: [] });
});

test('advance completes one block and stops at the final boundary', () => {
  const first = advanceExecution(createExecutionState(2));
  assert.deepEqual(first, { currentIndex: 1, completed: [true, false], skipped: [false, false] });
  assert.deepEqual(advanceExecution(first), { currentIndex: 1, completed: [true, true], skipped: [false, false] });
  assert.equal(isExecutionComplete(advanceExecution(first)), true);
});

test('previous rewinds the previous block and clears progress after it', () => {
  const state = advanceExecution(createExecutionState(3));
  assert.deepEqual(previousExecution(state), { currentIndex: 0, completed: [false, false, false], skipped: [false, false, false] });
  assert.deepEqual(previousExecution(previousExecution(state)), { currentIndex: 0, completed: [false, false, false], skipped: [false, false, false] });
});

test('restart clears progress without changing the previous state', () => {
  const state = advanceExecution(createExecutionState(2));
  assert.deepEqual(restartExecution(state), { currentIndex: 0, completed: [false, false], skipped: [false, false] });
  assert.deepEqual(state, { currentIndex: 1, completed: [true, false], skipped: [false, false] });
});

test('remaining time excludes handled blocks', () => {
  const state = advanceExecution(createExecutionState(3));
  assert.equal(remainingExecutionSeconds(state, 20, [60, 90, 120]), 140);
  const skipped = { currentIndex: 2, completed: [true, false, false], skipped: [false, true, false] };
  assert.equal(remainingExecutionSeconds(skipped, 120, [60, 90, 120]), 120);
});

test('saved live progress resumes only for the same ordered workout steps', () => {
  const blocks = [
    createSessionEditorBlock({ clientId: 'warmup', kind: 'warmup', zone: 1, durationSec: 600 }),
    createSessionEditorBlock({ clientId: 'work', kind: 'work', zone: 4, durationSec: 300, reps: 2 }),
  ];
  const steps = createExecutionSteps(blocks, 'BIKING');
  const halfway = advanceExecution(createExecutionState(steps.length));
  const saved = serializeExecutionProgress(steps, halfway);

  assert.deepEqual(decodeExecutionProgress(saved, steps).state, halfway, 'returning to the workout resumes completed markers and current step');
  assert.equal(decodeExecutionProgress(saved, createExecutionSteps(blocks.slice(0, 1), 'BIKING')).state, null, 'removed executable steps invalidate old progress');
  assert.equal(decodeExecutionProgress(saved, createExecutionSteps([...blocks].reverse(), 'BIKING')).state, null, 'reordered executable steps invalidate old progress');
  const changedWorkout = createExecutionSteps(blocks.map((block) => block.clientId === 'warmup' ? { ...block, durationSec: 660 } : block), 'BIKING');
  assert.equal(decodeExecutionProgress(saved, changedWorkout).state, null, 'changed prescriptions invalidate old progress');
  assert.deepEqual(decodeExecutionProgress('{not json', steps), { state: null, timer: idleExecutionTimer }, 'corrupt browser data starts a fresh stepper');
  assert.deepEqual(restartExecution(halfway), createExecutionState(steps.length), 'explicit restart clears all guidance progress');
});

test('timed steps use timestamps for start, pause, resume, and expiration', () => {
  const steps = [
    { id: 'interval:0', label: 'Work', durationSec: 5, targetLabel: null, prescribedTarget: null, note: '' },
    { id: 'interval:1', label: 'Work', durationSec: 5, targetLabel: null, prescribedTarget: null, note: '' },
  ];
  const state = createExecutionState(steps.length);
  const started = startExecutionTimer(idleExecutionTimer, steps[0].durationSec, 10_000);
  assert.equal(getExecutionTimerRemainingMs(started, 5, 12_000), 3_000);

  const paused = pauseExecutionTimer(started, 12_000);
  assert.deepEqual(paused, { kind: 'paused', remainingMs: 3_000, durationSec: 5 });
  assert.equal(getExecutionTimerRemainingMs(paused, 5, 50_000), 3_000, 'a paused timer does not lose time while away');
  const resumed = startExecutionTimer(paused, 5, 50_000);
  assert.equal(getExecutionTimerRemainingMs(resumed, 5, 52_999), 1);
  assert.equal(getExecutionTimerRemainingMs(resumed, 5, 53_000), 0);
  assert.deepEqual(state.completed, [false, false], 'timer expiry alone does not mark work complete');
  assert.deepEqual(pauseExecutionTimer(resumed, 53_000), { kind: 'elapsed', durationSec: 5 }, 'pausing at the deadline resolves to elapsed');
  assert.deepEqual(startExecutionTimer(idleExecutionTimer, 0, 10_000), idleExecutionTimer, 'untimed steps cannot start a countdown');

  const persisted = serializeExecutionProgress(steps, state, resumed);
  const restored = decodeExecutionProgress(persisted, steps).timer;
  assert.deepEqual(restored, resumed, 'reload resumes from the stored deadline instead of an accumulated tick count');
  assert.deepEqual(pauseExecutionTimer(restored, 53_000), { kind: 'elapsed', durationSec: 5 }, 'time away still counts for an active countdown');
  const afterManualAdvance = advanceExecution(state);
  assert.deepEqual(decodeExecutionProgress(serializeExecutionProgress(steps, afterManualAdvance), steps).timer, idleExecutionTimer, 'manual step changes reset the timer');
  const completedStep = serializeExecutionProgress(steps, { ...state, completed: [true, false] }, resumed);
  assert.deepEqual(decodeExecutionProgress(completedStep, steps).timer, idleExecutionTimer, 'completed steps do not restore an active timer');
});


test('live steps follow repeated, non-skipped workout content with unique ordered identities', () => {
  const blocks = [
    createSessionEditorBlock({ clientId: 'warmup', kind: 'warmup', zone: 1, durationSec: 600 }),
    createSessionEditorBlock({ clientId: 'interval', kind: 'work', zone: 4, durationSec: 300, reps: 4, note: 'Hold steady' }),
    createSessionEditorBlock({ clientId: 'omitted', kind: 'recovery', zone: 1, durationSec: 90, reps: 2, skipped: true }),
    createSessionEditorBlock({ clientId: 'cooldown', kind: 'cooldown', zone: 1, durationSec: 300 }),
  ];
  const steps = createExecutionSteps(blocks, 'BIKING');
  assert.deepEqual(steps.map((step) => step.id), ['warmup:0', 'interval:0', 'interval:1', 'interval:2', 'interval:3', 'cooldown:0']);
  assert.match(steps[1].label, /Rep 1 of 4/);
  assert.match(steps[4].label, /Rep 4 of 4/);
  assert.equal(steps[3].note, 'Hold steady');
  assert.equal(steps.reduce((sum, step) => sum + step.durationSec, 0), 2100);
  assert.equal(steps.reduce((sum, step) => sum + step.durationSec, 0), deriveSessionEditorMetrics({ ...createEmptySessionEditorDraft(), blocks }).durationSec);
  assert.equal(blocks[1].reps, 4, 'the prescription is unchanged');
  assert.deepEqual(createExecutionSteps(blocks.map((block) => ({ ...block, skipped: true })), 'BIKING'), []);
});

test('Live and Ride serialize the same ordered IDs and durations for executable blocks', () => {
  const blocks = [
    createSessionEditorBlock({ clientId: 'warmup', kind: 'warmup', durationSec: 60 }),
    createSessionEditorBlock({ clientId: 'interval', durationSec: 30, reps: 2 }),
    createSessionEditorBlock({ clientId: 'omitted', kind: 'recovery', durationSec: 15, reps: 3, skipped: true }),
    { ...createSessionEditorBlock({ clientId: 'open' }), durationSec: 0 },
  ];
  const live = createExecutionSteps(blocks, 'BIKING');
  const ride = createRidePlan(blocks);
  const ids = ['warmup:0', 'interval:0', 'interval:1', 'open:0'];
  const signature = '[["warmup:0",60],["interval:0",30],["interval:1",30],["open:0",0]]';

  assert.deepEqual(live.map((step) => step.id), ids);
  assert.deepEqual(ride.steps.map((step) => step.id), ids);
  assert.equal(JSON.parse(serializeExecutionProgress(live, createExecutionState(live.length))).steps, signature);
  assert.equal(planSignature(ride), signature);
});

test('Live signs prescribed durations and Ride signs rounded, nonnegative durations', () => {
  const blocks = [
    { ...createSessionEditorBlock({ clientId: 'fractional' }), durationSec: 10.5 },
    { ...createSessionEditorBlock({ clientId: 'negative' }), durationSec: -1 },
  ];
  const live = createExecutionSteps(blocks, 'BIKING');

  assert.equal(JSON.parse(serializeExecutionProgress(live, createExecutionState(live.length))).steps, '[["fractional:0",10.5],["negative:0",-1]]');
  assert.equal(planSignature(createRidePlan(blocks)), '[["fractional:0",11],["negative:0",0]]');
});

test('live targets preserve relative decimal prescriptions and optionally resolve a personal reference', () => {
  const blocks = [createSessionEditorBlock({
    clientId: 'work', durationSec: 300,
    target: { metric: 'power', mode: 'relative', reference: 'ftp', low: 90.5, high: 100 },
  })];
  const [withoutFtp] = createExecutionSteps(blocks, 'BIKING');
  assert.equal(withoutFtp.timerTarget, '90.5-100% FTP');
  assert.equal(withoutFtp.targetLabel, '90.5-100% FTP');
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 250;
  const [step] = createExecutionSteps(blocks, 'BIKING', profile);
  assert.equal(step.timerTarget, '226–250\u00A0W');
  assert.equal(step.targetLabel, '90.5-100% FTP\u00A0– 226-250\u00A0W');
  assert.equal(blocks[0].target?.low, 90.5);
});

test('live heart-rate previews use the session sport and never borrow another threshold', () => {
  const blocks = [createSessionEditorBlock({ target: { metric: 'hr', mode: 'relative', reference: 'threshold-hr', low: 90, high: 100 } })];
  const profile = createEmptyPerformanceProfile();
  profile.cycling.thresholdHrBpm = 170;
  profile.running.thresholdHrBpm = 180;
  profile.swimming.thresholdHrBpm = 160;
  assert.equal(createExecutionSteps(blocks, 'RUNNING', profile)[0].targetLabel, '90-100% threshold HR\u00A0– 162-180\u00A0bpm');
  assert.equal(createExecutionSteps(blocks, 'BIKING', profile)[0].targetLabel, '90-100% threshold HR\u00A0– 153-170\u00A0bpm');
  assert.equal(createExecutionSteps(blocks, 'SWIMMING', profile)[0].targetLabel, '90-100% threshold HR\u00A0– 144-160\u00A0bpm');
  profile.running.thresholdHrBpm = null;
  assert.equal(createExecutionSteps(blocks, 'RUNNING', profile)[0].targetLabel, '90-100% threshold HR');
});

test('execution steps keep the bare prescription so a rider without FTP can still ride to %FTP', () => {
  const blocks = [
    createSessionEditorBlock({ clientId: 'work', durationSec: 300, target: { metric: 'power', mode: 'relative', reference: 'ftp', low: 75, high: 75 } }),
    createSessionEditorBlock({ clientId: 'easy', durationSec: 300 }),
  ];
  const [work, easy] = createExecutionSteps(blocks, 'BIKING');
  assert.equal(work.prescribedTarget, '75% FTP');
  assert.equal(easy.prescribedTarget, null);
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 200;
  assert.equal(createExecutionSteps(blocks, 'BIKING', profile)[0].prescribedTarget, '75% FTP');
});

const timedSteps = [
  { id: 'effort:0', label: 'Effort', durationSec: 180, targetLabel: null, prescribedTarget: null, note: '' },
  { id: 'recovery:0', label: 'Recovery', durationSec: 120, targetLabel: null, prescribedTarget: null, note: '' },
  { id: 'open:0', label: 'Drills', durationSec: 0, targetLabel: null, prescribedTarget: null, note: '' },
  { id: 'cooldown:0', label: 'Cool-down', durationSec: 60, targetLabel: null, prescribedTarget: null, note: '' },
];

test('a v1 checkpoint without skipped markers restores progress with an idle timer', () => {
  const saved = JSON.stringify({
    version: 1,
    steps: '[["effort:0",180],["recovery:0",120],["open:0",0],["cooldown:0",60]]',
    state: { currentIndex: 1, completed: [true, false, false, false] },
  });
  assert.deepEqual(decodeExecutionProgress(saved, timedSteps), {
    state: { currentIndex: 1, completed: [true, false, false, false], skipped: [false, false, false, false] },
    timer: idleExecutionTimer,
  });
});

test('a v2 checkpoint with an invalid timer still restores its progress', () => {
  const state = { currentIndex: 2, completed: [true, false, false, false], skipped: [false, true, false, false] };
  const saved = serializeExecutionProgress(timedSteps, state, { kind: 'running', endsAt: 99_000, durationSec: 180 });
  assert.deepEqual(decodeExecutionProgress(saved, timedSteps), { state, timer: idleExecutionTimer });
});

test('Live can restore a v2 timer for the first step when saved progress is invalid', () => {
  const timer: ExecutionTimer = { kind: 'paused', remainingMs: 57_000, durationSec: 180 };
  const state = { ...createExecutionState(timedSteps.length), currentIndex: 99 };
  const saved = serializeExecutionProgress(timedSteps, state, timer);
  assert.deepEqual(decodeExecutionProgress(saved, timedSteps), { state: null, timer });
});

test('a running block timer moves straight into the next block when time runs out', () => {
  const start = 1_000_000;
  const state = createExecutionState(timedSteps.length);
  const timer = startExecutionBlock(timedSteps[0], start);
  assert.deepEqual(settleExecution(timedSteps, state, timer, start + 179_000), { state, timer });

  const settled = settleExecution(timedSteps, state, timer, start + 181_000);
  assert.equal(settled.state.currentIndex, 1);
  assert.equal(settled.state.completed[0], true);
  // The recovery starts when the effort ended, not when the page noticed.
  assert.deepEqual(settled.timer, { kind: 'running', endsAt: start + 300_000, durationSec: 120 });
  assert.equal(executionElapsedSeconds(timedSteps, settled.state, 119), 181);
});

test('time away from the page is caught up, an untimed block waits, and the last block ends the workout', () => {
  const start = 2_000_000;
  const away = settleExecution(timedSteps, createExecutionState(timedSteps.length), startExecutionBlock(timedSteps[0], start), start + 10 * 60_000);
  assert.equal(away.state.currentIndex, 2);
  assert.deepEqual(away.timer, { kind: 'open', durationSec: 0 });
  assert.deepEqual(settleExecution(timedSteps, away.state, away.timer, start + 60 * 60_000), away);

  const last = advanceExecution(away.state);
  const finished = settleExecution(timedSteps, last, startExecutionBlock(timedSteps[3], start), start + 61_000);
  assert.equal(isExecutionComplete(finished.state), true);
  assert.deepEqual(finished.timer, idleExecutionTimer);
});

test('a paused or open block timer survives a reload', () => {
  const state = { ...createExecutionState(timedSteps.length), currentIndex: 2 };
  const open = serializeExecutionProgress(timedSteps, state, { kind: 'open', durationSec: 0 });
  assert.deepEqual(decodeExecutionProgress(open, timedSteps).timer, { kind: 'open', durationSec: 0 });
  const timedState = { ...state, currentIndex: 0 };
  const timed = serializeExecutionProgress(timedSteps, timedState, { kind: 'open', durationSec: 0 });
  assert.deepEqual(decodeExecutionProgress(timed, timedSteps).timer, idleExecutionTimer);
});

test('blocks show Olympiatoppen heart-rate ranges from the maximum heart rate', () => {
  const profile = { ...createEmptyPerformanceProfile(), heartRateMaxBpm: 190 };
  const zoneOnly = createSessionEditorBlock({ kind: 'work', zone: 2, durationSec: 600, target: null });
  const olt = createSessionEditorBlock({ kind: 'work', zone: 5, durationSec: 180, target: { metric: 'hr', mode: 'relative', reference: 'max-hr', low: 92, high: 100 } });
  const [easy, hard] = createExecutionSteps([zoneOnly, olt], 'RUNNING', profile);
  assert.equal(easy.targetLabel, 'I-2\u00A0– 137–155 bpm');
  assert.equal(hard.targetLabel, 'I-5\u00A0– 175-190\u00A0bpm');
  assert.equal(easy.timerTarget, '137–155 bpm');
  assert.equal(hard.timerTarget, '175–190\u00A0bpm');
  assert.equal(createExecutionSteps([zoneOnly], 'RUNNING', createEmptyPerformanceProfile())[0].targetLabel, null);
});

test('a ride step resolves heart-rate and power targets from the profile and names what is missing', () => {
  const blocks = [
    createSessionEditorBlock({ clientId: 'easy', kind: 'work', zone: 2, durationSec: 600, target: { metric: 'hr', mode: 'relative', reference: 'max-hr', low: 72, high: 82 } }),
    createSessionEditorBlock({ clientId: 'tempo', kind: 'work', zone: 3, durationSec: 300, target: { metric: 'power', mode: 'relative', reference: 'ftp', low: 80, high: 90 } }),
  ];
  const profile = createEmptyPerformanceProfile();
  profile.heartRateMaxBpm = 190;
  const [easy, tempo] = createExecutionSteps(blocks, 'BIKING', profile);
  assert.deepEqual(easy.resolvedTarget, { value: '137–155', unit: 'bpm' });
  assert.equal(easy.missingReference, null);
  assert.equal(tempo.resolvedTarget, null);
  assert.equal(tempo.missingReference, 'ftp', 'a %FTP target without FTP asks for FTP');

  const [unresolvedEasy] = createExecutionSteps(blocks, 'BIKING', createEmptyPerformanceProfile());
  assert.equal(unresolvedEasy.resolvedTarget, null);
  assert.equal(unresolvedEasy.missingReference, 'max-hr', 'a %HRmax target without max HR never asks for FTP');
});
