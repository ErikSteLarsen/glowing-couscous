import * as T from 'three';
import { riding } from '@/lib/ride/dismount';
import { createRiderPose, updateRiderPose } from '@/lib/ride/rider-pose';
import { curvatureAt, gradientAt, headingAt, type VirtualCourse } from '@/lib/ride/virtual-course';
import { createCyclist, type PartShelf } from './cyclist';
import type { roadPath } from './terrain';

/** Another rider to draw. */
export type OtherCyclist = {
  id: number;
  /** Metres ahead of the rider, negative behind. */
  gapM: number;
  speedMps: number;
  paused: boolean;
  /** Shared power, when the rider shares it. */
  watts: number | null;
};

/** The most riders drawn as cyclists. The others still have their dot and place in the list. */
const MOST = 8;
const AHEAD_M = 160;
/** The camera follows about nine metres back; nobody further behind is in the picture. */
const BEHIND_M = 7;
const OWN_LANE = 1.22;
const RIDER_KG = 75;
const JERSEYS = [0xe2563b, 0xf0b429, 0x2f9e6e, 0x8a5bd6, 0xe8e4d8, 0x1fa3b5];
const ownBlue = new T.Color(0x1649ea);

function repaint(group: T.Object3D, jersey: number) {
  const tint = new T.Color(jersey);
  group.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    object.castShadow = false;
    const shared = object.geometry.getAttribute('color');
    if (!shared) return;
    // Parts are shared between riders, so only a part with jersey on it gets its own colours.
    const colors = shared.clone();
    let painted = false;
    for (let i = 0; i < colors.count; i++) {
      if (Math.abs(colors.getX(i) - ownBlue.r) + Math.abs(colors.getY(i) - ownBlue.g) + Math.abs(colors.getZ(i) - ownBlue.b) < 0.01) {
        colors.setXYZ(i, tint.r, tint.g, tint.b);
        painted = true;
      }
    }
    if (painted) {
      object.geometry = object.geometry.clone();
      object.geometry.setAttribute('color', colors);
    }
  });
}

/** Watts that hold a speed on a slope, to choose a riding position for someone who shares no power. */
const holdingWatts = (speedMps: number, gradient: number) => Math.max(0, speedMps * (0.21 * speedMps * speedMps + (RIDER_KG + 9) * 9.81 * (gradient + 0.005)));

/** Riders nearer the camera than this carry their name, metres. */
const NAMED_M = 90;

/** The other riders in the picture. They keep to the outside while level with the rider, so nobody rides through anyone. */
export function peloton(scene: T.Scene, course: VirtualCourse, at: ReturnType<typeof roadPath>) {
  const blob = new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(0.2, 1, 1.05);
  const parts: PartShelf = [];
  const seats = Array.from({ length: MOST }, () => null as null | ReturnType<typeof seat>);
  function seat(index: number) {
    const cyclist = createCyclist(parts);
    repaint(cyclist.group, JERSEYS[index % JERSEYS.length]);
    const bike = new T.Group();
    const shade = new T.Mesh(blob, new T.MeshBasicMaterial({ color: '#131429', opacity: 0.45, transparent: true, depthWrite: false }));
    shade.position.y = 0.014;
    bike.add(cyclist.group, shade);
    scene.add(bike);
    return { id: 0, bike, cyclist, pose: createRiderPose(), lane: OWN_LANE, top: new T.Vector3() };
  }
  const inPicture = ({ gapM }: OtherCyclist) => gapM > -BEHIND_M && gapM < AHEAD_M;
  return {
    /** `d`: where the rider is drawn. */
    update(others: readonly OtherCyclist[], d: number, dt: number) {
      const shown = others.filter(inPicture).sort((a, b) => Math.abs(a.gapM) - Math.abs(b.gapM)).slice(0, MOST);
      for (const taken of seats) if (taken?.id && !shown.some(({ id }) => id === taken.id)) { taken.id = 0; taken.bike.visible = false; }
      let built = false;
      for (const other of shown) {
        let mine = seats.find((taken) => taken?.id === other.id);
        const arrived = !mine;
        if (!mine) {
          mine = seats.find((taken) => taken?.id === 0);
          if (!mine) {
            // Building a cyclist takes a moment, so at most one a frame.
            if (built) continue;
            built = true;
            const index = seats.indexOf(null);
            mine = seats[index] = seat(index);
          }
          mine!.id = other.id;
          mine!.pose = createRiderPose();
          mine!.bike.visible = true;
        }
        const { bike, cyclist, pose, top } = mine!;
        const place = d + other.gapM;
        const beside = 1 - T.MathUtils.smoothstep(Math.abs(other.gapM), 3, 10);
        const lane = OWN_LANE - 0.25 * (other.id % 3) - beside * (1.05 + 0.75 * (other.id % 2));
        mine!.lane += (lane - mine!.lane) * (arrived ? 1 : 1 - Math.exp(-dt * 2.5));
        const gradient = gradientAt(place, course), speed = other.paused ? 0 : other.speedMps;
        bike.position.copy(at(place, mine!.lane, 0.012));
        bike.rotation.set(Math.atan(gradient), -headingAt(place, course), 0, 'YXZ');
        cyclist.group.rotation.z = -Math.atan((speed * speed * curvatureAt(place, course)) / 9.81);
        updateRiderPose(pose, { speedMps: speed, gradient, powerWatts: other.watts ?? holdingWatts(speed, gradient), riderKg: RIDER_KG }, dt);
        cyclist.update(pose.position, speed ? pose.cadenceRpm : 0, place, dt, false, riding, false);
        top.copy(bike.position);
        top.y += 1.95;
      }
    },
    /** Where the names of the riders in the picture go, in pixels, nearest first. */
    tags(camera: T.Camera, width: number, height: number) {
      const tags: { id: number; x: number; y: number }[] = [];
      for (const taken of seats) {
        if (!taken?.id) continue;
        // Further off a hill or a house often hides the rider, and the name would hang in the air.
        if (taken.top.distanceTo(camera.position) > NAMED_M) continue;
        const { x, y, z } = taken.top.clone().project(camera);
        if (z < 1 && Math.abs(x) < 1 && Math.abs(y) < 1) tags.push({ id: taken.id, x: (x + 1) * width / 2, y: (1 - y) * height / 2 });
      }
      // Lower in the picture is nearer. A name that would cover a nearer one is left out.
      tags.sort((a, b) => b.y - a.y);
      const shown: typeof tags = [];
      for (const tag of tags) {
        if (!shown.some((near) => Math.abs(near.x - tag.x) < 70 && Math.abs(near.y - tag.y) < 22)) shown.push(tag);
      }
      return shown;
    },
  };
}
