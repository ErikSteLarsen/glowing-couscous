import * as T from 'three';
import { riding } from '@/lib/ride/dismount';
import { createRiderPose, updateRiderPose } from '@/lib/ride/rider-pose';
import { defaultLook, type RiderLook } from '@/lib/ride/rider-look';
import { curvatureAt, gradientAt, headingAt, type VirtualCourse } from '@/lib/ride/virtual-course';
import { drift, slotSideM } from '@/lib/ride-together/formation';
import { buildCyclist } from './cyclist';
import { riderStock } from './rider-stock';
import type { roadPath } from './terrain';

/** Another rider to draw. */
export type OtherCyclist = {
  id: number;
  name: string;
  look: RiderLook;
  /** Place on the road, metres, in the same count as the rider's own place. */
  atM: number;
  /** Metres ahead of the rider, negative behind. */
  gapM: number;
  speedMps: number;
  paused: boolean;
  /** Shared power, when the rider shares it. */
  watts: number | null;
  /** Place in the rider's group, leader 0; -1 outside it. */
  slot: number;
};

/** The most riders drawn as cyclists. The others still have their dot and place in the list. */
export const MOST_DRAWN = 10;
export const MOST_NAMED = 5;
const AHEAD_M = 160;
/** The camera follows about nine to thirteen metres back; nobody further behind is in the picture. */
const BEHIND_M = 12;
/** Where a rider on their own holds the road, metres right of the centre line. */
export const SOLO_LANE = 1.22;
/** The middle of a group. Its two files and their wandering stay between the centre line and the edge line. */
export const GROUP_LANE = 1.4;
/** Riders outside the group: where they like to be. To get past they move out toward the middle of the road. */
const HABITS = [1.45, 1.2, 0.95];
/** As far out as anyone goes. */
const VERGE = -2.8;
const OUT_OF_THE_WAY = -99;
/** A stopped rider waits at the edge of the road. */
const WAITING_LANE = 2.5;
/** Riders closer than this sideways and along the road would touch. */
const WIDE_M = 0.7, LONG_M = 3;
/** Room a rider keeps sideways to someone alongside while moving over. */
const CLEAR_M = 0.62;
/** Drawn places further from the truth than this are moved at once: a jump, not a ride. */
const SNAP_M = 5;
/** Riders nearer the camera than this carry their name, metres. */
const NAMED_M = 90;
/** Spare built riders kept for whoever comes back. */
const SPARE = 3;
const RIDER_KG = 75;

/** Watts that hold a speed on a slope, to choose a riding position for someone who shares no power. */
const holdingWatts = (speedMps: number, gradient: number) => Math.max(0, speedMps * (0.21 * speedMps * speedMps + (RIDER_KG + 9) * 9.81 * (gradient + 0.005)));

const keys = new WeakMap<RiderLook, string>();
function lookKey(look: RiderLook) {
  let key = keys.get(look);
  if (!key) keys.set(look, key = Object.values(look).join());
  return key;
}

export type Tag = { id: number; name: string; x: number; y: number; group: boolean };

/**
 * The other riders in the picture. A group rides its two files; everyone else moves over to pass, so nobody
 * rides through anyone. Their rigid parts are shared, and a new rider is built over several frames.
 */
export function peloton(scene: T.Scene, course: VirtualCourse, at: ReturnType<typeof roadPath>) {
  const stock = riderStock();
  const blob = new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(0.2, 1, 1.05);
  const shade = new T.MeshBasicMaterial({ color: '#131429', opacity: 0.45, transparent: true, depthWrite: false });
  blob.userData.shared = shade.userData.shared = true;
  // A triangle of no size, drawn from the start: the riders' shader is then ready before anyone turns up,
  // instead of stalling the frame they appear in.
  const nothing = new T.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) nothing.setAttribute(name, new T.BufferAttribute(new Float32Array(9), 3));
  nothing.userData.shared = true;
  const primer = new T.Mesh(nothing, stock.material);
  primer.frustumCulled = false;
  scene.add(primer);

  type Built = ReturnType<typeof buildCyclist> extends Generator<void, infer Rider> ? Rider : never;
  function seat(look: RiderLook) {
    const hold = stock.borrower();
    const bike = new T.Group();
    const shadow = new T.Mesh(blob, shade);
    shadow.position.y = 0.014;
    bike.add(shadow);
    bike.visible = false;
    scene.add(bike);
    return {
      key: lookKey(look), id: 0, bike, hold,
      work: buildCyclist(look, hold) as ReturnType<typeof buildCyclist> | null,
      cyclist: null as Built | null,
      pose: createRiderPose(), top: new T.Vector3(),
      /** When this seat was last taken, to drop the longest spare first. */
      used: 0,
      place: 0, along: 0, lane: SOLO_LANE, base: SOLO_LANE, side: 0, waited: 0, fresh: true, arriving: false,
    };
  }
  type Seat = ReturnType<typeof seat>;
  const seats: Seat[] = [];

  function remove(taken: Seat) {
    taken.bike.traverse((each) => { if (each instanceof T.Mesh && !each.geometry.userData.shared) each.geometry.dispose(); });
    taken.bike.removeFromParent();
    taken.hold.giveBack();
    seats.splice(seats.indexOf(taken), 1);
  }

  const shown: OtherCyclist[] = [], outside: OtherCyclist[] = [];
  const nearest = (a: OtherCyclist, b: OtherCyclist) => Number(a.slot < 0) - Number(b.slot < 0) || Math.abs(a.gapM) - Math.abs(b.gapM);
  const byId = (a: OtherCyclist, b: OtherCyclist) => a.id - b.id;
  const seatOf = (id: number) => seats.find((taken) => taken.id === id);
  /**
   * Where the rider and everyone drawn are: along the road, across it now, where across it they are heading
   * and how fast. `moving` marks those outside the group who have found their line this frame.
   */
  const taken = Array.from({ length: MOST_DRAWN + 1 }, () => ({ place: 0, lane: 0, heading: 0, speed: 0, moving: false }));
  const order: Seat[] = [], passing: number[] = [];
  let placed = 0, frames = 0;
  const occupy = (place: number, lane: number, speed: number) => {
    const spot = taken[placed++];
    spot.place = place;
    spot.lane = spot.heading = lane;
    spot.speed = speed;
    spot.moving = false;
  };
  /** How much room there is sideways at `lane` to whoever is alongside this very moment, metres. */
  function clearance(self: number, lane: number) {
    const { place } = taken[self];
    let room = Infinity;
    for (let i = 0; i < placed; i++) {
      if (i !== self && Math.abs(taken[i].place - place) < 1.8) room = Math.min(room, Math.abs(taken[i].lane - lane));
    }
    return room;
  }
  /**
   * The line for the rider at `self`: their own, or as far out toward the middle of the road as it takes to
   * pass the group, the rider and whoever has already moved out. Those already out stay further out, so two
   * riders moving over never cross.
   */
  function line(self: number, habit: number) {
    const mine = taken[self];
    let lane = habit;
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < placed; i++) {
        const other = taken[i];
        if (i === self || (other.heading === OUT_OF_THE_WAY && !other.moving)) continue;
        // Once out, stay out a little longer than it took to move there.
        const reach = (LONG_M + 1.5 * Math.abs(other.speed - mine.speed)) * (mine.lane < other.lane - 0.5 ? 1.3 : 1);
        if (Math.abs(other.place - mine.place) >= reach) continue;
        const at = other.moving ? other.heading : other.lane;
        if (other.moving ? at - WIDE_M < lane - 0.001 : Math.abs(at - lane) < WIDE_M - 0.001) {
          lane = at - WIDE_M;
          again = lane > VERGE;
        }
        if (!again && lane <= VERGE) return VERGE;
      }
    }
    return lane;
  }
  const wander = { sideM: 0, alongM: 0 };
  /** What the camera should make room for. */
  const company = { near: 0, behindM: 0, sideM: 0 };

  const tags: Tag[] = [];
  const spare = Array.from({ length: MOST_DRAWN }, () => ({ id: 0, name: '', x: 0, y: 0, group: false }));
  const found: Array<Tag & { rank: number }> = spare.map((tag) => ({ ...tag, rank: 0 }));
  const point = new T.Vector3();

  return {
    company,
    /** `own`: where the rider is drawn. `serverMs` moves everyone's wandering the same on all screens. */
    update(others: readonly OtherCyclist[], own: { place: number; lane: number; speedMps: number }, serverMs: number, dt: number) {
      frames++;
      shown.length = 0;
      for (const other of others) if (other.gapM > (other.slot < 0 ? -BEHIND_M : -2.5 * BEHIND_M) && other.gapM < AHEAD_M) shown.push(other);
      shown.sort(nearest);
      if (shown.length > MOST_DRAWN) shown.length = MOST_DRAWN;

      // Whoever left the picture gives up their seat; a changed look needs another.
      for (const mine of seats) {
        if (!mine.id) continue;
        let still = false;
        for (const other of shown) if (other.id === mine.id && lookKey(other.look ?? defaultLook) === mine.key) { still = true; break; }
        if (!still) {
          mine.id = 0;
          mine.bike.visible = false;
        }
      }
      let building: Seat | null = null;
      for (const other of shown) {
        let mine = seatOf(other.id);
        if (!mine) {
          const key = lookKey(other.look ?? defaultLook);
          mine = seats.find((free) => !free.id && free.key === key);
          if (!mine) seats.push(mine = seat(other.look ?? defaultLook));
          mine.id = other.id;
          mine.fresh = true;
          // Not all in the same frame.
          mine.waited = (other.id % 2) / 60;
        }
        mine.used = frames;
        // One piece of one rider a frame, the most wanted first.
        if (mine.work && !building) building = mine;
      }
      if (building) {
        const step = building.work!.next();
        if (step.done) {
          building.work = null;
          building.cyclist = step.value;
          building.bike.add(step.value.group);
        }
      }
      let idle = 0;
      for (const mine of seats) if (!mine.id) idle++;
      while (idle-- > SPARE) {
        let oldest: Seat | null = null;
        for (const mine of seats) if (!mine.id && (!oldest || mine.used < oldest.used)) oldest = mine;
        remove(oldest!);
      }

      // First where everyone is: the rider, the group, then the others.
      outside.length = order.length = passing.length = 0;
      for (const other of shown) if (other.slot < 0) outside.push(other);
      outside.sort(byId);
      placed = 0;
      occupy(own.place, own.lane, own.speedMps);
      const group = shown.length - outside.length;
      for (let index = 0; index < shown.length; index++) {
        const other = index < group ? shown[index] : outside[index - group];
        const mine = seatOf(other.id)!;
        const speed = other.paused ? 0 : other.speedMps;
        // Follow the reported place, smoothing small corrections. A jump is taken at once.
        const due = mine.place + speed * dt;
        const off = other.atM - due;
        const jumped = mine.fresh || Math.abs(off) > SNAP_M;
        mine.place = jumped ? other.atM : due + off * (1 - Math.exp(-4 * dt));
        drift(other.id, serverMs, wander);
        let place = mine.place, lane: number;
        if (other.slot >= 0) {
          place += wander.alongM;
          const wanted = other.paused ? WAITING_LANE : GROUP_LANE + slotSideM(other.slot);
          mine.base = jumped ? wanted : mine.base + (wanted - mine.base) * (1 - Math.exp(-2 * dt));
          lane = mine.base + wander.sideM;
        } else {
          if (jumped) mine.side = other.paused ? WAITING_LANE : HABITS[other.id % HABITS.length];
          lane = mine.side + wander.sideM * 0.4;
          if (!other.paused) passing.push(index);
        }
        mine.lane = lane;
        mine.along = place;
        mine.arriving = jumped;
        mine.fresh = false;
        order.push(mine);
        occupy(place, lane, speed);
        // Those still to choose a line are in nobody's way yet. A stopped rider stays at the edge.
        if (other.slot < 0 && !other.paused) taken[placed - 1].heading = OUT_OF_THE_WAY;
      }
      // Then those passing find their lines, the one furthest toward the edge first.
      passing.sort((a, b) => order[b].side - order[a].side || a - b);
      for (const index of passing) {
        const other = outside[index - group], mine = order[index], self = index + 1;
        const spot = taken[self];
        mine.base = line(self, HABITS[other.id % HABITS.length]);
        // Quicker when someone is right there, and never sideways into them.
        const room = clearance(self, mine.side);
        const next = mine.arriving ? mine.base : mine.side + (mine.base - mine.side) * (1 - Math.exp(-(room < CLEAR_M ? 6 : 2.5) * dt));
        if (mine.arriving || clearance(self, next) >= Math.min(CLEAR_M, room)) mine.side = next;
        drift(other.id, serverMs, wander);
        mine.lane = mine.side + wander.sideM * 0.4;
        spot.lane = mine.lane;
        spot.heading = mine.base;
        spot.moving = true;
      }

      company.near = company.behindM = company.sideM = 0;
      for (let index = 0; index < order.length; index++) {
        const mine = order[index];
        const other = index < group ? shown[index] : outside[index - group];
        const place = mine.along, lane = mine.lane, speed = taken[index + 1].speed;
        const { bike, cyclist, pose, top } = mine;
        if (!cyclist) continue;
        const gradient = gradientAt(place, course);
        bike.position.copy(at(place, lane, 0.012));
        bike.rotation.set(Math.atan(gradient), -headingAt(place, course), 0, 'YXZ');
        cyclist.group.rotation.z = -Math.atan((speed * speed * curvatureAt(place, course)) / 9.81);
        // Only the two closest move their legs in every frame, the next three in every other and the rest in
        // every third: nobody can tell, and ten riders cost much less.
        const rank = shown.indexOf(other);
        const often = rank < 2 ? 0 : Math.abs(place - own.place) > 30 ? 1 / 16 : rank < 5 ? 1 / 31 : 1 / 21;
        mine.waited += dt;
        const arrived = !bike.visible;
        if (arrived || mine.waited >= often) {
          updateRiderPose(pose, { speedMps: speed, gradient, powerWatts: other.watts ?? holdingWatts(speed, gradient), riderKg: RIDER_KG }, mine.waited);
          // Each pedals a touch differently, and starts somewhere else in the stroke.
          const cadence = speed ? pose.cadenceRpm * (1 + ((other.id % 11) - 5) * 0.006) : 0;
          if (arrived) cyclist.update(pose.position, 60, place, (other.id % 17) / 17, false, riding, false);
          cyclist.update(pose.position, cadence, place, mine.waited, false, riding, false);
          mine.waited = 0;
        }
        bike.visible = true;
        top.copy(bike.position);
        top.y += 1.85;

        const along = place - own.place;
        // How much the camera cares: fully for someone just behind or beside, not for someone far off.
        const weight = T.MathUtils.smoothstep(along, -11, -7) * (1 - T.MathUtils.smoothstep(along, 1.5, 5));
        if (weight > company.near) {
          company.near = weight;
          company.sideM = (lane - own.lane) * weight;
        }
        company.behindM = Math.max(company.behindM, Math.min(7, -along) * weight);
      }
    },
    /** Names over the riders in the picture, in pixels: the group first, then the nearest. Never on top of each other. */
    tags(camera: T.Camera, width: number, height: number): readonly Tag[] {
      let count = 0;
      for (const mine of seats) {
        if (!mine.id || !mine.bike.visible) continue;
        let other: OtherCyclist | undefined;
        for (const each of shown) if (each.id === mine.id) other = each;
        if (!other) continue;
        const far = mine.top.distanceTo(camera.position);
        // Further off, a hill or a house often hides a stranger, and the name would hang in the air.
        if (far > NAMED_M && other.slot < 0) continue;
        const { x, y, z } = point.copy(mine.top).project(camera);
        if (z >= 1 || Math.abs(x) >= 1 || Math.abs(y) >= 1.05) continue;
        const tag = found[count++];
        tag.id = mine.id;
        tag.name = other.name;
        tag.group = other.slot >= 0;
        tag.rank = (tag.group ? 0 : 1000) + far;
        tag.x = (x + 1) * width / 2;
        tag.y = Math.max(20, (1 - y) * height / 2);
      }
      for (let i = count; i < found.length; i++) found[i].rank = Infinity;
      found.sort((a, b) => a.rank - b.rank);
      tags.length = 0;
      for (let i = 0; i < count && tags.length < MOST_NAMED; i++) {
        const tag = found[i];
        const half = tag.name.length * 3.3 + 8;
        tag.x = Math.min(width - half - 4, Math.max(half + 4, tag.x));
        // A group member's name moves up out of the way; a stranger's is left out.
        let clear = false;
        for (let tries = 0; tries < (tag.group ? 6 : 1) && !clear; tries++) {
          clear = true;
          for (const near of tags) {
            if (Math.abs(near.x - tag.x) < half + near.name.length * 3.3 + 12 && Math.abs(near.y - tag.y) < 21) {
              clear = false;
              if (tag.group) tag.y = near.y - 22;
              break;
            }
          }
        }
        if (clear && tag.y > 4) tags.push(tag);
      }
      return tags;
    },
    dispose() {
      for (const mine of [...seats]) remove(mine);
      stock.dispose();
      primer.removeFromParent();
      nothing.dispose();
      blob.dispose();
      shade.dispose();
    },
  };
}
