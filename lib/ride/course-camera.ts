import { SNAP_M } from './course-follow.ts';
import { gradientAt, headingAt, type RiderState, type VirtualCourse } from './virtual-course.ts';

export function courseCamera(course: VirtualCourse) {
  let lastDistance: number | undefined;
  let yaw = 0;
  let pitch = 0;
  let back = 0;

  return ({ distanceM, speedMps }: RiderState, dt: number, paused: boolean) => {
    const reset = lastDistance === undefined || Math.abs(distanceM - lastDistance) > SNAP_M;
    if (reset || !paused) {
      lastDistance = distanceM;
      const ease = (from: number, to: number, rate: number) => reset ? to : to + (from - to) * Math.exp(-rate * dt);
      // Trail by metres so even slow climbs show the rider in profile.
      // Between real houses it follows the street instead, so it never cuts a corner through a wall.
      const [near, far] = course.road ? [2, 9] : [12, 48];
      const trailing = (headingAt(distanceM - near, course) + headingAt(distanceM - far, course)) / 2;
      // Limit the extra damping lag to about five metres on fast descents.
      yaw = ease(yaw, trailing, Math.max(2.5, speedMps / 5));
      pitch = ease(pitch, Math.atan(gradientAt(distanceM, course)), 3);
      const fast = Math.max(0, Math.min(1, (speedMps * 3.6 - 35) / 20));
      back = ease(back, 9.2 + 0.6 * fast * fast * (3 - 2 * fast), 1.25);
    }
    return { yaw, pitch, back };
  };
}
