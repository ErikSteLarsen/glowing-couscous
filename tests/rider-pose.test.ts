import test from 'node:test';
import assert from 'node:assert/strict';

import { GEARS, cadenceInGear, createRiderPose, positionFor, updateRiderPose, type PoseInput } from '../lib/ride/rider-pose.ts';
import { createCourse, createRiderState, gradientAt, riderPhysics, step } from '../lib/ride/virtual-course.ts';

const kmh = (value: number) => value / 3.6;
const rider = (speedKmh: number, gradient: number, powerWatts: number): PoseInput => ({ speedMps: kmh(speedKmh), gradient, powerWatts, riderKg: 75 });

/** Holds one situation for `seconds` at 60 frames a second. */
function hold(input: PoseInput, seconds: number, pose = createRiderPose()) {
  for (let i = 0; i < seconds * 60; i++) updateRiderPose(pose, input, 1 / 60);
  return pose;
}

test('positions follow actual speed, gradient and power', () => {
  assert.equal(positionFor(rider(23, 0, 210)), 'hoods', 'tempo on the flat');
  assert.equal(positionFor(rider(41, 0, 320)), 'drops', 'fast on the flat');
  assert.equal(positionFor(rider(55, -0.05, 0)), 'tuck', 'freewheeling a fast descent');
  assert.equal(positionFor(rider(30, -0.05, 0)), 'hoods', 'freewheeling, not yet fast');
  assert.equal(positionFor(rider(20, 0, 90)), 'tops', 'easy spin, sitting up');
  assert.equal(positionFor(rider(15, 0.06, 260)), 'climbing', 'seated climb');
  assert.equal(positionFor(rider(15, 0.06, 360)), 'standing', 'hard on a steep climb');
  assert.equal(positionFor(rider(15, 0.06, 330), 250), 'standing', 'a surge on a climb');
  assert.equal(positionFor(rider(45, 0, 800)), 'sprint', 'a sprint');
  assert.equal(positionFor(rider(6, 0, 300)), 'standing', 'pulling away');
  assert.equal(positionFor(rider(32, 0.045, 300)), 'drops', 'a fast drag is not a climb');
});

test('position thresholds: edges and look-alikes', () => {
  assert.equal(positionFor(rider(55, 0, 0)), 'hoods', 'freewheeling fast on the flat is not a tuck');
  assert.equal(positionFor(rider(24.99, 0, 300)), 'hoods');
  assert.equal(positionFor(rider(25, 0, 300)), 'drops');
  assert.equal(positionFor(rider(25, 0, 0)), 'hoods');
  assert.equal(positionFor(rider(25, 0.045, 300)), 'climbing');
  assert.equal(positionFor(rider(25, 0.06, 400)), 'standing');
  assert.equal(positionFor(rider(25, 0, 800)), 'sprint');
  assert.equal(positionFor(rider(50, -0.06, 250)), 'drops', 'pedalling down a descent stays on the drops');
  assert.equal(positionFor(rider(15, 0.045, 330)), 'climbing', 'under 5 % a hard effort stays seated');
  assert.equal(positionFor(rider(10, 0.1, 240)), 'climbing', 'a slow, steady steep climb stays seated');
  assert.equal(positionFor(rider(9, 0.08, 240)), 'climbing');
  assert.equal(positionFor(rider(2, 0.08, 300)), 'standing', 'getting going on a steep climb');
  assert.equal(positionFor(rider(0, 0, 300)), 'standing', 'pulling away from a standstill');
  assert.equal(positionFor(rider(0, 0, 100)), 'tops', 'an easy start stays seated');
  assert.equal(positionFor(rider(15, 0.06, 240), null), 'climbing', 'no average yet: no surge');
  assert.equal(positionFor(rider(15, 0.06, 200), 100), 'climbing', 'a surge under 3 W/kg stays seated');
  assert.equal(positionFor(rider(45, 0, 8.9 * 75)), 'drops');
  assert.equal(positionFor(rider(45, 0, 9.1 * 75)), 'sprint');
});

test('a new position settles after a moment instead of flickering', () => {
  const pose = hold(rider(23, 0, 210), 2);
  assert.equal(pose.position, 'hoods');
  updateRiderPose(pose, rider(41, 0, 320), 0.2);
  assert.equal(pose.position, 'hoods', 'not yet');
  updateRiderPose(pose, rider(23, 0, 210), 0.2);
  updateRiderPose(pose, rider(41, 0, 320), 0.3);
  assert.equal(pose.position, 'hoods', 'a blip resets the wait');
  hold(rider(41, 0, 320), 1, pose);
  assert.equal(pose.position, 'drops');
});

test('switching back and forth faster than the settle time never changes position', () => {
  const pose = hold(rider(15, 0.06, 260), 4);
  assert.equal(pose.position, 'climbing');
  for (let i = 0; i < 25; i++) hold(i % 2 ? rider(15, 0.06, 260) : rider(15, 0.06, 400), 0.2, pose);
  assert.equal(pose.position, 'climbing');
  hold(rider(15, 0.06, 400), 0.35, pose);
  assert.equal(pose.position, 'standing', 'standing up takes only 0.3 s');
});

test('sustained pedalling enters the drops at 25 km/h and stays there through small dips', () => {
  const pose = hold(rider(24.9, 0, 300), 3);
  assert.equal(pose.position, 'hoods');
  hold(rider(25, 0, 300), 1, pose);
  assert.equal(pose.position, 'drops');
  hold(rider(24.5, 0, 300), 2, pose);
  assert.equal(pose.position, 'drops');
  hold(rider(23.9, 0, 300), 1, pose);
  assert.equal(pose.position, 'hoods');
});

test('coasting releases the drops even at the speed threshold', () => {
  const pose = hold(rider(30, 0, 300), 2);
  assert.equal(pose.position, 'drops');
  hold(rider(25, 0, 0), 2, pose);
  assert.equal(pose.position, 'hoods');
});

test('the gears are a 50/34 chainset with an 11–34 cassette, in rising order', () => {
  assert.deepEqual([GEARS[0].chainring, GEARS[0].cog], [34, 34]);
  assert.deepEqual([GEARS.at(-1)?.chainring, GEARS.at(-1)?.cog], [50, 11]);
  for (let i = 1; i < GEARS.length; i++) assert.ok(GEARS[i].ratio > GEARS[i - 1].ratio);
});

test('accelerating from rest shifts up one gear at a time and keeps cadence realistic', () => {
  const flat = createCourse('Flat', [[0, 0], [50_000, 0], [100_000, 0]]);
  const state = createRiderState(1_000, 0);
  const pose = createRiderPose();
  let lastGear = -1;
  let lastShiftAt = -Infinity;
  for (let frame = 0; frame < 60 * 60; frame++) {
    const watts = frame < 60 * 20 ? 600 : 350;
    step(state, watts, 1 / 60, flat, riderPhysics(75));
    updateRiderPose(pose, { speedMps: state.speedMps, gradient: gradientAt(state.distanceM, flat), powerWatts: watts, riderKg: 75 }, 1 / 60);
    if (lastGear >= 0 && pose.gear !== lastGear) {
      assert.equal(pose.gear, lastGear + 1, 'only shifts up while speeding up');
      assert.ok(frame - lastShiftAt >= 0.35 * 60 - 1, 'one shift at a time');
      lastShiftAt = frame;
    }
    lastGear = pose.gear;
    assert.ok(pose.cadenceRpm <= 125);
    if (frame > 60 * 25) assert.ok(pose.cadenceRpm >= 78 && pose.cadenceRpm <= 100, `${pose.cadenceRpm} rpm at ${state.speedMps * 3.6} km/h`);
  }
});

test('virtual gears hold a realistic cadence on the flat, on a climb and out of the saddle', () => {
  for (const [input, position, low, high] of [
    [rider(23, 0, 210), 'hoods', 78, 100],
    [rider(12, 0.06, 230), 'climbing', 78, 100],
    [rider(22, 0, 90), 'tops', 78, 100],
    [rider(14, 0.07, 400), 'standing', 60, 84],
  ] as const) {
    const pose = hold(input, 6);
    assert.equal(pose.position, position);
    assert.ok(pose.cadenceRpm >= low && pose.cadenceRpm <= high, `${pose.cadenceRpm} rpm at ${input.speedMps * 3.6} km/h, ${pose.position}`);
    assert.ok(Math.abs(cadenceInGear(input.speedMps, GEARS[pose.gear]) - pose.cadenceRpm) < 3);
  }
});

test('shifting takes a moment, one gear at a time', () => {
  const pose = hold(rider(20, 0, 150), 4);
  const before = pose.gear;
  updateRiderPose(pose, rider(45, 0, 400), 1 / 60);
  assert.equal(pose.gear, before + 1);
  updateRiderPose(pose, rider(45, 0, 400), 0.1);
  assert.equal(pose.gear, before + 1, 'still finishing the last shift');
});

test('freewheeling stops the pedals and holds the gear', () => {
  const pose = hold(rider(36, 0, 220), 4);
  const gear = pose.gear;
  hold(rider(55, -0.05, 0), 3, pose);
  assert.equal(pose.cadenceRpm, 0);
  assert.equal(pose.gear, gear);
  assert.equal(pose.position, 'tuck');
});

test('a sprint spins high in the big ring', () => {
  const pose = hold(rider(45, 0, 800), 4);
  assert.equal(pose.position, 'sprint');
  assert.ok(pose.cadenceRpm >= 90 && pose.cadenceRpm <= 118, `${pose.cadenceRpm} rpm`);
  assert.equal(GEARS[pose.gear].chainring, 50);
});

test('odd inputs keep cadence finite and never negative', () => {
  const pose = hold(rider(30, 0, 200), 2);
  updateRiderPose(pose, { ...rider(30, 0, Number.NaN) }, Number.NaN);
  updateRiderPose(pose, { ...rider(30, 0, -50) }, -1);
  assert.ok(Number.isFinite(pose.cadenceRpm) && pose.cadenceRpm >= 0);
});
