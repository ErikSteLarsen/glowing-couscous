import * as T from 'three';
import { elevationAt, type VirtualCourse } from '@/lib/ride/virtual-course';
import { loadTownMap } from './town-map';
import type { RealRouteId } from '@/lib/ride/real-routes';
import type { roadPath } from './terrain';

/** Streets by what they carry, as numbered in the map file. */
export const STREET = { road: 0, service: 1, pedestrian: 2, path: 3, cycleway: 4, track: 5, motorway: 6, rail: 7 } as const;
export const MAIN = 10;
export const COVER = { wood: 0, grass: 1, farm: 2, paved: 3, pitch: 4, sand: 5, bed: 6, pond: 7, works: 8, platform: 9, town: 10, bare: 11 } as const;
export const HOUSE = { home: 0, block: 1, office: 2, shop: 3, works: 4, shed: 5, church: 6, school: 7, glass: 8, canopy: 9 } as const;

export type Outline = Float32Array;
type Box = { x0: number; z0: number; x1: number; z1: number };
/** `ridden`: a piece of the ridden road itself. */
export type Street = Box & { kind: number; width: number; line: Outline; ridden?: boolean };
/** The first line is its edge, the others are holes. */
export type Cover = Box & { kind: number; lines: Outline[] };
export type Building = Box & { id: number; kind: number; storeys: number; /** The ridge runs along the shorter sides. */ across: boolean; base: number; eave: number; ridge: number; outline: Outline; tint?: string; roof?: string };
/** `landed`: whether its first and last end rest on the land instead of running on into another bridge. */
export type Deck = Box & { id: number; kind: number; width: number; line: Outline; height: number[]; landed: readonly [boolean, boolean] };
export type Car = { x: number; z: number; turn: number };
/** What the forest map says grows there. In towns it mostly says nothing. */
export const WOOD = { unknown: 0, spruce: 1, pine: 2, broadleaf: 3 } as const;
export type Tree = { x: number; z: number; h: number; wood: number };
/** A stretch of the ride along one street. `kind` is one of STREET, or MAIN for a road with a centre line. */
export type RiddenStreet = { from: number; name: string; kind: number; width: number };
export type Crossing = Box & { line: Outline };

/** The map file: whole decimetres, each outline as a first corner and then steps. Written by the map builder. */
export type MapFile = {
  ground: { x: number; z: number; step: number; nx: number; nz: number; rise: number[] };
  /** `cover` has a digit for each place: 0 fields, 1 forest, 2 town, 3 water. */
  hills: { x: number; z: number; step: number; nx: number; nz: number; h: number[]; cover?: string };
  water: number[][];
  /** Height of the water where it lies above the sea; 0 is no such water near. */
  level?: { x: number; z: number; step: number; nx: number; nz: number; h: number[] };
  /** Metres above the sea of the valley floor. Woods well above it are mostly spruce. */
  valley?: number;
  spans: Array<[number, number]>;
  /** Spans to draw a plain bridge under, each with the open map's numbers of the bridges there. */
  bridges?: Array<[from: number, to: number, ...ids: number[]]>;
  areas: Array<[kind: number, ...lines: number[][]]>;
  streets: Array<[number, number, number[]]>;
  crossings: number[][];
  decks: Array<[number, number, number, number[], number[]]>;
  /** The last number is the building's place in `paints`, when its colours are known. */
  buildings: Array<[id: number, kind: number, storeys: number, base: number, eave: number, ridge: number, outline: number[], paint?: number]>;
  paints?: Array<[wall: string, roof: string]>;
  /** x and z in half metres, as steps, then the height in half metres plus a hundred for each kind in WOOD. */
  trees: number[];
  /** Open map numbers of the bridges with a steel frame above the road. */
  trusses?: number[];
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

const key = (i: number, j: number) => i * 8192 + j;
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

/** Streets paved like a road, that open into each other where they meet. */
export const drivable = (kind: number) => kind === STREET.road || kind === STREET.motorway || kind === STREET.service;
/** Main roads have a centre line and edge lines. */
export const marked = (kind: number, width: number) => kind === STREET.motorway || (kind === STREET.road && width >= 6.6);
/** Metres from the ridden road within which a street alongside is the same street. */
const SAME = 3.2;
/** Metres of the ridden road in one piece of the map. */
const PIECE = 40;
const NEAREST = 24;
/** From the middle of the road to the walls where it dips under another one. */
export const TRENCH = 7.2;
/** Metres from a place to the nearest point of a line. */
export function awayFrom(line: Outline, x: number, z: number): number {
  let least = Infinity;
  for (let n = 2; n < line.length; n += 2) {
    const ax = line[n - 2], az = line[n - 1], dx = line[n] - ax, dz = line[n + 1] - az;
    const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return least;
}

/** Metres from the middle of the ridden road to where the land beside it may rise or fall, and how steeply it does. */
const VERGE = 8.5, BANK = 0.7;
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

  const { level } = file;
  /** Height of the nearest water: the sea, or a river or lake above it. */
  function waterLevel(x: number, z: number) {
    if (!level) return 0;
    const u = T.MathUtils.clamp((x - level.x) / level.step, 0, level.nx - 1.001), v = T.MathUtils.clamp((z - level.z) / level.step, 0, level.nz - 1.001);
    const i = Math.floor(u), j = Math.floor(v);
    let sum = 0, weight = 0;
    // Only the corners that have water near them count.
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const h = level.h[(j + b) * level.nx + i + a], w = Math.abs(1 - a - (u - i)) * Math.abs(1 - b - (v - j)) + 1e-6;
      if (h > 0) {
        sum += h * w;
        weight += w;
      }
    }
    return weight ? sum / weight / 10 : 0;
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
  /** The ridden road within reach of a place, 24 m unless told otherwise, with or without the stretches off the ground. */
  function nearestRoad(x: number, z: number, all = true, reach = NEAREST) {
    let best: { metre: number; y: number; away: number } | undefined;
    for (let i = cell(x - reach); i <= cell(x + reach); i++)
      for (let j = cell(z - reach); j <= cell(z + reach); j++)
        for (const n of road.get(key(i, j)) ?? []) {
          const s = samples[n];
          if (s.hidden && !all) continue;
          const away = Math.hypot(s.x - x, s.z - z);
          if (away < (best?.away ?? reach)) best = { metre: s.metre, y: s.y, away };
        }
    return best;
  }
  /** Where bridges over the ridden road come from their banks: a place on the edge, the way out over the land, and half the width. */
  const banks = file.decks.flatMap(([, , width, steps, high]) => {
    const line = outline(steps), n = line.length;
    return [[0, 2, 0], [n - 2, n - 4, high.length - 1]].flatMap(([a, b, h]) => {
      const [x, z] = [line[a], line[a + 1]], road = nearestRoad(x, z, false);
      if (!road || road.away < 7 || high[h] / 10 - road.y < 3.5) return [];
      const long = Math.hypot(x - line[b], z - line[b + 1]) || 1;
      return [{ x, z, ax: (x - line[b]) / long, az: (z - line[b + 1]) / long, half: width / 20 + 1.5 }];
    });
  });
  /** How much of its bank a place keeps although the ridden road is near: all of it behind the end of a bridge. */
  function banked(x: number, z: number) {
    let most = 0;
    for (const { x: a, z: b, ax, az, half } of banks) {
      const out = (x - a) * ax + (z - b) * az, side = Math.abs((x - a) * az - (z - b) * ax);
      if (out < 0 || out > 25 || side > half + 7) continue;
      most = Math.max(most, Math.min(1, out / 1.5) * (1 - T.MathUtils.smoothstep(side, half, half + 7)));
    }
    return most;
  }
  /**
   * Height of the ground. It lies level with the ridden road on both sides, then rises or falls to the land as a bank.
   * A bridge's bank comes in only beyond the level verge, or the flat triangles the ground is drawn in carry it over the road.
   */
  function height(x: number, z: number) {
    const own = natural(x, z), near = nearestRoad(x, z, false);
    let ground = own;
    if (near) {
      const level = near.y - 0.12, steep = Math.max(0, near.away - VERGE) * BANK;
      ground = T.MathUtils.lerp(T.MathUtils.clamp(own, level - steep, level + steep), own, Math.max(T.MathUtils.smoothstep(near.away, 16, 24), banked(x, z) * T.MathUtils.smoothstep(near.away, VERGE, 10)));
    }
    // Where a ridden bridge lands, the land stays under it.
    const over = nearestRoad(x, z, true, VERGE);
    return over && bridged(over.metre) ? Math.min(ground, over.y - 0.3) : ground;
  }

  /** Height of the ground as drawn close by, in flat triangles between the corners of a grid. */
  function drawnHeight(x: number, z: number) {
    const u = x / GRID, v = z / GRID, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    const corner = (a: number, b: number) => height((i + a) * GRID, (j + b) * GRID);
    const right = corner(1, 0), low = corner(0, 1);
    if (s + t <= 1) return corner(0, 0) * (1 - s - t) + right * s + low * t;
    return corner(1, 1) * (s + t - 1) + low * (1 - s) + right * (1 - t);
  }

  const ride = file.ride.map(([from, name, kind, width]): RiddenStreet => ({ from, name, kind: marked(kind, width / 10) ? MAIN : kind, width: width / 10 }));
  function street(metre: number): RiddenStreet {
    return ride.findLast(({ from }) => from <= metre) ?? { from: 0, name: '', kind: MAIN, width: 6.6 };
  }
  /** Half the width of the ridden road. It changes over 20 m instead of in a step. */
  function half(metre: number) {
    const here = street(metre), before = street(Math.max(0, here.from - 1));
    return Math.max(3.05, T.MathUtils.lerp(before.width, here.width, Math.min(1, (metre - here.from) / 20)) / 2);
  }

  function strip(kind: number, width: number, line: Outline): Street {
    return { kind, width, line, ...bounds(line, width / 2 + 2) };
  }
  /** The parts of a street of the open map that are not the ridden road itself, which is drawn along its own line. */
  function besideRide(kind: number, width: number, line: Outline) {
    if (kind === STREET.rail) return [strip(kind, width, line)];
    const parts: Street[] = [];
    let part = [line[0], line[1]];
    const finish = () => {
      if (part.length > 2) parts.push(strip(kind, width, Float32Array.from(part)));
    };
    for (let n = 2; n < line.length; n += 2) {
      const [ax, az, bx, bz] = [line[n - 2], line[n - 1], line[n], line[n + 1]];
      // A street under a ridden bridge is another street.
      const on = (t: number) => {
        const near = nearestRoad(ax + (bx - ax) * t, az + (bz - az) * t, true, SAME);
        return near && !bridged(near.metre) ? near : undefined;
      };
      const middle = on(0.5), start = middle && on(0), end = start && on(1);
      // Going the same way too, or it only crosses.
      const run = Math.hypot(bx - ax, bz - az), ridden = start && end ? Math.abs(end.metre - start.metre) : 0;
      if (end && Math.min(ridden, course.lengthM - ridden) > run * 0.8) {
        finish();
        part = [bx, bz];
      } else part.push(bx, bz);
    }
    finish();
    return parts;
  }
  const streets = file.streets.flatMap(([kind, width, steps]) => besideRide(kind, width / 10, outline(steps)));
  for (let from = 0; from < course.lengthM; from += PIECE) {
    const line: number[] = [];
    const end = Math.min(from + PIECE, course.lengthM);
    for (let metre = from; metre <= end; metre += 4) {
      if (bridged(metre) || sunken(metre)) continue;
      const { x, z } = at(metre);
      line.push(x, z);
    }
    const { kind } = street(from);
    if (line.length > 2) streets.push({ ...strip(kind === MAIN ? STREET.road : kind, 2 * half(from + PIECE / 2), Float32Array.from(line)), ridden: true });
  }
  const streetsAt = index(streets);

  /** What a point beside the ridden road at `metre` lies on: another street that runs into it, one alongside, or neither. */
  function joining(metre: number, side: number): 'across' | 'alongside' | undefined {
    if (bridged(metre)) return;
    const { x, z } = at(metre, side), ahead = at(metre + 1), here = at(metre);
    let found: 'alongside' | undefined;
    for (const { kind, width, line, ridden, x0, x1, z0, z1 } of streetsAt(tileOf(x), tileOf(z))) {
      if (ridden || !drivable(kind) || x < x0 || x > x1 || z < z0 || z > z1) continue;
      for (let n = 2; n < line.length; n += 2) {
        const ax = line[n - 2], az = line[n - 1], dx = line[n] - ax, dz = line[n + 1] - az, run = Math.hypot(dx, dz);
        if (!run) continue;
        const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / run ** 2, 0, 1);
        if (Math.hypot(ax + dx * t - x, az + dz * t - z) > width / 2) continue;
        const along = Math.abs((dx * (ahead.x - here.x) + dz * (ahead.z - here.z)) / run);
        if (along < 0.85 && kind !== STREET.service) return 'across';
        found = 'alongside';
      }
    }
    return found;
  }

  /** Where people cross the ridden road: metre, and from where to where across it. */
  const zebras = file.crossings.flatMap((steps) => {
    const line = outline(steps), n = line.length - 2;
    const near = nearestRoad((line[0] + line[n]) / 2, (line[1] + line[n + 1]) / 2);
    if (!near || near.away > 7 || bridged(near.metre)) return [];
    const here = at(near.metre), right = at(near.metre, 1).sub(here);
    const [a, b] = [0, n].map((i) => (line[i] - here.x) * right.x + (line[i + 1] - here.z) * right.z), wide = half(near.metre);
    if (a * b > 0 || Math.abs(a - b) < Math.hypot(line[n] - line[0], line[n + 1] - line[1]) * 0.7) return [];
    return [{ metre: near.metre, from: Math.max(-wide, Math.min(a, b)), to: Math.min(wide, Math.max(a, b)) }];
  });

  const trees: Array<Tree & Box> = [];
  for (let i = 0, x = 0, z = 0; i < file.trees.length; i += 3) {
    x += file.trees[i];
    z += file.trees[i + 1];
    trees.push({ x: x / 2, z: z / 2, h: (file.trees[i + 2] % 100) / 2, wood: Math.floor(file.trees[i + 2] / 100), x0: x / 2, x1: x / 2, z0: z / 2, z1: z / 2 });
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
  const buildings = file.buildings.map(([id, kind, storeys, base, eave, ridge, steps, colours]): Building => {
    const line = outline(steps), paint = file.paints?.[colours ?? -1];
    return { id, kind, storeys: storeys % 100, across: storeys >= 100, base: base / 10, eave: eave / 10, ridge: ridge / 10, outline: line, tint: paint?.[0], roof: paint?.[1], ...bounds(line) };
  });
  const ends = new Map<string, number>();
  const corner = (steps: number[], last: boolean) => {
    const line = outline(steps), n = last ? line.length - 2 : 0;
    return `${Math.round(line[n])},${Math.round(line[n + 1])}`;
  };
  for (const [, , , steps] of file.decks) for (const last of [false, true]) ends.set(corner(steps, last), (ends.get(corner(steps, last)) ?? 0) + 1);
  const water = file.water.map((steps) => {
    const line = outline(steps);
    return { line, ...bounds(line, 4) };
  });
  const waterAt = index(water);
  function wet(x: number, z: number) {
    let inside = false;
    for (const { line, x0, x1, z0, z1 } of waterAt(tileOf(x), tileOf(z))) {
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      for (let n = 0, m = line.length - 2; n < line.length; m = n, n += 2)
        if (line[n + 1] > z !== line[m + 1] > z && x < ((line[m] - line[n]) * (z - line[n + 1])) / (line[m + 1] - line[n + 1]) + line[n]) inside = !inside;
    }
    return inside;
  }
  const footprints = index(buildings);
  /** Whether a pier there would stand on a road or a railway. */
  function onLane(x: number, z: number, reach: number) {
    return streetsAt(tileOf(x), tileOf(z)).some(({ kind, width, line, x0, x1, z0, z1 }) => {
      if (!(drivable(kind) || kind === STREET.rail) || x < x0 - reach || x > x1 + reach || z < z0 - reach || z > z1 + reach) return false;
      return awayFrom(line, x, z) < width / 2 + reach;
    });
  }
  const quays = new Map<number, boolean>();
  /** Whether a shore is built: a wall of stone in the town, and grass down to the water elsewhere. Told in squares of 16 m. */
  function quay(x: number, z: number) {
    // The file without lakes is Drammen, whose river has stone banks all along.
    if (!level) return true;
    const a = Math.round(x / 16), b = Math.round(z / 16), known = quays.get(key(a, b));
    if (known !== undefined) return known;
    const px = a * 16, pz = b * 16, i = tileOf(px), j = tileOf(pz);
    const close = ({ x0, x1, z0, z1 }: Box, reach: number) => px > x0 - reach && px < x1 + reach && pz > z0 - reach && pz < z1 + reach;
    const built = footprints(i, j).some((house) => house.kind !== HOUSE.home && house.kind !== HOUSE.shed && close(house, 16))
      || streetsAt(i, j).some((street) => (street.kind === STREET.road || street.kind === STREET.motorway || street.kind === STREET.pedestrian) && close(street, 14) && awayFrom(street.line, px, pz) < street.width / 2 + 9);
    quays.set(key(a, b), built);
    return built;
  }
  const valley = file.valley ?? 0;
  return {
    quay,
    onLane,
    valley,
    /** Whether the file says which trees stand in a forest, and of what kind. */
    knowsWoods: trees.some(({ wood }) => wood > 0),
    lakes: level !== undefined,
    waterLevel,
    wet,
    bridges: file.bridges ?? [],
    trusses: new Set(file.trusses),
    height,
    drawnHeight,
    natural,
    nearestRoad,
    bridged,
    sunken,
    at,
    cut: file.cut,
    trench: Float32Array.from(Array.from({ length: file.cut[1] > file.cut[0] ? (file.cut[1] - file.cut[0]) / 2 + 1 : 0 }, (_, i) => at(file.cut[0] + i * 2)).flatMap(({ x, z }) => [x, z])),
    hills: file.hills,
    signs: file.signs,
    people: Array.from({ length: file.people.length / 3 }, (_, i) => ({ metre: file.people[i * 3], side: file.people[i * 3 + 1] / 10, length: file.people[i * 3 + 2] }))
      .filter(({ metre, length }) => !sunken(metre) && !sunken(metre + length)),
    lamps: file.lamps,
    street,
    half,
    joining,
    zebras,
    areas: index(file.areas.map(([kind, ...steps]): Cover => {
      const lines = steps.map(outline);
      return { kind, lines, ...bounds(lines[0]) };
    })),
    streets: streetsAt,
    crossings: index(file.crossings.map((steps): Crossing => {
      const line = outline(steps);
      return { line, ...bounds(line, 2) };
    })),
    decks: own(file.decks.map(([id, kind, width, steps, height]): Deck => {
      const line = outline(steps);
      return { id, kind, width: width / 10, line, height: height.map((h) => h / 10), landed: [ends.get(corner(steps, false)) === 1, ends.get(corner(steps, true)) === 1], ...bounds(line) };
    })),
    water: waterAt,
    /** Every building that reaches into a tile, for the ground around it. */
    footprints,
    buildings: own(buildings),
    trees: index(trees),
    /** Trees up the hills, for the forest floor under them. */
    woods: index(trees.filter(({ x, z }) => natural(x, z) > valley + 32).map(({ x, z }) => ({ x, z, x0: x - FLOOR, x1: x + FLOOR, z0: z - FLOOR, z1: z + FLOOR }))),
    cars: index(cars),
  };
}
export type City = ReturnType<typeof cityData>;

/** Loads the map. A failed download leaves the road and hills to ride through. */
export async function loadCity(id: RealRouteId, course: VirtualCourse, at: ReturnType<typeof roadPath>, signal: AbortSignal): Promise<City> {
  const text = await loadTownMap(id);
  signal.throwIfAborted();
  return cityData(JSON.parse(text) as MapFile, course, at);
}
