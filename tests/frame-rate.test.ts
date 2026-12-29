import test from 'node:test';
import assert from 'node:assert/strict';

import { framePacer, frameSeconds, type FrameRate } from '../lib/ride/frame-rate.ts';

/** Frames drawn in ten seconds on a screen of `hz`, with timestamps up to 0.8 ms off. */
function drawn(hz: number, rate: FrameRate) {
  const due = framePacer();
  let count = 0;
  for (let i = 0; i < hz * 10; i++) if (due((i * 1000) / hz + 0.8 * Math.sin(i * 7), rate)) count++;
  return count / 10;
}

test('the course is never drawn more often than chosen, on slow and fast screens', () => {
  for (const [hz, rate, expected] of [[120, 60, 60], [120, 30, 30], [60, 60, 60], [60, 30, 30], [144, 60, 60], [240, 60, 60], [50, 60, 50], [50, 30, 30]] as const) {
    assert.ok(Math.abs(drawn(hz, rate) - expected) <= 0.6, `${rate} fps on ${hz} Hz: ${drawn(hz, rate)}`);
  }
});

test('a long gap is not made up for with extra frames', () => {
  const due = framePacer();
  assert.equal(due(0, 30), true);
  assert.equal(due(5000, 30), true);
  assert.equal(due(5010, 30), false);
  assert.equal(due(5034, 30), true);
});

test('the picture never moves on by a negative or huge step', () => {
  assert.equal(frameSeconds(1016, 1000), 0.016);
  // The first frame after a long build: its time is earlier than the clock read before asking for it.
  assert.equal(frameSeconds(1000, 1790), 0);
  assert.equal(frameSeconds(9000, 1000), 0.25);
});
