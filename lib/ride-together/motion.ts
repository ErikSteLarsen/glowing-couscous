/**
 * How a rider's movement travels between devices. The sender describes its movement (distance, speed,
 * acceleration, at a server time) and everyone predicts it to the present with the same formula, so a
 * description stays right until the rider's effort changes. The sender runs that prediction too and speaks up as
 * soon as it drifts from the truth. Pure module; callers own the clock.
 */

export type Motion = {
  /** Total distance on the course, metres, not wrapped. */
  distanceM: number;
  speedMps: number;
  accelMps2: number;
  /** Server time this describes, ms. */
  atMs: number;
  paused: boolean;
  /** Counts the rider's jumps along the road; a new number is shown at once, not slid to. */
  hop: number;
};

/** An acceleration fades over about this long: nobody keeps speeding up at the same rate. */
const ACCEL_FADE_SEC = 1.5;
/** Without news for this long a rider coasts no further. */
export const COAST_SEC = 6;

/** Where the described rider is at `nowMs`. */
export function predict(motion: Motion, nowMs: number): number {
  if (motion.paused) return motion.distanceM;
  const t = Math.min(COAST_SEC, Math.max(0, (nowMs - motion.atMs) / 1000));
  const gained = motion.accelMps2 * ACCEL_FADE_SEC * (t - ACCEL_FADE_SEC * (1 - Math.exp(-t / ACCEL_FADE_SEC)));
  return motion.distanceM + Math.max(0, motion.speedMps * t + gained);
}

export function predictSpeed(motion: Motion, nowMs: number): number {
  if (motion.paused) return 0;
  const t = (nowMs - motion.atMs) / 1000;
  if (t > COAST_SEC) return 0;
  return Math.max(0, motion.speedMps + motion.accelMps2 * ACCEL_FADE_SEC * (1 - Math.exp(-Math.max(0, t) / ACCEL_FADE_SEC)));
}

/** Others may see the rider this far off before a new description goes out. */
const DRIFT_M = 0.3;
const SPEED_DRIFT_MPS = 0.4;
const MIN_INTERVAL_MS = 200;
const HEARTBEAT_MS = 3000;
/** A group carrying a rider along faster or slower than their own speed counts from this much. */
const CARRIED_MPS = 0.5;
const PAUSED_HEARTBEAT_MS = 5000;

export type OwnPosition = { distanceM: number; speedMps: number; paused: boolean; hop?: number };

/** Decides when the rider's own movement needs describing again. */
export function createMotionReporter() {
  let sent: Motion | null = null;
  let last: { distanceM: number; speedMps: number; atMs: number; hop: number } | null = null;
  let accel = 0;
  // How much faster the place on the road moves than the rider's own speed, as when a group pulls them along.
  let carried = 0;
  return {
    /** The description to send now, or null while the last one still holds. `nowMs` is server time. */
    next(own: OwnPosition, nowMs: number): Motion | null {
      const dt = last ? (nowMs - last.atMs) / 1000 : 0;
      if (own.paused) accel = 0;
      else if (last && dt > 0 && dt < 3) accel += ((own.speedMps - last.speedMps) / dt - accel) * (1 - Math.exp(-dt / 0.6));
      else if (dt >= 3) accel = 0;
      const hop = own.hop ?? 0;
      if (!own.paused && last && last.hop === hop && dt > 0 && dt < 3) {
        carried += ((own.distanceM - last.distanceM) / dt - own.speedMps - carried) * (1 - Math.exp(-dt / 1.5));
      } else carried = 0;
      last = { distanceM: own.distanceM, speedMps: own.speedMps, atMs: nowMs, hop };
      const speed = own.paused ? 0 : Math.max(0, own.speedMps + (Math.abs(carried) > CARRIED_MPS ? carried : 0));
      if (sent) {
        const since = nowMs - sent.atMs;
        const changed = own.paused !== sent.paused || hop !== sent.hop;
        const drifted = Math.abs(predict(sent, nowMs) - own.distanceM) > DRIFT_M
          || Math.abs(predictSpeed(sent, nowMs) - speed) > SPEED_DRIFT_MPS;
        // Server time can step back a little when the clock estimate improves.
        const due = since < 0 || since >= (own.paused ? PAUSED_HEARTBEAT_MS : HEARTBEAT_MS);
        if (!changed && !due && !(drifted && since >= MIN_INTERVAL_MS)) return null;
      }
      sent = {
        distanceM: own.distanceM,
        speedMps: speed,
        accelMps2: Math.max(-4, Math.min(4, accel)),
        atMs: nowMs,
        paused: own.paused,
        hop,
      };
      return sent;
    },
    /** A new connection knows nothing: describe the movement at the next call. */
    reset() { sent = null; },
  };
}

/** A correction is blended in over about this long, so nobody jumps. */
const BLEND_SEC = 0.35;
/** Further off than this (a changed position, a long silence) the rider is simply moved. */
const SNAP_M = 30;

/** Another rider as shown here: the prediction, with each correction blended in. */
export function createRemoteTrack(first: Motion) {
  let motion = first;
  let offset = 0;
  let offsetAt = first.atMs;
  let shown: number | null = null;
  const offsetNow = (nowMs: number) => offset * Math.exp(-Math.max(0, nowMs - offsetAt) / 1000 / BLEND_SEC);
  return {
    receive(next: Motion, nowMs: number) {
      const gap = predict(motion, nowMs) + offsetNow(nowMs) - predict(next, nowMs);
      offset = next.hop !== motion.hop || Math.abs(gap) > SNAP_M ? 0 : gap;
      if (offset === 0) shown = null;
      offsetAt = nowMs;
      motion = next;
    },
    /** Where to draw the rider now. A rider never slides backwards while a correction blends in. */
    distanceAt(nowMs: number): number {
      const at = predict(motion, nowMs) + offsetNow(nowMs);
      shown = shown === null || shown - at > 3 ? at : Math.max(shown, at);
      return shown;
    },
    speedAt: (nowMs: number) => predictSpeed(motion, nowMs),
    get paused() { return motion.paused; },
    /** Milliseconds since the rider last described themselves. */
    ageMs: (nowMs: number) => nowMs - motion.atMs,
  };
}

export type RemoteTrack = ReturnType<typeof createRemoteTrack>;
