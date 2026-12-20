import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceStop, riding, stopTiming } from '../lib/ride/dismount.ts';

function run(seconds: number, speed = 0, watts = 0, paused = false, state = riding) {
  for (let i = 0; i < seconds * 60; i++) state = advanceStop(state, speed, watts, paused, 1 / 60);
  return state;
}

test('coasting, brief stops and powered starts stay mounted', () => {
  assert.deepEqual(run(10, 3), riding);
  assert.deepEqual(run(10, 0, 1), riding);
  assert.equal(run(1.6).seconds, 0);
  assert.ok(run(2).seconds > 0);
});

test('pause overrides stale telemetry and motion resumes from idle', () => {
  const idle = run(12, 8, 200, true);
  assert.equal(idle.seconds, stopTiming.idle);
  assert.deepEqual(run(6, 1, 0, false, idle), riding);
});

test('power reverses each phase without jumping', () => {
  for (const t of [2.3, 3.5, 6, 8, 12]) {
    const before = run(t);
    const after = run(1 / 60, 0, 1, false, before);
    assert.ok(Math.abs(after.seconds - before.seconds) <= 1.25 / 60);
    assert.deepEqual(run(6, 0, 1, false, after), riding);
  }
});
