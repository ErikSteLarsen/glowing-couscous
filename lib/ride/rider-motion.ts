/**
 * Where the drawn rider is, frame by frame. Only the picture uses this distance:
 * the recorder continues to own the actual ride distance.
 * Pure module (no three.js).
 */

import { advanceStop, departureDistance, pushSpeed, riding } from './dismount.ts';

export function riderMotion() {
  let stop = riding;
  let distance: number | undefined;
  let glide = 0, chase = 5;
  // One object, rewritten every frame.
  const motion = { stop, resting: false, glide, advance: 0, distanceM: 0, speedMps: 0 };
  return {
    /** Frames stopped (hidden tab, view scrolled away): start again where the ride is now, not chase it. */
    reset() {
      distance = undefined;
    },
    /** The rider was moved along the road: the drawn place moves with them instead of catching up. */
    shift(metres: number) {
      if (distance !== undefined) distance += metres;
    },
    advance(frame: { distanceM: number; speedMps: number; powerWatts: number }, dt: number, paused: boolean) {
      const previous = stop;
      stop = advanceStop(stop, frame.speedMps, frame.powerWatts, paused, dt);
      const resting = paused || stop.waiting > 0 || stop.seconds > 0;
      // The trainer can already be advancing during remount. Keep feet anchored
      // and repay the visual distance gradually once clipped in.
      distance ??= frame.distanceM;
      if (previous.returning && !stop.seconds) {
        distance += departureDistance(0);
        glide = pushSpeed;
        chase = 0;
      }
      // Roll on from the push and build up to the ride's speed, never stalling
      // between the scoot and the first strokes or leaping to full pace.
      if (resting || frame.powerWatts <= 0) glide = 0;
      if (glide) {
        const cruise = Math.max(frame.speedMps, 1.6);
        glide = Math.min(cruise, glide + 2.5 * dt);
        distance += glide * dt;
        if (glide === frame.speedMps || distance - frame.distanceM > 18) glide = 0;
      } else if (!stop.seconds) {
        const gap = frame.distanceM - distance;
        const step = frame.speedMps * dt;
        if (gap < 0 && gap > -20) distance += step * 0.8;
        else if (gap > step + 0.1) {
          // After a remount the catch-up builds gently instead of lurching.
          chase = Math.min(5, chase + 0.8 * dt);
          distance += Math.min(gap, step + Math.min(chase, gap * 0.6) * dt);
        }
        else distance = frame.distanceM;
      }
      const advance = stop.returning ? departureDistance(stop.seconds) : 0;
      motion.stop = stop;
      motion.resting = resting;
      motion.glide = glide;
      motion.advance = advance;
      motion.distanceM = distance + advance;
      motion.speedMps = resting ? 0 : frame.speedMps;
      return motion;
    },
  };
}
