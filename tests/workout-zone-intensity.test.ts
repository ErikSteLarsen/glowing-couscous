import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustWorkoutTarget } from '../lib/workout-target-adjustment.ts';
import { chartHeightPercent, chartIntensityFraction, presetTarget, zoneForTarget } from '../lib/workout-zone-intensity.ts';
import { intensityColor } from '../lib/intensity-color.ts';
import { formatResolvedWorkoutTarget, formatWorkoutTarget } from '../lib/workout-target-resolution.ts';
import { createEmptyPerformanceProfile, type PerformanceProfile } from '../lib/performance-profile.ts';

const emptyProfile = createEmptyPerformanceProfile();
const profile: PerformanceProfile = {
  ...emptyProfile,
  heartRateMaxBpm: 195,
  cycling: { ftpWatts: 250, thresholdHrBpm: 170 },
};

test('ride presets start inside their zone with usable values', () => {
  const fixed = presetTarget(2, profile);
  const relative = presetTarget(4, null);
  assert.equal(fixed.metric, 'power');
  assert.equal(fixed.mode, 'absolute');
  assert.equal(zoneForTarget(fixed, profile), 2);
  assert.equal(relative.mode, 'relative');
  assert.equal(zoneForTarget(relative, null), 4);
  assert.equal(formatWorkoutTarget(presetTarget(2, null)), '70% FTP');
});

test('adjustments change zones and chart height within a zone', () => {
  const start = presetTarget(2, null);
  const higher = adjustWorkoutTarget(start, 1)!;
  assert.equal(zoneForTarget(start, null), 2);
  assert.equal(chartHeightPercent(higher, 2, null) > chartHeightPercent(start, 2, null), true);
  assert.equal(chartIntensityFraction(higher, 2, null) > chartIntensityFraction(start, 2, null), true);
  assert.notEqual(intensityColor(2, chartIntensityFraction(higher, 2, null)), intensityColor(2, chartIntensityFraction(start, 2, null)));
  let crossing = start;
  for (let index = 0; index < 12; index += 1) crossing = adjustWorkoutTarget(crossing, 1)!;
  assert.equal(zoneForTarget(crossing, null), 3);
  assert.equal(chartHeightPercent(null, 1, null, true) > 0, true);
});

test('the intensity ramp joins adjacent zones and keeps their named midpoints', () => {
  for (const zone of [1, 2, 3, 4, 5]) {
    assert.equal(intensityColor(zone, 0.5), `var(--color-zone-${zone})`);
    if (zone < 5) assert.equal(intensityColor(zone, 1), intensityColor(zone + 1, 0));
  }
  assert.notEqual(intensityColor(3, 0.25), intensityColor(3, 0.75));
});

test('heart-rate presets use Olympiatoppen HRmax zones and preserve explicit threshold targets', () => {
  const fixed = presetTarget(2, profile, 'hr');
  assert.deepEqual(fixed, { metric: 'hr', mode: 'absolute', reference: null, low: 141, high: 159 });
  assert.equal(zoneForTarget(fixed, profile), 2);
  const threshold = presetTarget(2, profile, 'hr', 'relative', 'threshold-hr');
  const maxHr = presetTarget(2, profile, 'hr', 'relative', 'max-hr');
  assert.equal(formatResolvedWorkoutTarget(threshold, profile), '136\u00A0bpm');
  assert.equal(formatResolvedWorkoutTarget(maxHr, profile), '141-159\u00A0bpm');
});

test('choosing a fixed target without a profile keeps watts and bpm and suggests a starting value', () => {
  for (const metric of ['power', 'hr'] as const) {
    for (const source of [null, emptyProfile]) {
      const target = presetTarget(3, source, metric, 'absolute', null);
      assert.equal(target.metric, metric, `${metric}`);
      assert.equal(target.mode, 'absolute', `${metric}`);
      assert.equal(target.reference, null, `${metric}`);
      assert.ok(target.low > 0 && target.low <= target.high, `${metric} ${target.low}-${target.high}`);
    }
  }
  assert.deepEqual(presetTarget(3, null, 'power', 'absolute', null), { metric: 'power', mode: 'absolute', reference: null, low: 165, high: 165 });
  assert.equal(presetTarget(3, profile, 'power', 'absolute', null).low, Math.round(250 * 0.825));
});
