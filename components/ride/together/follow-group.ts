/** Decides what a ride does about its group each second. Pure; the hook owns the connection and the ride. */
import { slotBehindM } from '../../../lib/ride-together/formation.ts';
import { keepWithGroup } from '../../../lib/ride-together/group.ts';
import { lapGap } from '../../../lib/ride-together/room.ts';

type Place = { roadM: number; speedMps: number };

export type GroupShift = {
  /** How far to move the rider's place on the road. */
  metres: number;
  /** Put there at once; otherwise the metres are covered over the next second. */
  hop: boolean;
};

/** The ask for `askedId` was accepted: the rider is now in that rider's group, behind its leader. */
export function joined(askedId: number, group: readonly number[], ownId: number | null): boolean {
  return ownId !== null && group.includes(askedId) && group.indexOf(ownId) > 0;
}

/**
 * The move for this second, or null to leave the rider where they are: while paused or offline, alone, leading, or
 * without news of the leader. A rider who was just let in (`arriving`) is put in their place at once.
 */
export function groupShift({ running, online, ownId, group, arriving, own, leader, lapM }: {
  running: boolean;
  online: boolean;
  ownId: number | null;
  /** Leader first. */
  group: readonly number[];
  arriving: boolean;
  own: Place;
  leader: Place | null;
  lapM: number;
}): GroupShift | null {
  const place = ownId === null ? -1 : group.indexOf(ownId);
  if (!running || !online || place < 1 || !leader) return null;
  if (arriving) return { metres: lapGap(own.roadM, leader.roadM, lapM) - slotBehindM(place), hop: true };
  const move = keepWithGroup({ roadM: own.roadM, speedMps: own.speedMps, leaderRoadM: leader.roadM, leaderSpeedMps: leader.speedMps, place, lapM });
  return move.kind === 'stay' ? null : { metres: move.metres, hop: move.kind === 'hop' };
}
