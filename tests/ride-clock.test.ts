import test from 'node:test';
import assert from 'node:assert/strict';

import { createRideClock } from '../lib/ride/ride-clock.ts';
import { createRidePlan } from '../lib/ride/ride-plan.ts';
import { MAX_TICK_GAP_MS, createFreeRideRecording, createRecording, freeRidePlan, recordReading, startRecording, tick } from '../lib/ride/recorder.ts';
import { createSessionEditorBlock } from '../lib/session-editor.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';

const reading = (powerWatts: number) => ({ powerWatts, heartRateBpm: 140, cadenceRpm: 90, speedMetersPerSecond: 10 });
const noReading = { powerWatts: null, heartRateBpm: null, cadenceRpm: null, speedMetersPerSecond: null };

function warmupPlan() {
  const empty = createEmptyPerformanceProfile();
  const profile = { ...empty, cycling: { ...empty.cycling, ftpWatts: 200 } };
  const warmup = createSessionEditorBlock({ kind: 'warmup', durationSec: 10, target: { metric: 'power' as const, mode: 'absolute' as const, reference: null, low: 150, high: 150 } });
  const work = createSessionEditorBlock({ kind: 'work', durationSec: 60, target: { metric: 'power' as const, mode: 'absolute' as const, reference: null, low: 250, high: 250 } });
  return createRidePlan([warmup, work], profile);
}

test('the ride clock follows the monotonic clock, ignores a wall clock set back and jumps after sleep', () => {
  let wall = 1_000_000;
  let monotonic = 50.4;
  const now = createRideClock({ wall: () => wall, monotonic: () => monotonic });
  assert.equal(now(), 1_000_000);
  monotonic += 1000;
  wall -= 3_600_000;
  assert.equal(now(), 1_001_000);
  monotonic += 1000;
  wall += 3_600_000 + 2000;
  assert.equal(now(), 1_002_000);
  // Asleep: the monotonic clock paused while the wall clock moved a minute.
  wall += 60_000;
  assert.equal(now(), wall);
  monotonic += 500;
  assert.equal(now(), wall + 500);
});

test('a gap longer than the tick limit is not ride time and does not advance blocks', () => {
  const ride = warmupPlan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = tick(rec, ride, 5000, reading(150));
  assert.equal(rec.timerSec, 5);
  rec = recordReading(rec, ride, 5500, reading(350));
  // The computer sleeps for ten minutes.
  rec = tick(rec, ride, 5000 + 600_000, reading(150));
  assert.equal(rec.timerSec, 5);
  assert.equal(rec.samples.length, 5);
  assert.equal(rec.stepIndex, 0);
  assert.equal(rec.stepElapsedSec, 5);
  assert.equal(rec.elapsedSec, 605);
  rec = tick(rec, ride, 5000 + 600_000 + 2000, reading(150));
  assert.equal(rec.timerSec, 7);
  assert.deepEqual(rec.samples.slice(-2).map((sample) => sample.p), [null, 150]);
  assert.equal(rec.stepIndex, 0);
  assert.equal(rec.laps.length, 1);
});

test('a delay up to the tick limit still counts every second', () => {
  const ride = warmupPlan();
  const rec = tick(startRecording(createRecording(7, 'Threshold', ride), ride, 0), ride, MAX_TICK_GAP_MS, reading(150));
  assert.equal(rec.timerSec, MAX_TICK_GAP_MS / 1000);
});

test('a telemetry dropout is not moving time, while a ride without any sensor counts every second', () => {
  const ride = freeRidePlan(200);
  let rec = startRecording(createFreeRideRecording(200), ride, 0);
  rec = recordReading(rec, ride, 500, reading(150));
  rec = tick(rec, ride, 1000);
  for (let ms = 2000; ms <= 5000; ms += 1000) rec = tick(rec, ride, ms, noReading);
  assert.equal(rec.timerSec, 5);
  assert.equal(rec.movingSec, 1);

  let sensorless = startRecording(createFreeRideRecording(200), ride, 0);
  for (let ms = 1000; ms <= 5000; ms += 1000) sensorless = tick(sensorless, ride, ms, noReading);
  assert.equal(sensorless.movingSec, 5);
});
