import test from 'node:test';
import assert from 'node:assert/strict';
import { formatClock, formatDuration, formatDurationExact } from '../lib/format-duration.ts';

test('duration labels retain short intervals and second remainders across hour boundaries', () => {
  assert.equal(formatDuration(0), '0m');
  assert.equal(formatDuration(20), '20s');
  assert.equal(formatDuration(59), '59s');
  assert.equal(formatDuration(60), '1m');
  assert.equal(formatDuration(90), '1m\u00A030s');
  assert.equal(formatDuration(3599), '59m\u00A059s');
  assert.equal(formatDuration(3600), '1h\u00A000m');
  assert.equal(formatDuration(3661), '1h\u00A001m\u00A01s');
});

test('exact durations pad minutes after hours, like formatDuration, and keep whole hours short', () => {
  assert.equal(formatDurationExact(3810), '1h 03m 30s');
  assert.equal(formatDurationExact(3780), '1h 03m');
  assert.equal(formatDurationExact(3630), '1h 00m 30s');
  assert.equal(formatDurationExact(3600), '1h');
  assert.equal(formatDurationExact(1500), '25m');
  assert.equal(formatDurationExact(45), '45s');
});

test('formatClock rounds to seconds and pads clock fields', () => {
  assert.equal(formatClock(-1), '0:00');
  assert.equal(formatClock(9.49), '0:09');
  assert.equal(formatClock(59.5), '1:00');
  assert.equal(formatClock(3599), '59:59');
  assert.equal(formatClock(3609), '1:00:09');
});
