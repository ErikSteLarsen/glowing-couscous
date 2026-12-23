/**
 * Where each rider sits in a group. Everything follows from the group's order, the rider's number and server time,
 * so every screen draws the same bunch without a single extra message. Pure module.
 */

/** Metres between one rider's place and the next. Two staggered files, so riders in the same file are 3.8 m apart. */
const SPACING_M = 1.9;
const FIRST_GAP_M = 2.5;
/** Half the distance between the two files, metres. */
const FILE_M = 0.42;

/** Metres behind the leader for a place in the group; 0 is the leader. */
export const slotBehindM = (place: number) => (place <= 0 ? 0 : FIRST_GAP_M + (place - 1) * SPACING_M);
/** Sideways place from the middle of the group, metres, positive to the right. */
export const slotSideM = (place: number) => (place % 2 ? -FILE_M : FILE_M);

export type Drift = { sideM: number; alongM: number };

/**
 * The small wandering of someone holding a wheel: slow sines with periods that never line up. At most 0.17 m
 * sideways and 0.3 m along the road, so two files never touch.
 */
export function drift(riderId: number, serverMs: number, out: Drift = { sideM: 0, alongM: 0 }): Drift {
  const t = serverMs / 1000, phase = (riderId % 997) * 2.399;
  out.sideM = 0.11 * Math.sin(t / 2.3 + phase) + 0.06 * Math.sin(t / 0.97 + phase * 1.7);
  out.alongM = 0.2 * Math.sin(t / 3.7 + phase * 1.3) + 0.1 * Math.sin(t / 1.9 + phase * 0.6);
  return out;
}
