/** How far the wall clock may run ahead of the monotonic clock before the ride clock follows it. */
const RESYNC_MS = 5000;

type ClockSources = { wall: () => number; monotonic: () => number };

/**
 * A ride clock in whole epoch milliseconds that never goes backwards. It advances with the monotonic clock
 * (`performance.now()`), so changing the system time does not add or remove ride time. When the wall clock runs
 * ahead by more than a few seconds (the computer slept and the monotonic clock paused, or the time was set
 * forward) the clock jumps forward to it; the recorder treats that jump as a gap, not ride time. A wall clock set
 * backwards is ignored.
 */
export function createRideClock({ wall, monotonic }: ClockSources = { wall: () => Date.now(), monotonic: () => performance.now() }) {
  let wallAnchor = wall();
  let monotonicAnchor = monotonic();
  return () => {
    // Whole milliseconds: checkpoints store the recorder's clock anchors as integers.
    const steady = Math.floor(wallAnchor + (monotonic() - monotonicAnchor));
    const now = wall();
    if (now - steady <= RESYNC_MS) return steady;
    wallAnchor = now;
    monotonicAnchor = monotonic();
    return now;
  };
}

/**
 * Calls `onTick` every `intervalMs` from a dedicated worker when one can start. Hidden tabs throttle page timers to
 * once a minute, but not worker timers, so a ride in a background tab keeps its 1 Hz clock. Falls back to a page
 * interval. Returns a stop function.
 */
export function startRideTicker(onTick: () => void, intervalMs: number): () => void {
  if (typeof Worker === 'function' && typeof Blob === 'function' && typeof URL.createObjectURL === 'function') {
    try {
      const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${intervalMs});`], { type: 'text/javascript' }));
      const worker = new Worker(url);
      worker.onmessage = () => onTick();
      return () => {
        worker.terminate();
        URL.revokeObjectURL(url);
      };
    } catch {
      // A blocked worker leaves the page interval below.
    }
  }
  const interval = window.setInterval(onTick, intervalMs);
  return () => window.clearInterval(interval);
}

let pageClock: (() => number) | null = null;

/** This page's ride clock, created on first use. */
export function rideNow(): number {
  pageClock ??= createRideClock();
  return pageClock();
}
