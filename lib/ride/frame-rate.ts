/** How often the course is drawn. 60 is the most the app ever draws, also on faster screens. */
export const FRAME_RATES = [30, 60] as const;
export type FrameRate = (typeof FRAME_RATES)[number];

const storageKey = 'tempo.ride.frameRate';
const listeners = new Set<() => void>();
let chosen: FrameRate | undefined;

export function readFrameRate(): FrameRate {
  if (!chosen) {
    chosen = 60;
    try { if (localStorage.getItem(storageKey) === '30') chosen = 30; } catch { /* Storage is optional during a ride. */ }
  }
  return chosen;
}

export function setFrameRate(rate: FrameRate) {
  chosen = rate;
  try { localStorage.setItem(storageKey, String(rate)); } catch { /* Keep in memory. */ }
  for (const listener of listeners) listener();
}

export function subscribeFrameRate(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Screens report a frame a little early or late. */
const JITTER_MS = 1.5;

/** Says which of the screen's frames to draw, so that they average no more than `rate` a second. */
export function framePacer() {
  let next = -Infinity;
  return (nowMs: number, rate: FrameRate) => {
    if (nowMs < next - JITTER_MS) return false;
    const interval = 1000 / rate;
    // After a pause or a slow frame, start again from now instead of catching up.
    next = nowMs - next > interval ? nowMs + interval : next + interval;
    return true;
  };
}

/**
 * Seconds to move the picture on by. A frame's timestamp can be earlier than a clock read made just before
 * it was asked for, as after a slow build, and a stall is no reason to leap.
 */
export function frameSeconds(nowMs: number, lastMs: number): number {
  return Math.min(0.25, Math.max(0, (nowMs - lastMs) / 1000));
}
