/**
 * Keeps a rider with their group. Everyone rides their own watts, distance and speed; only the place on the road is
 * moved, a little each second, so friends of different strength stay together. Pure module.
 */
import { slotBehindM } from './formation.ts';
import { lapGap } from './room.ts';

/** Further from the group than this the rider is put back at once instead of gliding. */
export const HOP_M = 40;
const PULL_PER_SEC = 0.35;
/** The most a rider is carried forward, m/s, on top of the leader's speed difference. */
const MAX_PULL_MPS = 4;

export type GroupMove =
  | { kind: 'stay' }
  /** Move the rider's place on the road by this much over the next second. */
  | { kind: 'glide'; metres: number }
  /** Put the rider here at once. */
  | { kind: 'hop'; metres: number };

const stay: GroupMove = { kind: 'stay' };

/** Called once a second for everyone but the leader. `place` is the rider's index in the group, leader 0. */
export function keepWithGroup({ roadM, speedMps, leaderRoadM, leaderSpeedMps, place, lapM }: {
  roadM: number; speedMps: number; leaderRoadM: number; leaderSpeedMps: number; place: number; lapM: number;
}): GroupMove {
  const away = lapGap(roadM, leaderRoadM, lapM) - slotBehindM(place);
  // Nobody is held at a standstill because the leader stopped; they meet again when the leader rides on.
  if (leaderSpeedMps < 0.5) return stay;
  if (Math.abs(away) > HOP_M) return { kind: 'hop', metres: away };
  const pull = Math.max(-MAX_PULL_MPS, Math.min(MAX_PULL_MPS, away * PULL_PER_SEC));
  return { kind: 'glide', metres: Math.max(-speedMps, leaderSpeedMps - speedMps + pull) };
}
