import test from 'node:test';
import assert from 'node:assert/strict';
import { createErgMonitor, ergShortfall } from '../lib/ride/erg-monitor.ts';

const low = { powerWatts: 234, cadenceRpm: 75 };

test('steady 265 W ERG settles first, then detects sustained shortfall and clears on recovery', () => {
  const check = createErgMonitor(265, 0);
  for (let second = 1; second < 20; second++) assert.equal(check(second * 1000, low), false);
  assert.equal(check(20000, low), true);
  const recovered = { ...low, powerWatts: 263 };
  assert.equal(check(21000, recovered), true);
  assert.equal(check(22000, recovered), true);
  assert.equal(check(23000, recovered), false);
  assert.equal(check(24000, low), false);
});

test('steady riding at target, ordinary variations, brief dips and changing cadence stay quiet', () => {
  for (const read of [
    () => ({ ...low, powerWatts: 265 }),
    () => ({ ...low, powerWatts: 248 }),
    (s: number) => ({ ...low, powerWatts: s % 12 < 5 ? 234 : 265 }),
    (s: number) => ({ ...low, cadenceRpm: s % 2 ? 75 : 85 }),
  ]) {
    const check = createErgMonitor(265, 0);
    for (let second = 1; second <= 60; second++) assert.equal(check(second * 1000, read(second)), false);
  }
  assert.equal(ergShortfall(100, { ...low, powerWatts: 90 }), false);
  assert.equal(ergShortfall(100, { ...low, powerWatts: 85 }), true);
});

test('missing readings, coasting and a background timer gap require new evidence', () => {
  for (const interruption of [
    { ...low, powerWatts: null }, { ...low, cadenceRpm: null },
    { ...low, powerWatts: 0 }, { ...low, cadenceRpm: 0 }, { ...low, cadenceRpm: 25 },
    null,
  ]) {
    const check = createErgMonitor(265, 0);
    for (let second = 1; second <= 19; second++) check(second * 1000, low);
    if (interruption) assert.equal(check(20000, interruption), false);
    assert.equal(check(22000, low), false);
    assert.equal(check(23000, low), false);
  }
});
