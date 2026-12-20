import assert from 'node:assert/strict';
import test from 'node:test';
import { blockLabelLines, intervalSets, setEffortLabel, shortDuration } from '../lib/ride/ride-chart.ts';

const steady = { kind: 'work' as const, zone: 4, durationSec: 300, startWatts: 300, endWatts: 300 };
const room = (widthPx: number, heightPx = 80) => ({ widthPx, heightPx, fontPx: 11 });

test('writes the most of a block that fits', () => {
  assert.deepEqual(blockLabelLines(steady, room(120)), ['5m – 300 W']);
  assert.deepEqual(blockLabelLines(steady, room(50)), ['5m', '300 W']);
  assert.deepEqual(blockLabelLines(steady, room(50, 25)), ['300 W']);
  assert.deepEqual(blockLabelLines(steady, room(30)), ['5m', '300']);
  assert.deepEqual(blockLabelLines(steady, room(30, 25)), ['300']);
  assert.deepEqual(blockLabelLines(steady, room(20)), []);
  assert.deepEqual(blockLabelLines(steady, room(120, 15)), []);
  const ramp = { ...steady, startWatts: 150, endWatts: 250 };
  assert.deepEqual(blockLabelLines(ramp, room(120)), ['5m – 150–250 W']);
  assert.deepEqual(blockLabelLines(ramp, room(80)), ['5m', '150–250 W']);
});

test('follows the intensity change and falls back to the zone', () => {
  assert.deepEqual(blockLabelLines(steady, room(120), 5), ['5m – 315 W']);
  const free = { ...steady, startWatts: null, endWatts: null };
  assert.deepEqual(blockLabelLines(free, room(120)), ['5m – Z4']);
  assert.deepEqual(blockLabelLines({ ...free, kind: 'pause' }, room(120)), ['5m']);
});

test('keeps block lengths short', () => {
  assert.deepEqual([45, 60, 150, 300, 4500].map(shortDuration), ['45s', '1m', '2:30', '5m', '75m']);
});

test('names short intervals as a set of efforts and recoveries', () => {
  let startSec = 0;
  const step = (startWatts: number | null, durationSec: number, endWatts = startWatts) => {
    const made = { id: `${startSec}`, kind: 'work' as const, zone: 4, startSec, durationSec, lowWatts: startWatts, highWatts: endWatts, startWatts, endWatts };
    startSec += durationSec;
    return made;
  };
  const steps = [step(145, 600, 218), step(363, 40), step(145, 20), step(363, 40), step(145, 20), step(160, 300), step(350, 60), step(330, 45), step(null, 30)];
  const sets = intervalSets(steps, (index) => steps[index].durationSec >= 300);
  assert.deepEqual(sets, [
    { durationSec: 120, high: { lowWatts: 363, highWatts: 363, durationSec: 40, centerSec: 660 }, low: { lowWatts: 145, highWatts: 145, durationSec: 20, centerSec: 660 } },
    // A lone effort and recovery are each named over their own block.
    { durationSec: 105, high: { lowWatts: 350, highWatts: 350, durationSec: 60, centerSec: 1050 }, low: { lowWatts: 330, highWatts: 330, durationSec: 45, centerSec: 1102.5 } },
  ]);
  const { high } = sets[0];
  assert.deepEqual([120, 50, 30, 10].map((widthPx) => setEffortLabel(high, { widthPx, fontPx: 11 })), ['40s – 363 W', '363 W', '363', null]);
  // Efforts close to each other share a range, and mixed lengths are left out.
  const [mixed] = intervalSets([step(350, 60), step(120, 30), step(340, 45)], () => false);
  assert.equal(setEffortLabel(mixed.high, { widthPx: 120, fontPx: 11 }), '340–350 W');
  assert.equal(intervalSets([step(250, 30)], () => false)[0].low, null);
});
