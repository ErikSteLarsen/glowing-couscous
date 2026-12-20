// Seconds along one reversible path. Reversing preserves every contact point.
export const stopTiming = { wait: 1.7, walk: 2.6, park: 5.6, idle: 7 };
export const riding = { seconds: 0, rate: 0, waiting: 0 };

export function advanceStop(state: typeof riding, speedMps: number, powerWatts: number, paused: boolean, dt: number) {
  const stopped = paused || (powerWatts <= 0 && speedMps < (state.seconds ? 0.45 : 0.12));
  const waiting = stopped ? Math.min(stopTiming.wait, state.waiting + dt) : 0;
  if (!state.seconds && waiting < stopTiming.wait) return { ...riding, waiting };

  const target = stopped ? 1 : -1.25;
  const rate = state.rate + Math.max(-10 * dt, Math.min(10 * dt, target - state.rate));
  const seconds = Math.max(0, Math.min(stopTiming.idle, state.seconds + rate * dt));
  return { waiting, seconds, rate: seconds === 0 || seconds === stopTiming.idle ? 0 : rate };
}
