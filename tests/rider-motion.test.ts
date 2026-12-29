import test from 'node:test';
import assert from 'node:assert/strict';
import { riderMotion } from '../lib/ride/rider-motion.ts';

const dt = 1 / 60;

/** A rider whose recorder distance follows the speed, ridden frame by frame. */
function ride(speedMps = 8) {
  const rider = riderMotion();
  const frame = { distanceM: 100, speedMps, powerWatts: 200 };
  return {
    frame,
    step(paused = false) {
      if (!paused) frame.distanceM += frame.speedMps * dt;
      return { ...rider.advance(frame, dt, paused) };
    },
  };
}

test('steady riding follows the recorder exactly', () => {
  const { frame, step } = ride();
  for (let i = 0; i < 600; i++) {
    const motion = step();
    assert.equal(motion.distanceM, frame.distanceM);
    assert.equal(motion.speedMps, 8);
    assert.equal(motion.resting, false);
    assert.equal(motion.advance, 0);
  }
});

test('a recorder slightly behind slows the rider and never moves them backwards', () => {
  const { frame, step } = ride();
  let previous = step().distanceM;
  frame.distanceM -= 5;
  let behind = 0;
  for (let i = 0; i < 600; i++) {
    const { distanceM } = step();
    assert.ok(distanceM >= previous, `moved back ${previous - distanceM} m`);
    if (distanceM > frame.distanceM) behind++;
    previous = distanceM;
  }
  assert.ok(behind > 100);
  assert.equal(previous, frame.distanceM);
});

test('catching up adds at most 5 m/s to the ride speed, then closes the last 0.1 m at once', () => {
  const { frame, step } = ride();
  let previous = step().distanceM;
  frame.distanceM += 200;
  let fastest = 0, snap = 0;
  for (let i = 0; i < 3600; i++) {
    const { distanceM } = step();
    const extra = distanceM - previous - frame.speedMps * dt;
    if (distanceM === frame.distanceM) snap = Math.max(snap, extra);
    else fastest = Math.max(fastest, extra / dt);
    previous = distanceM;
  }
  assert.ok(fastest > 4.99 && fastest < 5 + 1e-6, `caught up at ${fastest} m/s`);
  assert.ok(snap <= 0.1 + 1e-9, `jumped ${snap} m`);
  assert.equal(previous, frame.distanceM);
});

test('after a full stop and remount the rider only goes forward and rejoins the recorder', () => {
  const { frame, step } = ride();
  let previous = step().distanceM;
  const follow = () => {
    const motion = step();
    assert.ok(motion.distanceM >= previous - 1e-9, `moved back ${previous - motion.distanceM} m`);
    previous = motion.distanceM;
    return motion;
  };
  Object.assign(frame, { speedMps: 0, powerWatts: 0 });
  let motion = follow();
  for (let i = 0; i < 1200; i++) motion = follow();
  assert.ok(motion.stop.seconds > 8.6, 'parked');
  assert.equal(motion.resting, true);
  Object.assign(frame, { speedMps: 8, powerWatts: 200 });
  let returned = false, glided = false;
  for (let i = 0; i < 3600; i++) {
    motion = follow();
    returned ||= motion.stop.returning && motion.advance > 0;
    glided ||= motion.glide > 0;
  }
  assert.ok(returned && glided);
  assert.equal(motion.stop.seconds, 0);
  assert.equal(motion.distanceM, frame.distanceM);
});

test('a paused ride holds still', () => {
  const { step } = ride();
  const before = step().distanceM;
  for (let i = 0; i < 1200; i++) {
    const motion = step(true);
    assert.equal(motion.distanceM, before);
    assert.equal(motion.speedMps, 0);
    assert.equal(motion.resting, true);
  }
});

test('after the frames stopped the rider is at the recorder at once', () => {
  const rider = riderMotion();
  const frame = { distanceM: 100, speedMps: 8, powerWatts: 200 };
  rider.advance(frame, dt, false);
  // A minute in a hidden tab.
  frame.distanceM += 480;
  rider.reset();
  assert.equal(rider.advance(frame, dt, false).distanceM, frame.distanceM);
});
