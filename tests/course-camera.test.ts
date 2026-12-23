import test from 'node:test';
import assert from 'node:assert/strict';

import { courseCamera } from '../lib/ride/course-camera.ts';
import { COURSES, createRiderState, headingAt, lakesideLoop, step } from '../lib/ride/virtual-course.ts';

test('normal speeds share the old 40 km/h framing and descents pull back only slightly', () => {
  const back = (kmh: number) => courseCamera(lakesideLoop)({ distanceM: 0, speedMps: kmh / 3.6 }, 0, false).back;
  assert.ok(Math.abs(back(0) - 9.2) < 0.1);
  assert.equal(back(0), back(30));
  assert.ok(back(50) > back(30) && back(80) - back(30) < 0.7);
});

test('both laps show both sides of the rider and pass the lap line smoothly', () => {
  for (const course of Object.values(COURSES).filter(({ road }) => !road)) {
    for (const kmh of [20, 30, 40]) {
      const camera = courseCamera(course);
      const speedMps = kmh / 3.6;
      let previous = 0;
      let left = 0;
      let right = 0;
      const frames = Math.ceil((course.lengthM * 30) / speedMps);
      for (let i = 0; i <= frames; i++) {
        const distanceM = (i * speedMps) / 30;
        const { yaw } = camera({ distanceM, speedMps }, 1 / 30, false);
        const angle = ((headingAt(distanceM, course) - yaw) * 180) / Math.PI;
        assert.ok(Math.abs(angle) < 45);
        if (i) assert.ok(Math.abs(yaw - previous) < 0.01);
        if (angle > 10) left++;
        if (angle < -10) right++;
        previous = yaw;
      }
      assert.ok(left > frames / 4 && right > frames / 4);
    }
  }
});

test('between real houses the camera stays over the street it came along', () => {
  const course = COURSES.drammen;
  const camera = courseCamera(course);
  const rider = createRiderState(0, 5);
  const trail: Array<[number, number]> = [];
  let x = 0, z = 0, previous: number | undefined, worst = 0;
  while (rider.distanceM < course.lengthM) {
    const before = rider.distanceM;
    step(rider, 220, 1 / 30, course);
    const heading = headingAt((before + rider.distanceM) / 2, course), run = rider.distanceM - before;
    x += Math.sin(heading) * run;
    z -= Math.cos(heading) * run;
    trail.push([x, z]);
    const { yaw, back } = camera(rider, 1 / 30, false);
    if (previous !== undefined) assert.ok(Math.abs(yaw - previous) < 0.05);
    previous = yaw;
    if (trail.length < 200) continue;
    const eye = [x - Math.sin(yaw) * back, z + Math.cos(yaw) * back];
    worst = Math.max(worst, Math.min(...trail.slice(-200).map(([u, v]) => Math.hypot(u - eye[0], v - eye[1]))));
  }
  assert.ok(worst < 2.6, `${worst.toFixed(2)} m from the street`);
});

test('a straight settles behind, pause holds and a jump resets', () => {
  const course = { ...lakesideLoop };
  const camera = courseCamera(course);
  const rider = { distanceM: 100, speedMps: 10 };
  const bend = camera(rider, 0, false);
  assert.ok(Math.abs(bend.yaw) > 0.3);
  course.bends = [];
  assert.deepEqual(camera(rider, 2, true), bend);
  assert.ok(Math.abs(camera(rider, 3, false).yaw) < Math.PI / 60);
  course.bends = lakesideLoop.bends;
  rider.distanceM += 100;
  assert.deepEqual(camera(rider, 0.01, false), courseCamera(course)(rider, 0, false));
});

test('the moving camera follows the same line at 30 and 120 fps', () => {
  function run(fps: number) {
    const camera = courseCamera(lakesideLoop);
    const frame = (t: number) => camera({ distanceM: t * 10, speedMps: 10 }, 1 / fps, false);
    let view = frame(0);
    for (let i = 1; i <= fps * 14; i++) view = frame(i / fps);
    return view;
  }
  assert.ok(Math.abs(run(30).yaw - run(120).yaw) < 0.003);
});

test('company eases the camera back, up and toward them, and away again', () => {
  const camera = courseCamera(lakesideLoop);
  const rider = { distanceM: 100, speedMps: 8 };
  const alone = camera(rider, 0, false);
  const first = camera(rider, 1 / 60, false, { near: 1, behindM: 4, sideM: -0.8 });
  assert.ok(first.back - alone.back < 0.1 && first.lift < 0.05, 'no jump');
  const close = camera(rider, 8, false, { near: 1, behindM: 4, sideM: -0.8 });
  assert.ok(close.back - alone.back > 2 && close.lift > 1.2 && close.side < -0.3);
  const after = camera(rider, 8, false);
  assert.ok(Math.abs(after.back - alone.back) < 0.01 && after.lift < 0.01 && Math.abs(after.side) < 0.01);
});

test('a reset forgets the view after a short jump along the road', () => {
  const camera = courseCamera(lakesideLoop);
  camera({ distanceM: 100, speedMps: 8 }, 0, false);
  camera.reset();
  const rider = { distanceM: 112, speedMps: 8 };
  assert.deepEqual(camera(rider, 0.01, false), courseCamera(lakesideLoop)(rider, 0, false));
});

test('with company the camera follows a bend closely enough to see both riders', () => {
  for (const id of ['lakeside', 'riverside', 'world'] as const) {
    const course = COURSES[id];
    const view = courseCamera(course);
    let hidden = 0, seconds = 0;
    for (let distanceM = 0; distanceM < course.lengthM; distanceM += 2) {
      const { yaw, side, back } = view({ ...createRiderState(distanceM, 8) }, 0.25, false, { near: 1, behindM: 0, sideM: 0.84 });
      const angle = headingAt(distanceM, course) - yaw;
      // The leader, 2.5 m ahead and 0.84 m to the right, as the camera sees them beside the follower.
      const across = 0.84 * Math.cos(angle) + 2.5 * Math.sin(angle), away = 2.5 * Math.cos(angle) - 0.84 * Math.sin(angle);
      if (Math.abs(side + ((across - side) * back) / (back + away)) < 0.42) hidden += 1;
      seconds += 1;
    }
    assert.ok(hidden / seconds < 0.05, `${id}: ${hidden} of ${seconds}`);
  }
});
