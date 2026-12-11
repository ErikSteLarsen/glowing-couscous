import test from 'node:test';
import assert from 'node:assert/strict';

import { isPlannedCopyOf, nearestPlanned, plannedDayLabel, plannedDayPhrase, plannedWindow } from '../lib/planned-copy.ts';

const day = '2026-12-11';

test('planned workouts are labelled by their day relative to the ride', () => {
  assert.equal(plannedDayLabel(day, '2026-12-11'), 'Planned today');
  assert.equal(plannedDayLabel(day, '2026-12-12'), 'Planned tomorrow');
  assert.equal(plannedDayLabel(day, '2026-12-16'), 'Planned Wed 16 Dec');
  assert.equal(plannedDayLabel(day, '2026-12-10'), 'Missed yesterday');
  assert.equal(plannedDayLabel(day, '2026-12-07'), 'Missed Mon 7 Dec');
  assert.equal(plannedDayPhrase(day, '2026-12-12'), 'planned tomorrow');
});

test('the nearest planned copy is that day, then the coming days, then the latest missed one', () => {
  const at = (id: number, iso: string) => ({ id, date: new Date(`${iso}T00:00:00Z`) });
  assert.equal(nearestPlanned(day, [at(1, '2026-12-10'), at(2, '2026-12-14'), at(3, '2026-12-11')])?.id, 3);
  assert.equal(nearestPlanned(day, [at(1, '2026-12-10'), at(2, '2026-12-14'), at(4, '2026-12-12')])?.id, 4);
  assert.equal(nearestPlanned(day, [at(1, '2026-12-08'), at(5, '2026-12-10')])?.id, 5);
  assert.equal(nearestPlanned(day, [{ id: 6, date: null }]), null);
});

test('the window covers a week either side and copies match by sport and title or public workout', () => {
  assert.deepEqual(plannedWindow(day), { gte: new Date('2026-12-04T00:00:00Z'), lt: new Date('2026-12-19T00:00:00Z') });
  const workout = { sport: 'BIKING', title: 'Short B', catalogWorkoutSlug: 'short-b' };
  assert.equal(isPlannedCopyOf(workout, { sport: 'BIKING', title: 'Short B', source: 'athlete-library-copy' }), true);
  assert.equal(isPlannedCopyOf(workout, { sport: 'BIKING', title: 'Renamed', catalogWorkoutSlug: 'short-b', source: 'athlete' }), true);
  assert.equal(isPlannedCopyOf(workout, { sport: 'RUNNING', title: 'Short B', source: 'athlete' }), false);
  assert.equal(isPlannedCopyOf(workout, { sport: 'BIKING', title: 'Short B', source: 'coach-plan' }), false);
  assert.equal(isPlannedCopyOf({ sport: 'BIKING', title: 'Other' }, { sport: 'BIKING', title: 'Renamed', catalogWorkoutSlug: null, source: 'athlete' }), false);
});
