import test from 'node:test';
import assert from 'node:assert/strict';
import { countedNoWorkout, describeRideCard, describeRidePlan, formatPlannedDay, isFreeRideRecording, workoutRecordedLoad, type RideOverview } from '../lib/activity-review.ts';
import type { RideExecution } from '../lib/ride/ride-execution.ts';

const step = (id: string, plannedDurationSec: number) => ({ id, kind: 'work', zone: 4, plannedDurationSec, startWatts: 200, endWatts: 200 });

function ride(title: string, counted: boolean): RideExecution {
  return { segments: [
    { kind: 'free', startSec: 0, endSec: 60, blocks: [{ startSec: 0, endSec: 60, step: null }] },
    { kind: 'workout', sessionId: 9, title, counted, startSec: 60, endSec: 120, planSignature: 'p', blocks: [{ startSec: 60, endSec: 120, step: step('a', 60) }] },
  ] } as unknown as RideExecution;
}

test('planned days read like the rest of the app', () => {
  assert.equal(formatPlannedDay('2026-12-12'), 'Sat 12 Dec');
  assert.equal(formatPlannedDay('2026-12-12', { short: true }), 'Sat');
});

test('the ride card names workouts moved in and free riding', () => {
  assert.equal(describeRideCard({ moved: [{ title: 'VO2 4×4', plannedOn: '2026-12-12' }], freeRideSec: 1500 }), '+ VO2 4×4 from Sat · + 25m free ride');
  assert.equal(describeRideCard({ moved: [], freeRideSec: 0 }), null);
});

test('a Free ride is a ride that counted no workout, not one titled "Free ride"', () => {
  assert.equal(isFreeRideRecording({ recordedWith: 'ride' }, ride('Free ride', true), true), false);
  assert.equal(isFreeRideRecording({ recordedWith: 'ride' }, ride('Threshold', false), false), true);
  assert.equal(isFreeRideRecording({ recordedWith: 'ride' }, null, true), true);
  assert.equal(isFreeRideRecording({ recordedWith: 'ride' }, null, false), false);
  assert.equal(isFreeRideRecording({ recordedWith: null }, ride('Threshold', false), true), false);
  const overview = (countedDone: boolean): RideOverview => ({ workouts: [{ countedDone } as RideOverview['workouts'][number]], freeRideSec: 60, freeRideParts: 1 });
  assert.equal(countedNoWorkout(overview(false)), true);
  assert.equal(countedNoWorkout(overview(true)), false);
});

test('a workout’s recorded load covers only its own stretch of the ride', () => {
  const points = Array.from({ length: 120 }, (_, elapsedSec) => ({ elapsedSec, powerWatts: elapsedSec < 60 ? 100 : 250 }));
  const own = workoutRecordedLoad(ride('Threshold', true), 9, points, 120, 250);
  assert.equal(own.riddenSec, 60);
  // One minute at FTP: 100/60 TSS, rounded.
  assert.equal(own.tss, 2);
  assert.equal(workoutRecordedLoad(ride('Threshold', true), 9, points, 120, null).tss, null);
});

test('a Free ride card names the workout it started and that it did not count', () => {
  assert.equal(describeRidePlan(ride('Threshold 2×10', false)), '1m free ride · 1m of Threshold 2×10, not counted');
});
