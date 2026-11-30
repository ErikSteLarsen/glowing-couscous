import assert from 'node:assert/strict';
import test from 'node:test';
import { measuredPowerTss, measuredPowerTssFromPoints, normalizedPowerFrom } from '../lib/measured-power-load.ts';

test('normalized power averages the fourth powers of complete 30-second windows', () => {
  const power = Array.from({ length: 31 }, (_, second) => second === 30 ? 300 : 0);
  assert.equal(normalizedPowerFrom(power.length, (second) => power[second]), 5000 ** 0.25);
  assert.equal(normalizedPowerFrom(2, (second) => [100, 200][second]), 150);
  assert.equal(normalizedPowerFrom(30, () => null), null);
});

test('sparse power is held for 15 seconds and load uses the whole activity duration', () => {
  const points = [{ elapsedSec: 0, powerWatts: 250 }];
  const load = measuredPowerTssFromPoints(points, 30, 250);
  assert.ok(load);
  assert.equal(load.intensityFactor, 0.5);
  assert.ok(Math.abs(load.tss - 25 / 120) < 1e-10);
  assert.equal(measuredPowerTssFromPoints(points, 30, null), null);
  assert.deepEqual(measuredPowerTss(3600, 0, 250), { intensityFactor: 0, tss: 0 });
  assert.deepEqual(measuredPowerTss(3600, 250, 250), { intensityFactor: 1, tss: 100 });
});
