import * as T from 'three';
import { elevationAt, headingAt, lapDistance, type VirtualCourse } from '@/lib/ride/virtual-course';
import type { roadPath } from './terrain';
import { lakeLevel } from './water';
import type { Kit } from './kit';
import type { Mood } from './mood';

/** Metres from the road centre, then height above the road, or above the water with 'water'. */
export type LandPoint = readonly [x: number, y: number] | readonly [x: number, y: number, from: 'water'];
/** Birch, maple and bush are in autumn colours; oak, willow, blossom and hedge in summer ones. */
export type TreeKind = 'pine' | 'birch' | 'maple' | 'poplar' | 'bush' | 'oak' | 'willow' | 'blossom' | 'hedge';
export type Woods = {
  kinds: readonly TreeKind[];
  /** Trees per 100 m of road. */
  count: number;
  /** Nearest and farthest metres from the road. */
  between: readonly [number, number];
  height: readonly [number, number];
};
export type Side = {
  /** The cross-section, nearest point first. It is straight between points and level beyond the last. */
  land: readonly LandPoint[];
  /** Ground colours beside the road, in the middle distance and far away. */
  tints: readonly [verge: string, field: string, far: string];
  woods?: readonly Woods[];
  /** Colours of the grass beside the road. An empty list leaves it bare. */
  grass?: readonly string[];
  rocks?: boolean;
};
export type Area = {
  name: string;
  /** Lap distance where it begins. It lasts until the next area. */
  from: number;
  left: Side;
  right: Side;
  /** Half the length over which the land changes from the previous area, 35 m unless given. */
  blend?: number;
  /** White posts along the road, true unless given. */
  posts?: boolean;
  /** Colour of the strip beside the asphalt: gravel unless given, kerbstone in towns. */
  kerb?: string;
  /** The road crosses open water on a bridge here, in this colour. The banks reach `blend` metres in from both ends. */
  bridge?: string;
  /** Lap metres where the deck beside the road begins and ends. The banks rise to meet it there. */
  landings?: readonly [from: number, to: number];
  /** Its own sky, fog, light and water, instead of the course's. */
  mood?: Mood;
};
export type Sight = {
  name: string;
  /** Lap distance of its centre. */
  at: number;
  /** Trees, rocks and grass stay out: metres before and after `at`, and metres from the road centre. Negative is left. */
  clear?: ReadonlyArray<readonly [from: number, to: number, left: number, right: number]>;
  build: (kit: Kit) => void;
};
export type CourseMap = { areas: readonly Area[]; sights: readonly Sight[] };

/** Where the cross-section has vertices. */
export const STATIONS = [3.5, 5, 6.5, 9, 12, 16, 21, 27, 35, 45, 58, 75, 100, 140, 200, 300];
/** Metres of water under a bridge. */
const UNDER = 2;
/** Beyond this the ground runs straight east or west, so the inside of a bend never folds over itself. */
const SQUARE = 6.5;

export function courseLand(course: VirtualCourse, map: CourseMap, at: ReturnType<typeof roadPath>) {
  const level = lakeLevel(course);
  const { areas } = map;
  /** A wave that fits a whole number of times into the lap, so every lap is the same. */
  const wave = (d: number, length: number, phase = 0) =>
    Math.sin((2 * Math.PI * Math.round(course.lengthM / length) * lapDistance(d, course)) / course.lengthM + phase);

  /** The area at `d`, the one it is changing from or to, and how much of that shows. */
  function areaAt(d: number) {
    const metre = lapDistance(d, course);
    let i = areas.length - 1;
    while (i > 0 && areas[i].from > metre) i--;
    const here = areas[i], next = areas[(i + 1) % areas.length], before = areas[(i + areas.length - 1) % areas.length];
    const since = metre - here.from;
    const until = (i + 1 < areas.length ? next.from : course.lengthM + areas[0].from) - metre;
    const into = here.blend ?? 35, out = next.blend ?? 35;
    if (since < into) return { here, other: before, mix: 1 - T.MathUtils.smoothstep(since, -into, into) };
    if (until < out) return { here, other: next, mix: T.MathUtils.smoothstep(-until, -out, out) };
    return { here, other: here, mix: 0 };
  }

  function section(points: readonly LandPoint[], x: number, road: number) {
    const height = (p: LandPoint) => (p[2] ? level + p[1] - road : p[1]);
    if (x <= points[0][0]) return height(points[0]) * Math.max(0, (x - 3.5) / Math.max(0.01, points[0][0] - 3.5));
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (x <= b[0]) return height(a) + ((height(b) - height(a)) * (x - a[0])) / (b[0] - a[0]);
    }
    return height(points[points.length - 1]);
  }

  /** Whether the road is on a bridge, with only water below it. */
  function bridged(d: number) {
    const metre = lapDistance(d, course), i = areas.findLastIndex(({ from }) => from <= metre), here = areas[i];
    if (!here?.bridge) return false;
    const next = areas[i + 1];
    return metre >= here.from + (here.blend ?? 35) && metre <= (next?.from ?? course.lengthM) - (next?.blend ?? 35);
  }

  const decks = areas.flatMap(({ landings }) => (landings ? [landings] : []));
  /** From 0 on open road to 1 where the deck of a bridge meets the bank, and along the bridge. */
  function landing(d: number) {
    const metre = lapDistance(d, course);
    return decks.reduce((most, [from, to]) => Math.max(most, T.MathUtils.smoothstep(metre, from - 26, from - 3) - T.MathUtils.smoothstep(metre, to + 3, to + 26)), 0);
  }

  /** Metres in from the nearest end of a bridge deck, 0 off the bridge. */
  function under(d: number) {
    const metre = lapDistance(d, course);
    return decks.reduce((most, [from, to]) => Math.max(most, Math.min(metre - from, to - metre)), 0);
  }

  /** Height of the land above the road at a station of the cross-section. */
  function shape(d: number, x: number) {
    const r = Math.abs(x), side = x < 0 ? 'left' : 'right';
    const road = elevationAt(d, course), bed = level - UNDER - road;
    const open = r < 14 && bridged(d);
    if (r <= 3.5) return open ? bed : -0.06;
    const { here, other, mix } = areaAt(d);
    let y = section(here[side].land, r, road);
    if (mix) y += (section(other[side].land, r, road) - y) * mix;
    const s = x < 0 ? 2 : 0;
    const rough = Math.min(1, (r - 3.5) / 30);
    y += rough * (0.75 * wave(d, 63, s + r * 0.05) + 0.5 * wave(d, 27, s * 2 + r * 0.11)) + 0.05 * wave(d, 9, r) * Math.min(1, r - 3.5);
    // The far edge of the land always ends under the water, out in the haze.
    if (r > 200) y += (level - 4 - road - y) * Math.min(1, (r - 200) / 100);
    // The bank comes up level with the deck where a bridge lands, and slopes away outside it and down below it.
    if (r < 21 && !bridged(d)) {
      const slope = Math.min(Math.max(0, under(d) - 2) * 0.7, (road - level) * 0.85);
      y -= (y + 0.12 + slope) * landing(d) * Math.min(1, (21 - r) / 9);
    }
    if (open) y = Math.min(y, bed);
    // The camera swings round the left of a stopped rider.
    if (x < 0 && r < 12) y = Math.min(y, 0.35);
    return y - 0.06;
  }

  /**
   * Height above the road, `x` metres to the side (negative is left). The ground is drawn straight between
   * its stations, so whatever is put there stands on the ground that is seen and never hovers over it.
   */
  function rise(d: number, x: number) {
    const r = Math.abs(x), j = STATIONS.findIndex((station) => station >= r);
    if (j < 1 || STATIONS[j] === r) return shape(d, x);
    const side = Math.sign(x), near = STATIONS[j - 1], far = STATIONS[j];
    return T.MathUtils.lerp(shape(d, side * near), shape(d, side * far), (r - near) / (far - near));
  }

  function ground(d: number, x: number, up = 0) {
    const near = Math.max(-SQUARE, Math.min(SQUARE, x));
    const point = at(d, near, rise(d, x) + up);
    point.x += x - near;
    return point;
  }
  /** The lap metre and the distance from the road, right of it positive, of a point near metre `d`. */
  function locate(point: T.Vector3, d: number) {
    let row = d;
    const side = Math.sign((point.x - at(d).x) * Math.cos(headingAt(d, course)) + (point.z - at(d).z) * Math.sin(headingAt(d, course))) || 1;
    for (let i = 0; i < 6; i++) row += (at(row, side * SQUARE).z - point.z) / Math.cos(headingAt(row, course));
    return { d: row, x: side * SQUARE + point.x - at(row, side * SQUARE).x, side };
  }
  return { level, wave, areaAt, bridged, landing, rise, ground, locate };
}
export type Land = ReturnType<typeof courseLand>;
