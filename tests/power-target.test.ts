import assert from 'node:assert/strict';
import { test } from 'node:test';
import { powerLane } from '../lib/ride/power-target.ts';

test('the lane judges power against the target and keeps the marker inside the window only when on target', () => {
  for (const target of [40, 150, 290, 900]) {
    const tolerance = Math.max(10, target * 0.05);
    for (let watts = 0; watts < target * 2; watts += 1) {
      const lane = powerLane(watts, target, 250);
      assert.ok(lane.kind === 'target');
      const inside = lane.at >= lane.from && lane.at <= lane.to;
      assert.equal(inside, lane.tone === 'on', `${watts} of ${target} W`);
      assert.equal(lane.tone === 'on', Math.abs(watts - target) <= tolerance);
      assert.ok(lane.from > 0 && lane.to < 1 && lane.at > 0 && lane.at < 1);
      assert.equal(lane.deltaWatts, watts - target);
    }
  }
});

test('without a target the marker sits in the segment of its power zone', () => {
  let last = 0;
  for (let watts = 0; watts <= 900; watts += 1) {
    const lane = powerLane(watts, null, 290);
    assert.ok(lane.kind === 'zone');
    assert.ok(lane.at >= (lane.zone - 1) / 5 && lane.at <= lane.zone / 5, `${watts} W`);
    assert.ok(lane.at >= last);
    last = lane.at;
  }
});

test('the lane is empty without power, or with neither a target nor an FTP', () => {
  assert.equal(powerLane(null, 200, 290).kind, 'empty');
  assert.equal(powerLane(200, null, null).kind, 'empty');
  assert.equal(powerLane(200, 200, null).kind, 'target');
});
