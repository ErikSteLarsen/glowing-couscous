import * as T from 'three';
import { lapDistance, type VirtualCourse } from '@/lib/ride/virtual-course';
import { loadCity, TILE, tileOf, type City } from './town-data';
import { cityGround } from './town-ground';
import { house } from './town-houses';
import { plainRiddenBridges } from './town-bridge';
import type { Landmark } from './town-landmark';
import { landmarksFor } from './town-landmarks';
import { cityTree, parkedCar, plainBridge, riddenRoad, standing, underpass, walk } from './town-things';
import { layer, shapes, type Update } from './kit';
import { release } from './release';
import { REAL_ROUTES, type RealRouteId } from '@/lib/ride/real-routes';
import type { roadPath } from './terrain';
import type { water } from './water';

/** Metres from the rider within which a tile is shown at all, and in detail. A tile changes back a little later. */
const FAR = 1150, NEAR = 210, SLACK = 60;
const STRETCH = 100;
/** A map that took longer than this to arrive is late for the first view. */
const LATE_MS = 5000;

type Work = Generator<void, T.Group>;
type Tile = { i: number; j: number; group: T.Group; near: boolean };
type Sight = { group: T.Group; movers: Array<{ object: T.Group; update: Update }> };

/** A stretch of real land with what stands on it, and how to build it piece by piece. */
export type TownModel = ReturnType<typeof townModel>;
/** Everything that is modelled by hand here, and the plain land, ready to be drawn. */
export function townModel(city: City, known: Awaited<ReturnType<typeof landmarksFor>>, lengthM: number, renderer: T.WebGLRenderer, lake: ReturnType<typeof water>, small: boolean) {
  const own = plainRiddenBridges(city, lengthM);
  const landmarks: readonly Landmark[] = [...known.landmarks, ...own];
  const earth = cityGround(city, renderer, lake, small, [...known.paving, ...own.flatMap(({ paving }) => paving)]);
  return { city, landmarks, earth, replaced: new Set(landmarks.flatMap(({ replaces = [] }) => replaces)) };
}

/** One tile of land with its houses, trees and bridges. */
export function* tile({ i, j, near }: Pick<Tile, 'i' | 'j' | 'near'>, { city: town, earth, replaced }: TownModel): Work {
  const group = new T.Group(), x0 = i * TILE, z0 = j * TILE;
  group.position.set(x0, 0, z0);
  group.add(earth.land(i, j, near));
  yield;
  const solid = layer(), { kit: k } = shapes(solid);
  const foam = earth.banks(i, j, near, (tint, a, b, low) => k.quad(tint, a, b, b.clone().setY(low), a.clone().setY(low)));
  if (foam) group.add(foam);
  const pool = earth.pool(i, j);
  if (pool) group.add(pool);
  let count = 0;
  for (const building of town.buildings(i, j)) {
    if (replaced.has(Math.abs(building.id))) continue;
    house(k, town, building, x0, z0, near);
    if (++count % (near ? 3 : 14) === 0) yield;
  }
  for (const t of town.trees(i, j)) {
    cityTree(k, town, t, x0, z0, near);
    if (++count % (near ? 20 : 90) === 0) yield;
  }
  if (near) for (const car of town.cars(i, j)) parkedCar(k, town, car, x0, z0);
  for (const deck of town.decks(i, j)) if (!replaced.has(deck.id)) plainBridge(k, town, deck, x0, z0);
  if (tileOf(town.trench[0]) === i && tileOf(town.trench[1]) === j) underpass(k, town, x0, z0);
  yield;
  if (solid.vertices.length) group.add(solid.mesh('object'));
  return group;
}

/** One landmark. */
export function* sight(landmark: Landmark, movers: Sight['movers']): Work {
  const group = new T.Group(), solid = layer(), light = layer();
  group.position.set(landmark.at[0], landmark.base, landmark.at[1]);
  landmark.build(shapes(solid, light).kit, standing(0, 0, 0));
  yield;
  group.add(solid.mesh('object'));
  if (light.vertices.length) group.add(light.mesh('glow'));
  for (const { build, update } of landmark.moving ?? []) {
    const parts = shapes(), object = new T.Group();
    build(parts.kit, standing(0, 0, 0));
    object.add(parts.solid.mesh('object'));
    if (parts.light.vertices.length) object.add(parts.light.mesh('glow'));
    group.add(object);
    movers.push({ object, update });
  }
  return group;
}

/** Draws a real town around the ridden road, loading and dropping tiles as the rider moves through it. */
export function realTown(options: {
  id: RealRouteId;
  course: VirtualCourse;
  at: ReturnType<typeof roadPath>;
  lake: ReturnType<typeof water>;
  scene: T.Scene;
  renderer: T.WebGLRenderer;
  small: boolean;
}) {
  const { id, course, at, lake, scene, renderer, small } = options;
  const loading = new AbortController();
  const tiles = new Map<string, Tile>(), roads = new Map<number, ReturnType<typeof riddenRoad>>(), sights = new Map<Landmark, Sight>();
  let city: City | undefined;
  let model: TownModel | undefined;
  let hills: ReturnType<ReturnType<typeof cityGround>['hills']> | undefined;
  /** What is being built, a little every frame. */
  let work: { build: Work; done: (group: T.Group) => void } | undefined;
  let opening = true, before = 0;
  const opened = performance.now();

  loadCity(id, course, at, loading.signal).then(async (loaded) => {
    const known = await landmarksFor(REAL_ROUTES[id].origin, course.lengthM / 2, loaded.bridges.flatMap(([, , ...ids]) => ids), id);
    const ready = townModel(loaded, known, course.lengthM, renderer, lake, small);
    if (loading.signal.aborted) return;
    // A map that comes late finds the rider under way: it is built ahead a little at a time, never all at once.
    opening = performance.now() - opened < LATE_MS;
    city = loaded;
    model = ready;
    hills = ready.earth.hills();
    scene.add(hills.mesh);
    for (const road of roads.values()) release(road.group);
    roads.clear();
  }).catch((error: unknown) => {
    // Without the map the road is still there to ride.
    if (!loading.signal.aborted) console.warn(error);
  });

  const gap = ({ i, j }: { i: number; j: number }, x: number, z: number) =>
    Math.hypot(Math.max(i * TILE - x, 0, x - (i + 1) * TILE), Math.max(j * TILE - z, 0, z - (j + 1) * TILE));
  const away = ({ at: [x, z], reach }: Landmark, p: T.Vector3) => Math.hypot(p.x - x, p.z - z) - reach;

  /** The most urgent thing to build next, nearest first. */
  function plan(p: T.Vector3, town: TownModel) {
    let best = Infinity, next: (() => NonNullable<typeof work>) | undefined;
    for (const landmark of town.landmarks) {
      const urgent = away(landmark, p) - 150;
      if (sights.has(landmark) || urgent > FAR - 150 || urgent > best) continue;
      best = urgent;
      next = () => {
        const movers: Sight['movers'] = [];
        return { build: sight(landmark, movers), done: (group) => sights.set(landmark, { group, movers }) };
      };
    }
    for (let i = tileOf(p.x - FAR); i <= tileOf(p.x + FAR); i++)
      for (let j = tileOf(p.z - FAR); j <= tileOf(p.z + FAR); j++) {
        const range = gap({ i, j }, p.x, p.z), shown = tiles.get(`${i},${j}`);
        const near = range < NEAR;
        if (range > FAR || (shown && (shown.near || !near)) || range > best) continue;
        best = range;
        next = () => {
          const wanted = { i, j, near, group: new T.Group() };
          return {
            build: tile(wanted, town),
            done: (group) => {
              if (shown) release(shown.group);
              tiles.set(`${i},${j}`, { ...wanted, group });
              hills?.cut(i, j, true);
            },
          };
        };
      }
    return next?.();
  }

  function forget(p: T.Vector3) {
    for (const [key, shown] of tiles) {
      const range = gap(shown, p.x, p.z);
      if (range > FAR + SLACK) {
        release(shown.group);
        tiles.delete(key);
        hills?.cut(shown.i, shown.j, false);
      } else if (shown.near && range > NEAR + SLACK && model) {
        // Plain tiles are quick to build, so they are swapped in one go.
        const build = tile({ ...shown, near: false }, model);
        let step = build.next();
        while (!step.done) step = build.next();
        release(shown.group);
        shown.group = step.value;
        shown.near = false;
        scene.add(shown.group);
        break;
      }
    }
    for (const [landmark, { group }] of sights)
      if (away(landmark, p) > FAR + SLACK) {
        release(group);
        sights.delete(landmark);
      }
  }

  function pave(d: number) {
    // The last stretch of the lap is a short one.
    const count = Math.ceil(course.lengthM / STRETCH), here = Math.floor(lapDistance(d, course) / STRETCH);
    const wanted = new Set([-1, 0, 1, 2, 3, 4].map((ahead) => ((here + ahead + count) % count) * STRETCH));
    for (const [start, road] of roads)
      if (!wanted.has(start)) {
        release(road.group);
        roads.delete(start);
      }
    for (const start of wanted)
      if (!roads.has(start)) {
        const road = riddenRoad(at, course.lengthM, city, start, STRETCH);
        roads.set(start, road);
        scene.add(road.group);
      }
  }

  return {
    update(d: number, seconds: number) {
      const p = at(d);
      pave(d);
      for (const { walkers } of roads.values()) for (const walker of walkers) walk(walker, seconds);
      if (!model) return;
      forget(p);
      // The first view appears complete; after that the town is built ahead of the rider within a few milliseconds a frame.
      // Fewer frames a second get a longer turn each, so the town keeps ahead at 30 as well as at 60.
      const until = performance.now() + (opening ? 1500 : seconds - before > 0.025 ? 6 : 3);
      before = seconds;
      do {
        work ??= plan(p, model);
        if (!work) break;
        const { done, value } = work.build.next();
        if (!done) continue;
        work.done(value);
        scene.add(value);
        work = undefined;
      } while (performance.now() < until);
      opening = false;
      for (const { movers } of sights.values()) for (const { object, update } of movers) update(object, seconds, 0);
    },
    ready: () => city !== undefined && !work,
    dispose() {
      loading.abort();
      hills?.dispose();
    },
  };
}
