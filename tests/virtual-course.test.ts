import test from 'node:test';
import assert from 'node:assert/strict';

import { COURSES, acceleration, curvatureAt, headingAt, courseOutline, courseProfile, createCourse, createRiderState, dragAreaFactor, elevationAt, gradientAt, lakesideLoop, lapDistance, riderPhysics, step } from '../lib/ride/virtual-course.ts';

const kmh = (mps: number) => mps * 3.6;

/** A straight course at a constant gradient, long enough not to wrap during a test. */
function constantCourse(gradient: number) {
  return createCourse('Test', [[0, 0], [50_000, 50_000 * gradient], [100_000, 0]]);
}

function ride(gradient: number, watts: number, seconds: number, start = createRiderState()) {
  const course = constantCourse(gradient);
  const state = { ...start, distanceM: 1_000 };
  for (let t = 0; t < seconds; t++) step(state, watts, 1, course);
  return state;
}

test('Lakeside Loop is a 10–14 km loop with rollers, a real climb and a descent', () => {
  const { lengthM } = lakesideLoop;
  assert.ok(lengthM >= 10_000 && lengthM <= 14_000);
  let steepest = 0;
  let longestClimb = 0;
  let climb = 0;
  let steepestDescent = 0;
  for (let d = 0; d < lengthM; d += 10) {
    const g = gradientAt(d);
    steepest = Math.max(steepest, g);
    steepestDescent = Math.min(steepestDescent, g);
    climb = g >= 0.04 ? climb + 10 : 0;
    longestClimb = Math.max(longestClimb, climb);
  }
  assert.ok(steepest >= 0.04 && steepest <= 0.075, `steepest ${steepest}`);
  assert.ok(longestClimb >= 1_000 && longestClimb <= 2_000, `climb ${longestClimb} m`);
  assert.ok(steepestDescent <= -0.035, `descent ${steepestDescent}`);
  assert.ok(Math.abs(gradientAt(2_000)) < 0.04, 'rollers stay gentle');
});

test('Lakeside has short climbs with downhill recoveries on both sides of the main climb', () => {
  for (const [start, crest, end] of [[3000, 3310, 3630], [3630, 3890, 4200], [8930, 9310, 9690], [10200, 10500, 10900]]) {
    assert.ok(elevationAt(crest) - elevationAt(start) > 8);
    assert.ok(elevationAt(crest) - elevationAt(end) > 8);
    assert.ok(gradientAt((start + crest) / 2) > 0.035);
    assert.ok(gradientAt((crest + end) / 2) < -0.03);
  }
});

test('elevation and gradient wrap around the loop and stay continuous', () => {
  const { lengthM } = lakesideLoop;
  assert.equal(lapDistance(lengthM + 250), 250);
  assert.equal(lapDistance(-250), lengthM - 250);
  assert.ok(Math.abs(elevationAt(lengthM + 1_234) - elevationAt(1_234)) < 1e-6);
  assert.ok(Math.abs(gradientAt(3 * lengthM + 5_200) - gradientAt(5_200)) < 1e-6);
  assert.ok(Math.abs(elevationAt(lengthM - 1) - elevationAt(0)) < 0.2, 'no step at the start line');
  for (let d = 0; d < lengthM; d += 5) assert.ok(Math.abs(gradientAt(d + 5) - gradientAt(d)) < 0.01, `gradient jumps at ${d} m`);
});

test('Lakeside opens with rolling terrain and a right bend into a left sweep', () => {
  assert.ok(gradientAt(50) > 0.02);
  assert.ok(gradientAt(250) < -0.02);
  assert.ok(gradientAt(450) > 0.02);
  assert.ok(headingAt(60, lakesideLoop) > 0.5);
  assert.ok(headingAt(150, lakesideLoop) < 0);
});

test('signed curvature follows the heading across each course and its lap boundary', () => {
  for (const course of Object.values(COURSES)) {
    for (let d = -100; d < course.lengthM; d += 25) {
      const derivative = (headingAt(d + 0.01, course) - headingAt(d - 0.01, course)) / 0.02;
      assert.ok(Math.abs(curvatureAt(d, course) - derivative) < (course.road ? 1e-4 : 1e-8));
      const turned = headingAt(d + course.lengthM, course) - headingAt(d, course);
      assert.ok(Math.abs(turned - (course.road?.turn ?? 0)) < 1e-9);
      assert.equal(curvatureAt(d, course), curvatureAt(d + course.lengthM, course));
    }
  }
});

test('a fast rider brakes ahead of the bend across the lap line while a slower rider rolls through', () => {
  const start = lakesideLoop.lengthM - 40;
  const straight = { ...lakesideLoop, bends: [] };
  const fast = createRiderState(start, 18);
  const reference = { ...fast };
  step(fast, 0, 0.1);
  step(reference, 0, 0.1, straight);
  assert.ok(fast.speedMps < reference.speedMps - 0.05);
  assert.ok(fast.speedMps > 17.6, 'no instant speed clamp');

  const slow = createRiderState(start, 10);
  assert.deepEqual(step({ ...slow }, 0, 5), step({ ...slow }, 0, 5, straight));
});

test('recorder and per-frame integration agree through a fast turn', () => {
  const coarse = createRiderState(lakesideLoop.lengthM - 40, 18);
  const fine = { ...coarse };
  for (let i = 0; i < 5; i++) step(coarse, 100, 1);
  for (let i = 0; i < 300; i++) step(fine, 100, 1 / 60);
  assert.ok(Math.abs(coarse.speedMps - fine.speedMps) < 0.02);
  assert.ok(Math.abs(coarse.distanceM - fine.distanceM) < 0.1);
});

test('profile covers one lap with the requested number of points', () => {
  const profile = courseProfile(60);
  assert.equal(profile.length, 60);
  assert.equal(profile[0].distanceM, 0);
  assert.equal(profile[59].distanceM, lakesideLoop.lengthM);
  assert.ok(profile.some((point) => point.elevationM > lakesideLoop.minElevationM + 60));
});

test('200 W holds a realistic speed on the flat and on a 6 % climb', () => {
  const flat = kmh(ride(0, 200, 180).speedMps);
  assert.ok(flat >= 32 && flat <= 36, `flat ${flat} km/h`);
  const climb = kmh(ride(0.06, 200, 180).speedMps);
  assert.ok(climb >= 11 && climb <= 14, `6 % climb ${climb} km/h`);
});

test('starting from rest accelerates, and more power is faster', () => {
  const afterTwo = ride(0, 200, 2);
  assert.ok(afterTwo.speedMps > 2 && afterTwo.distanceM > 1_000);
  assert.ok(ride(0, 300, 180).speedMps > ride(0, 150, 180).speedMps);
});

test('without power the rider slows gradually on the flat and stops on a climb without rolling back', () => {
  const cruising = { distanceM: 0, speedMps: 9.4 };
  const afterFive = ride(0, 0, 5, cruising).speedMps;
  assert.ok(afterFive > 7 && afterFive < 9.3, `after 5 s ${kmh(afterFive)} km/h`);
  const climbing = ride(0.06, 0, 30, cruising);
  assert.equal(climbing.speedMps, 0);
  const stoppedAt = climbing.distanceM;
  step(climbing, 0, 5, constantCourse(0.06));
  assert.equal(climbing.distanceM, stoppedAt);
});

test('coasting downhill speeds up toward a sane terminal speed', () => {
  const after10 = kmh(ride(-0.05, 0, 10, { distanceM: 0, speedMps: 8 }).speedMps);
  const after120 = kmh(ride(-0.05, 0, 120, { distanceM: 0, speedMps: 8 }).speedMps);
  assert.ok(after10 > 30 && after120 > after10);
  assert.ok(after120 > 45 && after120 < 65, `terminal ${after120} km/h`);
  assert.ok(Math.abs(acceleration(after120 / 3.6, 0, -0.05)) < 0.05);
});

test('stepping is frame-rate independent and long gaps are cut short', () => {
  const course = constantCourse(0.03);
  const coarse = createRiderState(100, 5);
  const fine = createRiderState(100, 5);
  for (let i = 0; i < 20; i++) step(coarse, 250, 0.25, course);
  for (let i = 0; i < 300; i++) step(fine, 250, 1 / 60, course);
  assert.ok(Math.abs(coarse.speedMps - fine.speedMps) < 0.02);
  assert.ok(Math.abs(coarse.distanceM - fine.distanceM) < 0.2);

  const hidden = createRiderState(100, 9);
  step(hidden, 200, 3_600, constantCourse(0));
  assert.ok(hidden.distanceM < 100 + 9 * 6, 'an hour-long gap simulates only a few seconds');
  step(hidden, 200, Number.NaN, constantCourse(0));
  assert.ok(Number.isFinite(hidden.distanceM));
});

test('riding position changes drag only a little: tucked is a bit faster, out of the saddle a bit slower', () => {
  const hoods = dragAreaFactor(5.5, 200, 0, 75);
  assert.equal(hoods, 1, 'steady tempo on the flat is the hoods');
  const drops = dragAreaFactor(25 / 3.6, 300, 0, 75);
  const tuck = dragAreaFactor(14, 0, -0.05, 75);
  const seatedClimb = dragAreaFactor(4, 250, 0.06, 75);
  const standing = dragAreaFactor(4, 400, 0.07, 75);
  const sprint = dragAreaFactor(12, 1000, 0, 75);
  assert.ok(tuck < drops && drops < hoods && hoods < seatedClimb && seatedClimb < standing, `${tuck} ${drops} ${seatedClimb} ${standing}`);
  for (const factor of [drops, tuck, seatedClimb, standing, sprint]) assert.ok(factor >= 0.88 && factor <= 1.08, `factor ${factor}`);
  assert.ok(Math.abs(dragAreaFactor(11.5, 0, 0, 75) - 1) < 0.01, 'freewheeling on the flat stays on the hoods');
});

test('drag changes smoothly with speed, so one-second recorder steps and per-frame steps agree', () => {
  for (let v = 0; v < 20; v += 0.05) {
    assert.ok(Math.abs(dragAreaFactor(v + 0.05, 300, 0, 75) - dragAreaFactor(v, 300, 0, 75)) < 0.01, `jump at ${v} m/s`);
    assert.ok(Math.abs(dragAreaFactor(v + 0.05, 0, -0.05, 75) - dragAreaFactor(v, 0, -0.05, 75)) < 0.01, `jump at ${v} m/s coasting`);
  }
});

test('a steady flat ride covers about the same distance as with fixed drag', () => {
  const course = constantCourse(0);
  const fixed = { ...riderPhysics(75), wheelInertiaKg: 0 };
  const withPositions = createRiderState(1_000);
  const reference = createRiderState(1_000);
  for (let t = 0; t < 1_800; t++) {
    step(withPositions, 200, 1, course);
    // Reference: plain drag (hoods) without wheel inertia, as before positions.
    const a = (0.97 * 200) / Math.max(reference.speedMps, 1) - 0.004 * fixed.massKg * 9.81 - 0.5 * 1.225 * 0.32 * reference.speedMps ** 2;
    reference.speedMps = Math.max(0, reference.speedMps + (a / fixed.massKg));
    reference.distanceM += reference.speedMps;
  }
  const ratio = (withPositions.distanceM - 1_000) / (reference.distanceM - 1_000);
  assert.ok(Math.abs(ratio - 1) < 0.02, `distance ratio ${ratio}`);
});

test('a fast steady ride on the drops is only slightly further than with fixed drag', () => {
  const course = constantCourse(0);
  const physics = riderPhysics(75);
  const withPositions = createRiderState(1_000);
  const reference = createRiderState(1_000);
  for (let t = 0; t < 1_800; t++) {
    step(withPositions, 300, 1, course, physics);
    const a = (0.97 * 300) / Math.max(reference.speedMps, 1) - 0.004 * physics.massKg * 9.81 - 0.5 * 1.225 * 0.32 * reference.speedMps ** 2;
    for (let k = 0; k < 30; k++) {
      reference.speedMps = Math.max(0, reference.speedMps + a / physics.massKg / 30);
      reference.distanceM += reference.speedMps / 30;
    }
  }
  assert.ok(dragAreaFactor(withPositions.speedMps, 300, 0, 75) < 0.96, 'the rider is on the drops, so position drag applies');
  const ratio = (withPositions.distanceM - 1_000) / (reference.distanceM - 1_000);
  assert.ok(ratio > 1 && ratio < 1.025, `distance ratio ${ratio}`);
});

test('a lap of Lakeside Loop at steady power covers about the same distance as with fixed drag', () => {
  const physics = riderPhysics(75);
  const fixed = { ...physics, wheelInertiaKg: 0 };
  const withPositions = createRiderState(0);
  const reference = createRiderState(0);
  for (let t = 0; t < 1_500; t++) {
    step(withPositions, 230, 1, lakesideLoop, physics);
    // Reference: the same course with drag fixed at the hoods, the model before positions.
    const g = gradientAt(reference.distanceM);
    const angle = Math.atan(g);
    const a = ((0.97 * 230) / Math.max(reference.speedMps, 1) - 0.004 * fixed.massKg * 9.81 * Math.cos(angle) - fixed.massKg * 9.81 * Math.sin(angle) - 0.5 * 1.225 * 0.32 * reference.speedMps ** 2) / fixed.massKg;
    for (let k = 0; k < 30; k++) {
      reference.speedMps = Math.max(0, reference.speedMps + a / 30);
      reference.distanceM += reference.speedMps / 30;
    }
  }
  const ratio = withPositions.distanceM / reference.distanceM;
  assert.ok(Math.abs(ratio - 1) < 0.03, `distance ratio ${ratio}`);
});

test('drag factors stay smooth across gradient and power too, and use the rider weight', () => {
  for (let g = -0.08; g < 0.1; g += 0.001) assert.ok(Math.abs(dragAreaFactor(4, 400, g + 0.001, 75) - dragAreaFactor(4, 400, g, 75)) < 0.01, `jump at ${g}`);
  for (let w = 0; w < 1_000; w += 2) assert.ok(Math.abs(dragAreaFactor(5, w + 2, 0.06, 75) - dragAreaFactor(5, w, 0.06, 75)) < 0.01, `jump at ${w} W`);
  assert.ok(Math.abs(dragAreaFactor(14, 0, -0.05, 75) - 0.9) < 0.01, 'tuck');
  assert.ok(Math.abs(dragAreaFactor(4, 400, 0.07, 75) - 1.07) < 0.01, 'out of the saddle');
  assert.ok(dragAreaFactor(4, 300, 0.07, 60) > dragAreaFactor(4, 300, 0.07, 95), 'the same watts stand up a lighter rider');
});

test('wheel inertia makes the same power accelerate a little more slowly', () => {
  const heavyWheels = acceleration(5, 300, 0, riderPhysics(75));
  const noInertia = acceleration(5, 300, 0, { ...riderPhysics(75), wheelInertiaKg: 0 });
  assert.ok(heavyWheels < noInertia && heavyWheels > noInertia * 0.97);
});

test('the course map is a closed loop as long as the lap on every route', () => {
  for (const course of Object.values(COURSES)) {
    const points = courseOutline(course);
    assert.equal(points.length, 2 * (Math.round(course.lengthM / 20) + 1), course.name);
    assert.ok(points.every(Number.isFinite), course.name);
    assert.ok(Math.hypot(points.at(-2)! - points[0], points.at(-1)! - points[1]) < 1e-6, `${course.name} closes`);
    let length = 0, furthest = 0;
    for (let i = 2; i < points.length; i += 2) {
      length += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
      furthest = Math.max(furthest, Math.hypot(points[i] - points[0], points[i + 1] - points[1]));
    }
    assert.ok(Math.abs(length / course.lengthM - 1) < 0.15, `${course.name} keeps its length: ${length}`);
    assert.ok(furthest > course.lengthM / 8, `${course.name} opens into a loop`);
  }
});
