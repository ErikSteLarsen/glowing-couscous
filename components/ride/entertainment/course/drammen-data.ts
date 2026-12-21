import * as T from 'three';
import { elevationAt, type VirtualCourse } from '@/lib/ride/virtual-course';
import type { roadPath } from './terrain';

/** Streets by what they carry, as numbered in the map file. */
export const STREET = { road: 0, service: 1, pedestrian: 2, path: 3, cycleway: 4, track: 5, motorway: 6, rail: 7 } as const;
export const MAIN = 10;
export const COVER = { wood: 0, grass: 1, farm: 2, paved: 3, pitch: 4, sand: 5, bed: 6, pond: 7, works: 8, platform: 9, town: 10 } as const;
export const HOUSE = { home: 0, block: 1, office: 2, shop: 3, works: 4, shed: 5, church: 6, school: 7, glass: 8 } as const;

export type Outline = Float32Array;
type Box = { x0: number; z0: number; x1: number; z1: number };
export type Street = Box & { kind: number; width: number; line: Outline };
export type Cover = Box & { kind: number; line: Outline };
export type Building = Box & { id: number; kind: number; storeys: number; base: number; eave: number; ridge: number; outline: Outline };
export type Deck = Box & { id: number; kind: number; width: number; line: Outline; height: number[] };
export type Car = { x: number; z: number; turn: number };
export type Tree = { x: number; z: number; h: number };
/** A stretch of the ride along one street. `kind` is one of STREET, or MAIN for a road with a centre line. */
export type RiddenStreet = { from: number; name: string; kind: number; width: number };
export type Crossing = Box & { line: Outline };

/** The map file: whole decimetres, each outline as a first corner and then steps. Written by the map builder. */
type MapFile = {
  ground: { x: number; z: number; step: number; nx: number; nz: number; rise: number[] };
  hills: { x: number; z: number; step: number; nx: number; nz: number; h: number[] };
  water: number[][];
  spans: Array<[number, number]>;
  areas: Array<[number, number[]]>;
  streets: Array<[number, number, number[]]>;
  crossings: number[][];
  decks: Array<[number, number, number, number[], number[]]>;
  buildings: Array<[number, number, number, number, number, number, number[]]>;
  trees: number[];
  /** Metre, side and name. */
  signs: Array<[number, number, string]>;
  lamps: number[];
  cars: number[];
  /** Where someone walks up and down beside the road: metre, side in decimetres and how far. */
  people: number[];
  /** Where the street dips between walls, under another road. */
  cut: [number, number];
  ride: Array<[number, string, number, number]>;
};

export const TILE = 160;
/** Metres between the corners of the ground in a tile close by. */
export const GRID = 5;

function outline(steps: number[]): Outline {
  const line = new Float32Array(steps.length);
  let x = 0, z = 0;
  for (let i = 0; i < steps.length; i += 2) {
    line[i] = (x += steps[i]) / 10;
    line[i + 1] = (z += steps[i + 1]) / 10;
  }
  return line;
}

function bounds(line: Outline, margin = 0): Box {
  const box = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (let i = 0; i < line.length; i += 2) {
    box.x0 = Math.min(box.x0, line[i] - margin);
    box.x1 = Math.max(box.x1, line[i] + margin);
    box.z0 = Math.min(box.z0, line[i + 1] - margin);
    box.z1 = Math.max(box.z1, line[i + 1] + margin);
  }
  return box;
}

const key = (i: number, j: number) => i * 4096 + j;
export const tileOf = (metres: number) => Math.floor(metres / TILE);

/** Finds what touches a tile. */
function index<Item extends Box>(items: Item[]) {
  const tiles = new Map<number, Item[]>();
  for (const item of items)
    for (let i = tileOf(item.x0); i <= tileOf(item.x1); i++)
      for (let j = tileOf(item.z0); j <= tileOf(item.z1); j++) {
        const at = tiles.get(key(i, j));
        if (at) at.push(item);
        else tiles.set(key(i, j), [item]);
      }
  return (i: number, j: number) => tiles.get(key(i, j)) ?? [];
}

const NEAREST = 24;
/** From the middle of the road to the walls where it dips under another one. */
export const TRENCH = 7.2;
/** Metres of forest floor around each tree. */
export const FLOOR = 11;

export function cityData(file: MapFile, course: VirtualCourse, at: ReturnType<typeof roadPath>) {
  const { nx, nz, step, x: west, z: north, rise } = file.ground;
  const heights = new Float32Array(nx * nz);
  for (let j = 0, first = 0; j < nz; j++) {
    let h = (first += rise[j * nx]);
    heights[j * nx] = h / 10;
    for (let i = 1; i < nx; i++) heights[j * nx + i] = (h += rise[j * nx + i]) / 10;
  }
  function natural(x: number, z: number) {
    const u = T.MathUtils.clamp((x - west) / step, 0, nx - 1.001), v = T.MathUtils.clamp((z - north) / step, 0, nz - 1.001);
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, n = j * nx + i;
    return (heights[n] * (1 - s) + heights[n + 1] * s) * (1 - t) + (heights[n + nx] * (1 - s) + heights[n + nx + 1] * s) * t;
  }

  /** Whether the ride is on a bridge there. */
  const bridged = (metre: number) => file.spans.some(([from, to]) => from < to ? metre >= from && metre < to : metre >= from || metre < to);

  /** Whether the ride runs in a trench under another road. The ground has a hole there. */
  const sunken = (metre: number) => metre >= file.cut[0] && metre < file.cut[1];

  const samples: Array<{ x: number; y: number; z: number; metre: number; hidden: boolean }> = [];
  const road = new Map<number, number[]>();
  const cell = (metres: number) => Math.floor(metres / NEAREST);
  for (let metre = 0; metre < course.lengthM; metre++) {
    const { x, z } = at(metre);
    const k = key(cell(x), cell(z));
    const here = road.get(k);
    if (here) here.push(samples.length);
    else road.set(k, [samples.length]);
    samples.push({ x, z, y: elevationAt(metre, course), metre, hidden: bridged(metre) || sunken(metre) });
  }
  /** The ridden road within 24 m of a place, with or without the stretches off the ground. */
  function nearestRoad(x: number, z: number, all = true) {
    let best: { metre: number; y: number; away: number } | undefined;
    for (let i = cell(x) - 1; i <= cell(x) + 1; i++)
      for (let j = cell(z) - 1; j <= cell(z) + 1; j++)
        for (const n of road.get(key(i, j)) ?? []) {
          const s = samples[n];
          if (s.hidden && !all) continue;
          const away = Math.hypot(s.x - x, s.z - z);
          if (away < (best?.away ?? NEAREST)) best = { metre: s.metre, y: s.y, away };
        }
    return best;
  }
  /** Height of the ground. It meets the ridden road level on both sides. */
  function height(x: number, z: number) {
    const own = natural(x, z), near = nearestRoad(x, z, false);
    if (!near) return own;
    return T.MathUtils.lerp(near.y - 0.12, own, T.MathUtils.smoothstep(near.away, 9, 22));
  }

  /** Height of the ground as drawn close by, in flat triangles between the corners of a grid. */
  function drawnHeight(x: number, z: number) {
    const u = x / GRID, v = z / GRID, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    const corner = (a: number, b: number) => height((i + a) * GRID, (j + b) * GRID);
    const right = corner(1, 0), low = corner(0, 1);
    if (s + t <= 1) return corner(0, 0) * (1 - s - t) + right * s + low * t;
    return corner(1, 1) * (s + t - 1) + low * (1 - s) + right * (1 - t);
  }

  const trees: Array<Tree & Box> = [];
  for (let i = 0, x = 0, z = 0; i < file.trees.length; i += 3) {
    x += file.trees[i];
    z += file.trees[i + 1];
    trees.push({ x: x / 2, z: z / 2, h: file.trees[i + 2] / 2, x0: x / 2, x1: x / 2, z0: z / 2, z1: z / 2 });
  }
  const cars: Array<Car & Box> = [];
  for (let i = 0; i < file.cars.length; i += 3) {
    const x = file.cars[i] / 10, z = file.cars[i + 1] / 10;
    cars.push({ x, z, turn: (file.cars[i + 2] * Math.PI) / 180, x0: x, x1: x, z0: z, z1: z });
  }
  /** Buildings and other things that stand in just one tile are kept by their middle. */
  function place<Item extends Box>(item: Item) {
    const x = (item.x0 + item.x1) / 2, z = (item.z0 + item.z1) / 2;
    return { item, x0: x, x1: x, z0: z, z1: z };
  }
  function own<Item extends Box>(items: Item[]) {
    const find = index(items.map(place));
    return (i: number, j: number) => find(i, j).map(({ item }) => item);
  }
  const buildings = file.buildings.map(([id, kind, storeys, base, eave, ridge, steps]): Building => {
    const line = outline(steps);
    return { id, kind, storeys, base: base / 10, eave: eave / 10, ridge: ridge / 10, outline: line, ...bounds(line) };
  });
  const water = file.water.map((steps) => {
    const line = outline(steps);
    return { line, ...bounds(line, 4) };
  });
  return {
    height,
    drawnHeight,
    natural,
    nearestRoad,
    bridged,
    sunken,
    at,
    cut: file.cut,
    trench: Float32Array.from(Array.from({ length: (file.cut[1] - file.cut[0]) / 2 + 1 }, (_, i) => at(file.cut[0] + i * 2)).flatMap(({ x, z }) => [x, z])),
    hills: file.hills,
    signs: file.signs,
    people: Array.from({ length: file.people.length / 3 }, (_, i) => ({ metre: file.people[i * 3], side: file.people[i * 3 + 1] / 10, length: file.people[i * 3 + 2] }))
      .filter(({ metre, length }) => !sunken(metre) && !sunken(metre + length)),
    lamps: file.lamps,
    ride: file.ride.map(([from, name, kind, width]): RiddenStreet => ({ from, name, kind, width: width / 10 })),
    areas: index(file.areas.map(([kind, steps]): Cover => {
      const line = outline(steps);
      return { kind, line, ...bounds(line) };
    })),
    streets: index(file.streets.map(([kind, width, steps]): Street => {
      const line = outline(steps);
      return { kind, width: width / 10, line, ...bounds(line, width / 20 + 2) };
    })),
    crossings: index(file.crossings.map((steps): Crossing => {
      const line = outline(steps);
      return { line, ...bounds(line, 2) };
    })),
    decks: own(file.decks.map(([id, kind, width, steps, height]): Deck => {
      const line = outline(steps);
      return { id, kind, width: width / 10, line, height: height.map((h) => h / 10), ...bounds(line) };
    })),
    water: index(water),
    /** Every building that reaches into a tile, for the ground around it. */
    footprints: index(buildings),
    buildings: own(buildings),
    trees: index(trees),
    /** Trees up the hills, for the forest floor under them. */
    woods: index(trees.filter(({ x, z }) => natural(x, z) > 32).map(({ x, z }) => ({ x, z, x0: x - FLOOR, x1: x + FLOOR, z0: z - FLOOR, z1: z + FLOOR }))),
    cars: index(cars),
  };
}
export type City = ReturnType<typeof cityData>;

/** Fetches the map. A failed download leaves the road and hills to ride through. */
export async function loadCity(course: VirtualCourse, at: ReturnType<typeof roadPath>, signal: AbortSignal): Promise<City> {
  const response = await fetch('/courses/drammen.json', { signal });
  if (!response.ok) throw new Error(`The Drammen map did not load (${response.status})`);
  return cityData(await response.json() as MapFile, course, at);
}
