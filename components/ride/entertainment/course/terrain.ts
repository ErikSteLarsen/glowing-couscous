import * as T from 'three';
import { elevationAt, gradientAt, headingAt, lapDistance, type VirtualCourse } from '@/lib/ride/virtual-course';
import { banks } from './banks';
import { boulder, tree } from './flora';
import { colour, layer, shapes, sightKit, type Mover, type Point } from './kit';
import { courseLand, STATIONS, type CourseMap, type Side } from './land';
import { DASH, ROAD } from './road';
import type { Shore, water } from './water';

const { sin, cos } = Math;

// Integrate the horizontal projection of each metre of road once per loop.
export function roadPath(course: VirtualCourse) {
  const path = [new T.Vector3()];
  for (let d = 0; d < course.lengthM; d++) {
    const angle = headingAt(d + 0.5, course);
    // A real road is measured on the map already.
    const run = course.road ? 1 : 1 / Math.hypot(1, gradientAt(d + 0.5, course));
    path.push(path[d].clone().add(new T.Vector3(sin(angle) * run, 0, -cos(angle) * run)));
  }
  const lapped = path[course.lengthM].clone();
  if (course.road) {
    // The last centimetres of rounding are spread over the lap, so it closes exactly.
    for (const [d, point] of path.entries()) point.addScaledVector(lapped, -d / course.lengthM);
    lapped.set(0, 0, 0);
  }
  return (d: number, side = 0, up = 0) => {
    const lap = Math.floor(d / course.lengthM);
    const s = lapDistance(d, course),
      i = Math.floor(s);
    const point = path[i]
      .clone()
      .lerp(path[i + 1], s - i)
      .addScaledVector(lapped, lap);
    const angle = headingAt(d, course);
    return point.add(new T.Vector3(side * cos(angle), elevationAt(d, course) + up, side * sin(angle)));
  };
}

export const SECTION = 100;
/** Metres from the asphalt down to the underside of a bridge. */
const GIRDER = 1.3;
/** Bare ground where a bridge lands. */
const GRAVEL = '#a08d76';
/** Metres between rows of ground. */
const ROW = 2;

export type Section = { group: T.Group; movers: Mover[] };

/**
 * Builds the scenery of one course, 100 m at a time. Each lap repeats the first exactly.
 * The work pauses between small steps, so it can be spread over many frames.
 */
export function countryside(course: VirtualCourse, map: CourseMap, at: ReturnType<typeof roadPath>, lake: ReturnType<typeof water>) {
  const land = courseLand(course, map, at);
  return function* build(start: number): Generator<void, Section> {
    const group = new T.Group();
    const movers: Mover[] = [];
    const lap = start - lapDistance(start, course);
    // Everything is relative to the section, so coordinates stay small however long the ride.
    const origin = at(start);
    group.position.copy(origin);
    const local = (d: number, side = 0, up = 0) => at(d, side, up).sub(origin);
    const ground = layer(), objects = layer(), light = layer();
    const { kit: earth } = shapes(ground), { kit: things } = shapes(objects, light);
    let seed = lapDistance(start, course) + 71;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    const cleared = map.sights.flatMap((sight) => (sight.clear ?? []).map(([from, to, left, right]) => [sight.at + from, sight.at + to, left, right]));
    function clear(metre: number, x: number, room: number) {
      return !cleared.some(([from, to, left, right]) => {
        const middle = (from + to) / 2;
        // A clearing at one end of the lap can reach over the line.
        const away = lapDistance(metre - middle + course.lengthM / 2, course) - course.lengthM / 2;
        return Math.abs(away) < (to - from) / 2 + room && x > left - room && x < right + room;
      });
    }

    const mixed = new T.Color(), tone = new T.Color();
    const { smoothstep } = T.MathUtils;
    /** Ground colour at a distance from the road: verge, then field, then far land, without hard lines. */
    function turf(into: T.Color, { tints }: Side, x: number) {
      return into.copy(colour(tints[0])).lerp(colour(tints[1]), smoothstep(x, 4, 13)).lerp(colour(tints[2]), smoothstep(x, 30, 90));
    }
    /** Colour of the ground at a station of the cross-section, or between two. Gravel shows through where a bridge lands. */
    function soil(d: number, side: number, x: number, station: number) {
      const { here, other, mix } = land.areaAt(d), key = side < 0 ? 'left' : 'right';
      return turf(new T.Color(), here[key], x)
        .lerp(turf(tone, other[key], x), mix)
        .lerp(colour(GRAVEL), x < 14 ? 0.7 * smoothstep(land.landing(d), 0.55, 1) : 0)
        .multiplyScalar(0.94 + 0.05 * land.wave(d, 52, station * 0.5) + 0.05 * land.wave(d, 23, station * 1.7));
    }
    type Row = { d: number; points: Point[]; tints: T.Color[] };
    function field(row: Row, next: Row) {
      const sea = land.level - origin.y;
      for (let i = 1; i < STATIONS.length; i++) {
        const [a, b, c, e] = [row.points[i - 1], row.points[i], next.points[i], next.points[i - 1]];
        const [p, q, r, s] = [row.tints[i - 1], row.tints[i], next.tints[i], next.tints[i - 1]];
        const steep = STATIONS[i] > 6.5 ? Math.abs(a.y - b.y) / Math.abs(a.x - b.x || 1) : 0;
        const low = (a.y + b.y + c.y + e.y) / 4 - sea;
        for (const [j, corners] of [[[a, p], [b, q], [e, s]], [[b, q], [c, r], [e, s]]].entries()) {
          const shade = 1 + (random() - 0.5) * 0.05 - j * 0.02;
          for (const [point, tint] of corners as Array<[Point, T.Color]>) {
            mixed.copy(tint);
            if (steep > 0.9) mixed.lerp(colour('#6d5c5e'), Math.min(1, (steep - 0.9) * 2.4));
            if (low < 0.9) mixed.lerp(colour(low < -0.6 ? '#38434a' : '#a98a68'), Math.min(1, (0.9 - low) * 1.6));
            ground.vertices.push(point.x, point.y, point.z);
            ground.colors.push(mixed.r * shade, mixed.g * shade, mixed.b * shade);
          }
        }
      }
    }

    const shores: Shore[] = [];
    for (const side of [-1, 1] as const) {
      const rows = Array.from({ length: SECTION / ROW + 1 }, (_, i) => {
        const d = start + i * ROW;
        return {
          d,
          points: STATIONS.map((x) => land.ground(d, side * x).sub(origin)),
          tints: STATIONS.map((x, j) => soil(d, side, x, j)),
        };
      });
      yield;
      for (let i = 1; i < rows.length; i++) field(rows[i - 1], rows[i]);
      yield;
      // Where the land first goes under water, and where it comes up again on a far bank.
      const sea = land.level - origin.y;
      for (const rising of [false, true]) {
        let run: Shore | null = null;
        for (const { points } of rows) {
          const i = points.findIndex((p, j) => j > 0 && (rising ? points[j - 1].y < sea && p.y >= sea : points[j - 1].y >= sea && p.y < sea));
          if (i < 0 || STATIONS[i] > 200) { run = null; continue; }
          const [a, b] = [points[i - 1], points[i]];
          const t = (a.y - sea) / (a.y - b.y);
          const edge: [number, number] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
          if (!run || Math.abs(run.edges[run.edges.length - 1][0] - edge[0]) > 9) shores.push((run = { edges: [], out: rising ? -side : side }));
          run.edges.push(edge);
        }
      }
    }

    const flat = (d: number, x: number, width: number, h: number, tint: string) =>
      earth.quad(tint, local(d, x, h), local(d, x + width, h), local(d + 1, x + width, h), local(d + 1, x, h));
    for (let d = start; d < start + SECTION; d++) {
      if (d % 20 === 0) yield;
      const metre = lapDistance(d, course);
      const { here } = land.areaAt(d);
      flat(d, -3.05, 6.1, 0, ROAD.asphalt);
      if (metre % (DASH[0] + DASH[1]) < DASH[0]) flat(d, -0.06, 0.12, 0.012, ROAD.line);
      for (const side of [-1, 1] as const) {
        const { grass = ['#ffbe54', '#db7544'], rocks } = side < 0 ? here.left : here.right;
        flat(d, side * 2.8 - 0.055, 0.11, 0.014, ROAD.edge);
        flat(d, side < 0 ? -3.62 : 3.05, 0.57, -0.004, here.kerb ?? ROAD.verge);
        if (d % 12 === 0 && here.posts !== false && clear(metre, side * 3.27, 0)) {
          const post = local(d, 3.27 * side, -0.12);
          const f = (x: number, y: number, z: number) => new T.Vector3(post.x + x, post.y + y, post.z + z);
          things.pillar(f, 0, 0, 0, 0.08, 0.83, '#e5d9bc', 0.08, 6, false);
          things.pillar(f, 0, 0.82, 0, 0.081, 0.23, '#242936', 0.081, 6);
          things.pillar(f, 0, 0.91, 0, 0.083, 0.08, '#ff8050', 0.083, 6, false);
        }
        for (let j = 0; j < 8 && grass.length; j++) {
          const x = side * (3.7 + random() * random() * 9), h = 0.09 + random() * 0.34;
          const tint = grass[Math.floor(random() * grass.length)], along = random();
          if (!clear(metre, x, 0)) continue;
          const root = land.ground(d + along, x, -0.045).sub(origin);
          if (root.y < land.level - origin.y) continue;
          const lean = sin(h * 48) * 0.16;
          things.face(tint, 1, root, new T.Vector3(root.x + lean, root.y + h, root.z), new T.Vector3(root.x, root.y, root.z + 0.075));
          if (h > 0.18) things.face(tint, 0.94, root, new T.Vector3(root.x - lean * 0.7, root.y + h * 0.72, root.z + 0.12), new T.Vector3(root.x + 0.044, root.y, root.z));
        }
        if (rocks && random() < 0.2) {
          const x = side * (5 + random() * 12), size = 0.32 + random() * 0.85;
          if (clear(metre, x, size)) boulder(things.face, land.ground(d, x, -size * 0.32).sub(origin), size);
        }
      }
    }
    // The girder under a bridge, and a pier every other time.
    for (let d = start; d < start + SECTION; d += 4) {
      const { bridge } = land.areaAt(d).here;
      if (!bridge || !(land.bridged(d) || land.bridged(d + 4))) continue;
      const rib = [[-3.62, 0], [-3.62, -0.5], [-2.4, -GIRDER], [2.4, -GIRDER], [3.62, -0.5], [3.62, 0]] as const;
      for (let i = 1; i < rib.length; i++) {
        const [[x, y], [u, v]] = [rib[i - 1], rib[i]];
        things.quad(bridge, local(d, x, y), local(d, u, v), local(d + 4, u, v), local(d + 4, x, y), i === 3 ? 0.62 : i % 2 ? 0.95 : 0.78);
      }
      if (lapDistance(d, course) % 24 >= 4 || !land.bridged(d) || !land.bridged(d + 2)) continue;
      const foot = land.level - elevationAt(d, course) - 3;
      const ring = [[0, -2.7], [2, -2.2], [2, 2.2], [0, 2.7]] as const;
      for (const [i, [z, x]] of ring.entries()) {
        const [v, u] = ring[(i + 1) % ring.length];
        things.quad(bridge, local(d + z, x, foot), local(d + v, u, foot), local(d + v, u, -GIRDER), local(d + z, x, -GIRDER), i % 2 ? 0.9 : 0.76);
      }
    }
    for (const side of [-1, 1] as const)
      for (let i = 0; i < SECTION; i += 5) {
        if (i % 20 === 0) yield;
        const { here } = land.areaAt(start + i);
        for (const woods of (side < 0 ? here.left : here.right).woods ?? []) {
          const wanted = woods.count / 20;
          for (let n = Math.floor(wanted) + Number(random() < wanted % 1); n > 0; n--) {
            const d = start + i + random() * 5, [near, far] = woods.between;
            const x = side * (near + (far - near) * random() ** 1.4), h = woods.height[0] + (woods.height[1] - woods.height[0]) * random();
            const kind = woods.kinds[Math.floor(random() * woods.kinds.length)], tint = random();
            const low = kind === 'bush' || kind === 'hedge';
            // Trees stand back from the road, so the swinging camera never passes through them.
            if ((!low && Math.abs(x) < 9.5) || !clear(lapDistance(d, course), x, low ? 0.8 : h * 0.2)) continue;
            const root = land.ground(d, x).sub(origin);
            if (root.y < land.level - origin.y + 0.3) continue;
            tree(things.face, root, kind, h, Math.abs(x), tint);
          }
        }
      }

    for (const sight of map.sights) {
      const metre = lapDistance(sight.at, course);
      if (metre < start - lap || metre >= start - lap + SECTION) continue;
      yield;
      sight.build(sightKit({ shapes: things, bank: banks({ ground, land, origin, soil }), group, origin, movers, land, course, distance: lap + metre, at }));
    }
    yield;
    group.add(ground.mesh('ground'), objects.mesh('object'));
    if (light.vertices.length) group.add(light.mesh('glow'));
    if (shores.length) group.add(lake.shallows(shores, land.level - origin.y));
    return { group, movers };
  };
}

/** Does all the work that is left at once. */
export function finish(work: Generator<void, Section>): Section {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}
