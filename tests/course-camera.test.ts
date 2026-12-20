import test from 'node:test';
import assert from 'node:assert/strict';

import { courseCamera } from '../lib/ride/course-camera.ts';
import { COURSES, headingAt, lakesideLoop } from '../lib/ride/virtual-course.ts';

test('normal speeds share the old 40 km/h framing and descents pull back only slightly', () => {
  const back = (kmh: number) => courseCamera(lakesideLoop)({ distanceM: 0, speedMps: kmh / 3.6 }, 0, false).back;
  assert.ok(Math.abs(back(0) - 9.2) < 0.1);
  assert.equal(back(0), back(30));
  assert.ok(back(50) > back(30) && back(80) - back(30) < 0.7);
});

test('both laps show both sides of the rider and pass the lap line smoothly', () => {
  for (const course of Object.values(COURSES)) {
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
