import test from 'node:test';
import assert from 'node:assert/strict';

import { createEmptyPerformanceProfile, normalizePerformanceProfile } from '../lib/performance-profile.ts';
import { expandRepeatedBlocks } from '../lib/workout-blocks.ts';
import { formatResolvedWorkoutTarget, formatWorkoutTarget, missingProfileAction, resolveWorkoutTarget } from '../lib/workout-target-resolution.ts';
import { getAvailableWorkoutTargets, normalizeWorkoutTarget, validateWorkoutTarget, type WorkoutTarget } from '../lib/workout-targets.ts';
import { presetTarget } from '../lib/workout-zone-intensity.ts';
import { deriveSessionMetrics } from '../lib/session-math.ts';

test('target normalization preserves legacy absolute targets and validates decimal relative prescriptions', () => {
  assert.deepEqual(normalizeWorkoutTarget({ type: 'power', low: 250, high: 270 }), { metric: 'power', mode: 'absolute', reference: null, low: 250, high: 270 });
  const relative = normalizeWorkoutTarget({ metric: 'power', mode: 'relative', reference: 'ftp', low: '88.5', high: '92.25' });
  assert.deepEqual(relative, { metric: 'power', mode: 'relative', reference: 'ftp', low: 88.5, high: 92.25 });
  assert.equal(normalizeWorkoutTarget({ metric: 'power', mode: 'relative', reference: 'ftp', low: '1e2', high: 102 }), null);
  assert.equal(validateWorkoutTarget({ metric: 'rpe', mode: 'relative', reference: 'ftp', low: 7, high: 8 }), 'RPE targets can’t be based on your Profile.');
});

test('ride targets offer power and heart-rate references; legacy pace targets are rejected', () => {
  assert.ok(getAvailableWorkoutTargets('BIKING').some((target) => target.reference === 'ftp'));
  assert.ok(getAvailableWorkoutTargets('BIKING').some((target) => target.reference === 'threshold-hr'));
  assert.ok(getAvailableWorkoutTargets('BIKING').some((target) => target.reference === 'max-hr'));
  assert.equal(getAvailableWorkoutTargets('RUNNING').some((target) => target.mode === 'relative'), false);
  assert.equal(normalizeWorkoutTarget({ metric: 'pace', mode: 'relative', reference: 'threshold-pace', low: 95, high: 100 }), null);
});

test('current profile resolves FTP, HR, and profile-independent RPE without mutating prescriptions', () => {
  const profile = normalizePerformanceProfile({ cycling: { ftpWatts: 280, thresholdHrBpm: 170 } });
  const ftp = { metric: 'power' as const, mode: 'relative' as const, reference: 'ftp' as const, low: 88, high: 92 };
  const hr = { metric: 'hr' as const, mode: 'relative' as const, reference: 'threshold-hr' as const, low: 86, high: 90 };
  assert.equal(formatWorkoutTarget(ftp), '88-92% FTP');
  assert.equal(formatResolvedWorkoutTarget(ftp, profile), '246-258\u00A0W');
  assert.equal(formatResolvedWorkoutTarget(hr, profile), '146-153\u00A0bpm');
  assert.equal(resolveWorkoutTarget({ metric: 'rpe', mode: 'absolute', reference: null, low: 7, high: 8 }, profile), null);
  assert.equal(formatWorkoutTarget({ metric: 'rpe', mode: 'absolute', reference: null, low: 7, high: 8 }), 'RPE 7-8');
  assert.deepEqual(ftp, { metric: 'power', mode: 'relative', reference: 'ftp', low: 88, high: 92 });
});

test('missing values never resolve to zero and live profile updates refresh the same generic target', () => {
  const target = { metric: 'power' as const, mode: 'relative' as const, reference: 'ftp' as const, low: 88, high: 92 };
  assert.equal(resolveWorkoutTarget(target, createEmptyPerformanceProfile()), null);
  assert.equal(missingProfileAction(target), 'Add your FTP to see watts.');
  assert.equal(formatResolvedWorkoutTarget(target, normalizePerformanceProfile({ cycling: { ftpWatts: 300 } })), '264-276\u00A0W');
});

test('heart-rate presets resolve from private profile values', () => {
  const profile = normalizePerformanceProfile({ heartRateMaxBpm: 195 });
  const heartRate = presetTarget('BIKING', 2, profile, 'hr', 'relative', 'max-hr');
  assert.deepEqual(heartRate, { metric: 'hr', mode: 'relative', reference: 'max-hr', low: 72, high: 82 });
  assert.equal(formatResolvedWorkoutTarget(heartRate, profile), '141-159\u00A0bpm');
});

test('repetition expansion drives duration, zones, TSS, and timeline segments', () => {
  const blocks = [{ kind: 'work' as const, zone: 4 as const, durationSec: 120, reps: 3 }];
  assert.equal(expandRepeatedBlocks(blocks).length, 3);
  const metrics = deriveSessionMetrics(blocks);
  assert.equal(metrics.durationSec, 360);
  assert.deepEqual(metrics.zoneDistributionSec, [0, 0, 0, 360, 0]);
  assert.equal(metrics.segments.length, 3);
  assert.equal(metrics.tss, 10);
});

test('a single-value or narrow HRmax target never ends below its start', () => {
  const profile = normalizePerformanceProfile({ heartRateMaxBpm: 191 });
  const fixed: WorkoutTarget = { metric: 'hr', mode: 'relative', reference: 'max-hr', low: 90, high: 90 };
  assert.deepEqual(resolveWorkoutTarget(fixed, profile), { low: 172, high: 172, unit: 'bpm' });
  assert.equal(formatResolvedWorkoutTarget(fixed, profile), '172 bpm');
  for (let low = 50; low <= 100; low += 0.5) {
    const resolved = resolveWorkoutTarget({ ...fixed, low, high: Math.min(100, low + 0.25) }, profile);
    assert.ok(resolved && resolved.low <= resolved.high, `${low}% resolved to ${JSON.stringify(resolved)}`);
  }
});
