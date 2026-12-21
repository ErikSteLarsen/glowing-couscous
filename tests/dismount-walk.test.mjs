import assert from 'node:assert/strict';
import test from 'node:test';
import { bikeGaps, loadRider, play } from './rider-clearance.mjs';

test('shoes and shins stay 3 cm clear of the bike on both walks', async () => {
  const rider = await loadRider();
  const { walk, park } = rider.stopTiming;
  const frames = { out: 0, back: 0 };
  play(rider, ({ state, parts }) => {
    if (state.seconds < walk || state.seconds > park) return;
    const way = state.returning ? 'back' : 'out';
    frames[way]++;
    for (const [part, gap] of Object.entries(bikeGaps(parts)))
      assert.ok(gap >= 0.03, `${way} at ${state.seconds.toFixed(2)} s: ${(gap * 100).toFixed(1)} cm from the ${part}`);
  });
  assert.ok(frames.out > 100 && frames.back > 100);
});

test('the walk keeps pace with the bike at a natural speed', async () => {
  const rider = await loadRider();
  const { walk, park } = rider.stopTiming;
  let last;
  play(rider, ({ state, parts, advance }) => {
    const at = (part) => part.position.clone().setY(0).setZ(part.position.z - advance);
    const now = { hips: at(parts.body), bike: at(parts.frame) };
    if (last && state.seconds > walk && state.seconds < park) {
      const [hips, bike] = ['hips', 'bike'].map((key) => now[key].distanceTo(last[key]) * 30);
      assert.ok(hips < 1.5 && Math.abs(hips - bike) < 0.25, `hips ${hips.toFixed(2)}, bike ${bike.toFixed(2)} m/s`);
    }
    last = now;
  });
});
