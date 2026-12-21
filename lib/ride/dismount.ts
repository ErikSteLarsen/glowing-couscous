// A partial dismount can reverse in place. Once parked, depart along a forward arc.
// `wait` is the time without power before getting off, `settle` the part of it spent at a standstill.
export const stopTiming = { wait: 3, settle: 0.8, walk: 3.6, park: 8.6, idle: 10.9 };
export const riding = { seconds: 0, rate: 0, waiting: 0, unpowered: 0, returning: false };

/** Collect the bike briskly, walk it back at a walking pace, then swing on unhurried. */
function resumeRate({ seconds, returning }: typeof riding) {
  if (!returning) return -1.25;
  // Step in and take hold, then pull the bike upright more slowly.
  if (seconds > stopTiming.park + 0.95) return -2.4;
  if (seconds > stopTiming.park) return -1.6;
  if (seconds > stopTiming.walk) return -0.95;
  return seconds > 0.95 ? -0.86 : -1.25;
}

export function advanceStop(state: typeof riding, speedMps: number, powerWatts: number, paused: boolean, dt: number) {
  const stopped = paused || (powerWatts <= 0 && speedMps < (state.seconds ? 0.45 : 0.12));
  const waiting = stopped ? Math.min(stopTiming.settle, state.waiting + dt) : 0;
  const unpowered = paused || powerWatts <= 0 ? Math.min(stopTiming.wait, state.unpowered + dt) : 0;
  if (!state.seconds && (waiting < stopTiming.settle || unpowered < stopTiming.wait)) return { ...riding, waiting, unpowered };

  const target = stopped ? 1 : resumeRate(state);
  const rate = state.rate + Math.max(-10 * dt, Math.min(10 * dt, target - state.rate));
  const seconds = Math.max(0, Math.min(stopTiming.idle, state.seconds + rate * dt));
  const returning = seconds > 0 && (state.returning || (!stopped && state.seconds >= stopTiming.park));
  return { waiting, unpowered, seconds, returning, rate: seconds === 0 || seconds === stopTiming.idle ? 0 : rate };
}

export const walkLength = 4.75;

/** Steps are even in time, while the bike eases in and out of motion. */
export function walkPhase(seconds: number, start = stopTiming.walk) {
  return Math.min(1, Math.max(0, (seconds - start) / (stopTiming.park - start)));
}

export function walkProgress(p: number) {
  const ramp = 0.15;
  const s = Math.min(p, 1 - p) / ramp;
  if (s >= 1) return (p - ramp / 2) / (1 - ramp);
  const d = ramp * (s ** 3 - s ** 4 / 2) / (1 - ramp);
  return p < 0.5 ? d : 1 - d;
}

// Two forward walks plus the first loaded downstroke. Only the renderer
// uses this offset. The recorder continues to own the actual ride distance.
export function pushDistance(seconds: number) {
  // A planted-foot scoot: the bike surges, then eases into the first stroke.
  const u = Math.max(0, 1 - seconds / 0.95);
  return 0.7 * (2 * u * u - u * u * u);
}

/** How fast the push leaves the bike rolling as the last foot clips in. */
export const pushSpeed = 0.92;

export function departureDistance(seconds: number) {
  return 2 * walkLength * (1 - walkProgress(walkPhase(seconds))) + pushDistance(seconds);
}
