import test from 'node:test';
import assert from 'node:assert/strict';

import { GEARS, cadenceInGear, createRiderPose, positionFor, updateRiderPose, type PoseInput } from '../lib/ride/rider-pose.ts';

const kmh = (value: number) => value / 3.6;
const rider = (speedKmh: number, gradient: number, powerWatts: number): PoseInput => ({ speedMps: kmh(speedKmh), gradient, powerWatts, riderKg: 75 });

/** Holds one situation for `seconds` at 60 frames a second. */
function hold(input: PoseInput, seconds: number, pose = createRiderPose()) {
  for (let i = 0; i < seconds * 60; i++) updateRiderPose(pose, input, 1 / 60);
  return pose;
}

test('positions follow actual speed, gradient and power', () => {
  assert.equal(positionFor(rider(34, 0, 210)), 'hoods', 'tempo on the flat');
  assert.equal(positionFor(rider(41, 0, 320)), 'drops', 'fast on the flat');
  assert.equal(positionFor(rider(55, -0.05, 0)), 'tuck', 'freewheeling a fast descent');
  assert.equal(positionFor(rider(30, -0.05, 0)), 'hoods', 'freewheeling, not yet fast');
  assert.equal(positionFor(rider(20, 0, 90)), 'tops', 'easy spin, sitting up');
  assert.equal(positionFor(rider(15, 0.06, 260)), 'climbing', 'seated climb');
  assert.equal(positionFor(rider(15, 0.06, 360)), 'standing', 'hard on a steep climb');
  assert.equal(positionFor(rider(15, 0.06, 330), 250), 'standing', 'a surge on a climb');
  assert.equal(positionFor(rider(45, 0, 800)), 'sprint', 'a sprint');
  assert.equal(positionFor(rider(6, 0, 300)), 'standing', 'pulling away');
  assert.equal(positionFor(rider(32, 0.045, 300)), 'hoods', 'a fast drag is not a climb');
});

test('a new position settles after a moment instead of flickering', () => {
  const pose = hold(rider(34, 0, 210), 2);
  assert.equal(pose.position, 'hoods');
  updateRiderPose(pose, rider(41, 0, 320), 0.2);
  assert.equal(pose.position, 'hoods', 'not yet');
  updateRiderPose(pose, rider(34, 0, 210), 0.2);
  updateRiderPose(pose, rider(41, 0, 320), 0.3);
  assert.equal(pose.position, 'hoods', 'a blip resets the wait');
  hold(rider(41, 0, 320), 1, pose);
  assert.equal(pose.position, 'drops');
});

test('the gears are a 50/34 chainset with an 11–34 cassette, in rising order', () => {
  assert.deepEqual([GEARS[0].chainring, GEARS[0].cog], [34, 34]);
  assert.deepEqual([GEARS.at(-1)?.chainring, GEARS.at(-1)?.cog], [50, 11]);
  for (let i = 1; i < GEARS.length; i++) assert.ok(GEARS[i].ratio > GEARS[i - 1].ratio);
});

test('virtual gears hold a realistic cadence on the flat, on a climb and out of the saddle', () => {
  for (const [input, low, high] of [
    [rider(34, 0, 210), 78, 100],
    [rider(12, 0.06, 230), 78, 100],
    [rider(25, 0, 150), 78, 100],
    [rider(14, 0.07, 400), 60, 84],
  ] as const) {
    const pose = hold(input, 6);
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
