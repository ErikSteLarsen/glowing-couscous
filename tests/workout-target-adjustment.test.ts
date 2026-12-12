import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustWorkoutTarget } from '../lib/workout-target-adjustment.ts';

test('intensity increases watts while preserving target width', () => {
  assert.deepEqual(adjustWorkoutTarget({ metric: 'power', mode: 'absolute', reference: null, low: 180, high: 200 }, 1), { metric: 'power', mode: 'absolute', reference: null, low: 185, high: 205 });
});

test('relative and heart rate steps respect lower bounds', () => {
  assert.deepEqual(adjustWorkoutTarget({ metric: 'hr', mode: 'relative', reference: 'threshold-hr', low: 80, high: 85 }, -1)?.low, 79);
  assert.equal(adjustWorkoutTarget({ metric: 'hr', mode: 'absolute', reference: null, low: 0, high: 5 }, -1), null);
  assert.equal(adjustWorkoutTarget({ metric: 'hr', mode: 'relative', reference: 'max-hr', low: 99, high: 100 }, 1), null);
});
