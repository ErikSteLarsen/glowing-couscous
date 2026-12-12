import test from 'node:test';
import assert from 'node:assert/strict';

import { derivePersistedWorkoutMetrics } from '../lib/workout-block-metrics.ts';
import { deriveSessionMetrics } from '../lib/session-math.ts';

test('persisted workout metrics retain decimal relative targets, repetitions and pause accounting', () => {
  const blocks = [
    {
      kind: 'work', zone: 4, durationSec: 600, reps: 2,
      targetType: 'pace', targetMode: 'relative', targetReference: 'threshold-pace',
      targetLow: 100, targetHigh: 102, targetLowDecimal: '100.25', targetHighDecimal: '102.45',
    },
    { kind: 'pause', zone: 1, durationSec: 60, reps: null, targetType: null, targetLow: null, targetHigh: null },
  ];
  const metrics = derivePersistedWorkoutMetrics(blocks);
  assert.equal(metrics.durationSec, 1260);
  assert.equal(metrics.tss, 32);
  assert.deepEqual(metrics.zoneDistributionSec, [0, 0, 0, 1200, 0]);
  assert.equal(metrics.segments.at(-1)?.label, 'Pause');
  assert.deepEqual(metrics, deriveSessionMetrics([
    {
      kind: 'work', zone: 4, durationSec: 600, reps: 2,
      target: { metric: 'pace', mode: 'relative', reference: 'threshold-pace', low: 100.25, high: 102.45 },
    },
    { kind: 'pause', zone: 1, durationSec: 60, reps: null, target: null },
  ]));
});

test('legacy workout blocks retain fallback kind and zone without inventing an incomplete target', () => {
  const metrics = derivePersistedWorkoutMetrics([
    { kind: 'legacy-effort', zone: 0, durationSec: 600, reps: null, targetType: 'hr', targetLow: 140, targetHigh: null },
  ]);
  assert.equal(metrics.durationSec, 600);
  assert.equal(metrics.tss, 8);
  assert.deepEqual(metrics.zoneDistributionSec, [0, 600, 0, 0, 0]);
});

