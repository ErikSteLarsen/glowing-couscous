/**
 * The course view's own rider: it rides the shared bike model every frame from live power, so speed
 * changes smoothly instead of once a second, and is pulled gently toward the recorder's position,
 * which alone decides the ride's distance. Pure module; the view owns timing.
 */
import { riderPhysics, step, type RiderState, type VirtualCourse } from './virtual-course.ts';

/** The view's rider drifts back to the recorder's position over about this many seconds. */
const CATCH_UP_SEC = 2;
/** Further apart than this (a resume, a changed route, a hidden tab) the view jumps to the recorder. */
export const SNAP_M = 25;

export type RecorderPosition = {
  /** Where the recorder has the rider now (its last second carried forward at its speed). */
  distanceM: number;
  speedMps: number;
  /** Paused, or no running clock yet: the rider sits exactly where the recorder has them. */
  holding: boolean;
  paused: boolean;
  /** Live power; null without a power source (the recorder then moves the rider on trainer speed). */
  powerWatts: number | null;
  riderKg: number | null;
  /** Whole seconds without power, as the recorder counts them. */
  unpoweredSec: number;
};

/**
 * Advances the view's rider by `dtSec`. While riding it never moves backwards, so a slowing rider
 * never slides back. `dtSec` of 0 (the animation is stopped) just follows the recorder.
 * Mutates and returns `state`.
 */
export function followRecorder(state: RiderState, recorder: RecorderPosition, dtSec: number, course: VirtualCourse): RiderState {
  if (recorder.holding) {
    state.distanceM = recorder.distanceM;
    state.speedMps = recorder.paused ? 0 : recorder.speedMps;
    return state;
  }
  if (Math.abs(recorder.distanceM - state.distanceM) > SNAP_M) {
    state.distanceM = recorder.distanceM;
    state.speedMps = recorder.speedMps;
    return state;
  }
  if (recorder.powerWatts === null || !(dtSec > 0)) {
    state.distanceM = Math.max(state.distanceM, recorder.distanceM);
    state.speedMps = recorder.speedMps;
    return state;
  }
  const before = state.distanceM;
  step(state, recorder.powerWatts, dtSec, course, riderPhysics(recorder.riderKg), recorder.unpoweredSec);
  const pull = Math.min(1, dtSec / CATCH_UP_SEC);
  state.distanceM = Math.max(before, state.distanceM + (recorder.distanceM - state.distanceM) * pull);
  state.speedMps = Math.max(0, state.speedMps + (recorder.speedMps - state.speedMps) * pull * 0.5);
  return state;
}
