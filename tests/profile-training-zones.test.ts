import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePerformanceProfile, parsePerformanceProfileJson, serializePerformanceProfile, validatePerformanceProfile } from '../lib/performance-profile.ts';
import { calculateOlympiatoppenHeartRateZones } from '../lib/profile-training-zones.ts';

test('Olympiatoppen BPM boundaries match the published max-HR calculator', () => {
  assert.deepEqual(calculateOlympiatoppenHeartRateZones(195), {
    1: { low: 107, high: 140 },
    2: { low: 141, high: 159 },
    3: { low: 160, high: 169 },
    4: { low: 170, high: 179 },
    5: { low: 180, high: 195 },
  });
  assert.equal(calculateOlympiatoppenHeartRateZones(null), null);
});

test('older profiles keep cycling values and drop running and swimming values', () => {
  const legacy = normalizePerformanceProfile({ version: 1, cycling: { ftpWatts: 250 }, running: { thresholdPaceSecPerKm: 300 }, swimming: { cssSecPer100m: 100 } });
  assert.deepEqual(legacy, { version: 2, heartRateMaxBpm: null, cycling: { ftpWatts: 250, thresholdHrBpm: null } });

  const profile = normalizePerformanceProfile({ heartRateMaxBpm: 195, cycling: { ftpWatts: 260, thresholdHrBpm: 172 } });
  const saved = serializePerformanceProfile(profile);
  assert.deepEqual(parsePerformanceProfileJson(saved), profile);
  assert.equal(validatePerformanceProfile(profile), null);
});
