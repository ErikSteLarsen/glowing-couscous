import assert from 'node:assert/strict';
import test from 'node:test';
import { perceivedEffort } from '../lib/perceived-effort.ts';

test('RPE reads as Easy, Moderate, Hard or Very hard', () => {
  assert.deepEqual([1, 3, 4, 6, 7, 8, 9, 10].map((rpe) => perceivedEffort(rpe)?.label), [
    'Easy', 'Easy', 'Moderate', 'Moderate', 'Hard', 'Hard', 'Very hard', 'Very hard',
  ]);
  assert.deepEqual([2, 5, 8, 10].map((rpe) => perceivedEffort(rpe)?.step), [1, 2, 3, 4]);
});

test('a missing or out-of-range RPE has no effort', () => {
  for (const rpe of [null, undefined, 0, -1, 11, 6.5, Number.NaN]) assert.equal(perceivedEffort(rpe), null);
});
