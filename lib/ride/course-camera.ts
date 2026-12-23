import { SNAP_M } from './course-follow.ts';
import { gradientAt, headingAt, type RiderState, type VirtualCourse } from './virtual-course.ts';

/** Riders close by: how much they matter (0 to 1), how far behind, and how far to the side, metres. */
export type Company = { near: number; behindM: number; sideM: number };
const ALONE: Company = { near: 0, behindM: 0, sideM: 0 };

export function courseCamera(course: VirtualCourse) {
  let lastDistance: number | undefined;
  let yaw = 0;
  let pitch = 0;
  let back = 0;
  // Room made for company: further back, higher and toward them.
  let further = 0;
  let lift = 0;
  let side = 0;
  // With company it swings less wide in bends, or riders close together hide each other.
  let tight = 0;

  function update({ distanceM, speedMps }: RiderState, dt: number, paused: boolean, company: Company = ALONE) {
    const reset = lastDistance === undefined || Math.abs(distanceM - lastDistance) > SNAP_M;
    if (reset || !paused) {
      lastDistance = distanceM;
      const ease = (from: number, to: number, rate: number) => reset ? to : to + (from - to) * Math.exp(-rate * dt);
      // Trail by metres so even slow climbs show the rider in profile.
      // Between real houses it follows the street instead, so it never cuts a corner through a wall.
      tight = ease(tight, company.near, 1);
      const [near, far] = course.road ? [2, 9] : [12 - 10 * tight, 48 - 40 * tight];
      const trailing = (headingAt(distanceM - near, course) + headingAt(distanceM - far, course)) / 2;
      // Limit the extra damping lag to about five metres on fast descents.
      yaw = ease(yaw, trailing, Math.max(2.5, speedMps / 5));
      pitch = ease(pitch, Math.atan(gradientAt(distanceM, course)), 3);
      const fast = Math.max(0, Math.min(1, (speedMps * 3.6 - 35) / 20));
      back = ease(back, 9.2 + 0.6 * fast * fast * (3 - 2 * fast), 1.25);
      further = ease(further, company.near * 1.2 + 0.3 * Math.max(0, company.behindM), 1);
      lift = ease(lift, company.near * 0.9 + 0.12 * Math.max(0, company.behindM), 1);
      side = ease(side, company.sideM * 0.4, 1);
    }
    return { yaw, pitch, back: back + further, lift, side };
  }
  /** After a jump along the road the next view starts fresh. */
  return Object.assign(update, { reset() { lastDistance = undefined; } });
}
