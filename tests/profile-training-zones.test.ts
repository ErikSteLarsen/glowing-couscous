import assert from 'node:assert/strict';
import test from 'node:test';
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
