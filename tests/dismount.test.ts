import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceStop, departureDistance, riding, stopTiming } from '../lib/ride/dismount.ts';

function run(seconds: number, speed = 0, watts = 0, paused = false, state = riding) {
  for (let i = 0; i < seconds * 60; i++) state = advanceStop(state, speed, watts, paused, 1 / 60);
  return state;
}

test('coasting, brief stops and powered starts stay mounted', () => {
  assert.equal(run(10, 3).seconds, 0);
  assert.deepEqual(run(10, 0, 1), riding);
  assert.equal(run(2.9).seconds, 0);
  assert.ok(run(3.2).seconds > 0);
});

test('a brief dip restarts the wait, and braking time counts toward it', () => {
  const dip = run(1 / 60, 0, 120, false, run(2.9));
  assert.equal(run(2.9, 0, 0, false, dip).seconds, 0);
  const braked = run(5, 6);
  assert.equal(run(0.7, 0, 0, false, braked).seconds, 0);
  assert.ok(run(1, 0, 0, false, braked).seconds > 0);
});

test('pause overrides stale telemetry and motion resumes from idle', () => {
  const idle = run(14, 8, 200, true);
  assert.equal(idle.seconds, stopTiming.idle);
  assert.equal(run(12, 1, 0, false, idle).seconds, 0);
});

test('power reverses each phase without jumping', () => {
  for (const t of [2.3, 3.5, 4.4, 6, 8, 14]) {
    const before = run(t);
    const after = run(1 / 60, 0, 1, false, before);
    assert.ok(Math.abs(after.seconds - before.seconds) <= 1.25 / 60);
    assert.deepEqual(run(12, 0, 1, false, after), riding);
  }
});

test('only a parked bike takes the forward route and keeps it through a hesitation', () => {
  const partial = run(5);
  assert.equal(run(0.1, 0, 200, false, partial).returning, false);
  const returning = run(2, 0, 200, false, run(14));
  assert.equal(returning.returning, true);
  assert.equal(run(0.3, 0, 0, false, returning).returning, true);
});

test('the return advances from the post and the first downstroke starts before clipping in', () => {
  const road = stopTiming.walk;
  assert.equal(departureDistance(stopTiming.park), 0);
  assert.ok(departureDistance(0.55) > departureDistance(road));
  for (let t = stopTiming.park; t > 0.01; t -= 0.01) {
    const progress = departureDistance(t - 0.01) - departureDistance(t);
    assert.ok(progress >= 0 && progress < 0.025);
  }
});

test('a power drop during the crossing brakes the mount in place and can resume', () => {
  const crossing = run(7.9, 0, 200, false, run(14));
  assert.ok(crossing.seconds > 2 && crossing.seconds < 2.6);
  const stopped = run(0.25, 0, 0, false, crossing);
  assert.ok(stopped.returning && stopped.rate > 0);
  assert.ok(Math.abs(stopped.seconds - crossing.seconds) < 0.15);
  assert.deepEqual(run(4, 0, 200, false, stopped), riding);
});
