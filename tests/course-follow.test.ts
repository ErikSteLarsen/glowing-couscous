import test from 'node:test';
import assert from 'node:assert/strict';

import { SNAP_M, followRecorder, type RecorderPosition } from '../lib/ride/course-follow.ts';
import { createCourse, createRiderState, lakesideLoop, riderPhysics, step } from '../lib/ride/virtual-course.ts';

const climb = createCourse('Climb', [[0, 0], [50_000, 3_000], [100_000, 0]]);
/** The recorder's last whole second carried forward at its speed, as the view sees it. */
const carried = (recorder: { distanceM: number; speedMps: number }, frame: number) => recorder.distanceM + recorder.speedMps * ((frame % 60) / 60);
const riding = (distanceM: number, speedMps: number, powerWatts: number | null): RecorderPosition => ({ distanceM, speedMps, holding: false, paused: false, powerWatts, riderKg: 75, unpoweredSec: 0 });

test('the view never slides backwards while riding, even when power drops on a climb', () => {
  const state = createRiderState(1_000, 5);
  const recorder = createRiderState(1_000, 5);
  let last = state.distanceM;
  for (let frame = 0; frame < 60 * 20; frame++) {
    const watts = frame < 60 * 5 ? 300 : 0;
    if (frame % 60 === 0) step(recorder, watts, 1, climb, riderPhysics(75));
    followRecorder(state, riding(carried(recorder, frame), recorder.speedMps, watts), 1 / 60, climb);
    assert.ok(state.distanceM >= last, `moved back at frame ${frame}`);
    last = state.distanceM;
  }
});

test('speed changes smoothly frame to frame instead of in one-second steps', () => {
  const state = createRiderState(1_000, 3);
  let biggestJump = 0;
  for (let frame = 0; frame < 60 * 10; frame++) {
    const before = state.speedMps;
    followRecorder(state, riding(state.distanceM, state.speedMps, 400), 1 / 60, lakesideLoop);
    biggestJump = Math.max(biggestJump, Math.abs(state.speedMps - before));
  }
  assert.ok(biggestJump < 0.1, `largest per-frame speed change ${biggestJump} m/s`);
});

test('over a steady half hour the view stays with the recorder', () => {
  const state = createRiderState(0, 0);
  const recorder = createRiderState(0, 0);
  for (let second = 0; second < 1_800; second++) {
    step(recorder, 220, 1, lakesideLoop, riderPhysics(75));
    for (let frame = 0; frame < 60; frame++) followRecorder(state, riding(carried(recorder, frame), recorder.speedMps, 220), 1 / 60, lakesideLoop);
  }
  assert.ok(Math.abs(state.distanceM - recorder.distanceM) < 10, `view ${state.distanceM} m, recorder ${recorder.distanceM} m`);
});

test('a large gap snaps to the recorder; a small one closes within a few seconds', () => {
  const far = createRiderState(1_000, 8);
  followRecorder(far, riding(1_000 + SNAP_M + 5, 8, 200), 1 / 60, lakesideLoop);
  assert.equal(far.distanceM, 1_000 + SNAP_M + 5);

  const near = createRiderState(1_000, 9.4);
  const recorder = createRiderState(1_010, 9.4);
  for (let frame = 0; frame < 60 * 8; frame++) {
    if (frame % 60 === 0) step(recorder, 200, 1, lakesideLoop, riderPhysics(75));
    followRecorder(near, riding(carried(recorder, frame), recorder.speedMps, 200), 1 / 60, lakesideLoop);
  }
  const gap = carried(recorder, 60 * 8 - 1) - near.distanceM;
  assert.ok(Math.abs(gap) < 3, `gap ${gap} m`);
});

test('the view brakes with the recorder and stands still where it stopped', () => {
  const state = createRiderState(1_000, 9);
  const recorder = createRiderState(1_000, 9);
  for (let frame = 0; frame < 60 * 15; frame++) {
    const unpoweredSec = Math.floor(frame / 60) + 1;
    if (frame % 60 === 0) step(recorder, 0, 1, lakesideLoop, riderPhysics(75), unpoweredSec);
    followRecorder(state, { ...riding(carried(recorder, frame), recorder.speedMps, 0), unpoweredSec }, 1 / 60, lakesideLoop);
  }
  assert.equal(recorder.speedMps, 0);
  assert.ok(state.speedMps < 0.05, `view still at ${state.speedMps} m/s`);
  assert.ok(Math.abs(state.distanceM - recorder.distanceM) < 3, `view ${state.distanceM} m, recorder ${recorder.distanceM} m`);
});

test('paused holds the recorder position at zero speed; without power the recorder speed carries the rider', () => {
  const paused = createRiderState(500, 9);
  followRecorder(paused, { ...riding(480, 9, 200), holding: true, paused: true }, 1 / 60, lakesideLoop);
  assert.deepEqual(paused, { distanceM: 480, speedMps: 0 });

  const trainerOnly = createRiderState(500, 0);
  followRecorder(trainerOnly, riding(505, 7.5, null), 1 / 60, lakesideLoop);
  assert.deepEqual(trainerOnly, { distanceM: 505, speedMps: 7.5 });

  const hidden = createRiderState(500, 9);
  followRecorder(hidden, riding(510, 9, 200), 0, lakesideLoop);
  assert.deepEqual(hidden, { distanceM: 510, speedMps: 9 });
});
