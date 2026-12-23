import type { Frame, Kit, Point } from './kit';
import type { Sight } from './land';
import { boulder } from './flora';
import { hue, pine } from './lakeside-parts';

const { sin, cos, PI, max, min } = Math;

export type Plant = 'heather' | 'flower' | 'fern' | 'grass' | 'cotton' | 'rock';
export type Cover = { plant: Plant; tints: readonly string[]; size?: number };

/** A low cushion of heather, moss or blueberry, with sprigs sticking out. */
function cushion(k: Kit, f: Frame, r: number, tint: string, tip: string) {
  const sides = 6;
  const ring = (i: number, share: number, y: number) => {
    const a = (i * 2 * PI) / sides, wide = r * share * (1 + 0.16 * sin(a * 2 + r * 40));
    return f(wide * cos(a), y * r, wide * sin(a));
  };
  const top = f(0.1 * r, 0.68 * r, 0);
  for (let i = 0; i < sides; i++) {
    const shade = 0.88 + 0.05 * (i % 3);
    k.quad(tint, ring(i, 1.1, -0.2), ring(i + 1, 1.1, -0.2), ring(i + 1, 0.7, 0.45), ring(i, 0.7, 0.45), shade);
    k.face(tint, shade + 0.08, ring(i, 0.7, 0.45), ring(i + 1, 0.7, 0.45), top);
  }
  blades(k, f, 9, 1.15 * r, tip, 0.75, 0.13 * r);
}

/** Thin blades leaning outwards from one root. */
function blades(k: Kit, f: Frame, count: number, h: number, tint: string, lean = 0.45, wide = 0.05) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, [u, v] = [cos(a), sin(a)], tall = h * (0.75 + 0.25 * cos(i * 1.7));
    k.poly(f, tint, [[-v * wide, -0.05, u * wide], [v * wide, -0.05, -u * wide], [u * h * lean, tall, v * h * lean]], 0.88 + 0.06 * (i % 3));
  }
}

function fern(k: Kit, f: Frame, r: number, tint: string) {
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, [u, v] = [cos(a), sin(a)], w = r * 0.17;
    const [near, far]: Array<[number, number, number]> = [[u * r * 0.55 - v * w, r * 0.62, v * r * 0.55 + u * w], [u * r * 0.55 + v * w, r * 0.62, v * r * 0.55 - u * w]];
    k.poly(f, tint, [[0, 0, 0], near, [u * r * 1.1, r * 0.36, v * r * 1.1], far], 0.84 + 0.07 * (i % 3));
  }
}

function blossom(k: Kit, f: Frame, h: number, r: number, stem: string, tint: string) {
  blades(k, f, 3, h * 0.7, stem);
  k.beam(f, [0, 0, 0], [0.04, h, 0], 0.03, stem);
  k.pillar(f, 0.04, h - r * 0.4, 0, r * 0.35, r * 0.7, tint, r, 5);
}

/** One plant or stone of a cover, its size varied by `r` from 0 to 1. */
function grow(k: Kit, f: Frame & { base: Point }, { plant, tints, size = 1 }: Cover, r: number) {
  const pick = Math.floor(r * 997), s = size * (0.7 + 0.6 * r);
  const tint = tints[pick % tints.length], next = tints[(pick + 1) % tints.length];
  switch (plant) {
    case 'heather': return cushion(k, f, 0.33 * s, tint, next);
    case 'fern': return fern(k, f, 0.75 * s, tint);
    case 'grass': return blades(k, f, 6, 0.75 * s, tint);
    case 'flower': return blossom(k, f, 0.42 * s, 0.1 * s, '#6f7f3c', tint);
    case 'cotton': return blossom(k, f, 0.5 * s, 0.1 * s, '#9a8a4c', tint);
    case 'rock': return boulder(k.face, f.base, 0.5 * s * (r > 0.8 ? 2 : 1));
  }
}

/** Plants of one kind growing together in a long patch beside the road. */
export function drift(k: Kit, along: number, x: number, cover: Cover, o: { count?: number; length?: number; width?: number } = {}) {
  const { count = 30, length = 9, width = 3 } = o, side = Math.sign(x);
  const sea = k.afloat(along, x).base.y;
  for (let i = 0; i < count; i++) {
    const a = k.random() * 2 * PI, r = Math.sqrt(k.random());
    const d = along + (length / 2) * r * cos(a), out = max(4.4, Math.abs(x) + (width / 2) * r * sin(a)), size = k.random();
    const f = k.ground(d, side * out, k.random() * 6);
    const steep = Math.abs(k.rise(d, side * (out + 0.5)) - k.rise(d, side * (out - 0.5)));
    if (f.base.y > sea + 0.25 && steep < 1.3) grow(k, f, cover, size);
  }
}

export type Stretch = {
  name: string;
  from: number;
  to: number;
  side: -1 | 1;
  covers: readonly Cover[];
  /** Patches per 50 m, 9 unless given. */
  drifts?: number;
  /** Nearest and farthest metres from the road. */
  between?: readonly [number, number];
};

const PIECE = 50;

/** Ground cover for a stretch of road, in pieces. Stones keep off the sights that are already there. */
export function coverSights(stretches: readonly Stretch[], others: readonly Sight[]): Sight[] {
  const taken = (metre: number, x: number) => others.some(({ at, clear = [] }) => clear.some(([from, to, left, right]) =>
    // The long approach to a sight is only kept free for the view.
    metre > at + max(from, -to) && metre < at + to && x > left && x < right));
  return stretches.flatMap(({ name, from, to, side, covers, drifts = 9, between: [near, far] = [4.8, 30] }) =>
    Array.from({ length: Math.ceil((to - from) / PIECE) }, (_, piece): Sight => {
      const at = from + (piece + 0.5) * PIECE;
      return {
        name: `${name} ${at}`, at,
        build(k) {
          for (let i = 0; i < drifts; i++) {
            const along = ((i + k.random()) / drifts - 0.5) * PIECE, x = side * (near + (far - near) * k.random() ** 1.6);
            const cover = covers[Math.floor(k.random() * covers.length)], rocks = cover.plant === 'rock';
            if (rocks && taken(at + along, x)) continue;
            if (rocks) drift(k, along, side * max(7, Math.abs(x)), cover, { count: 5, length: 5, width: 4 });
            else drift(k, along, x, cover, { length: 6 + k.random() * 8, width: 1.6 + k.random() * 2.2 });
          }
        },
      };
    }));
}

const LEDGE_PLANTS: readonly Cover[] = [
  { plant: 'heather', tints: ['#8a4a63', '#a85f6c', '#6f6f3f'], size: 1.3 },
  { plant: 'fern', tints: ['#77813c', '#a8893c'], size: 0.9 },
];

/** A shelf of rock along a steep slope, thin at both ends, with moss and small trees on top. */
function ledge(k: Kit, o: { side: number; along: number; length: number; height: number; depth: number; between: readonly [number, number]; band: string }) {
  const { side, along, length, height, depth, between, band } = o, steps = Math.round(length / 2.5), slant = (k.random() - 0.5) * 2;
  /** Where the slope reaches a height. */
  const reach = (d: number, y: number) => {
    let [low, high] = between;
    for (let i = 0; i < 9; i++) {
      const middle = (low + high) / 2;
      if (k.rise(d, side * middle) < y) low = middle;
      else high = middle;
    }
    return high;
  };
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, d = along + (t - 0.5) * length, y = height + slant * t, x = reach(d, y);
    const out = depth * min(1, 6 * t, 6 * (1 - t)) * (0.35 + 0.65 * k.random()), thick = 0.2 + depth * (0.35 + 0.5 * k.random()) * min(1, 4 * t, 4 * (1 - t));
    const point = (from: number, up: number) => k.ground(d, side * x)(from - x, up, 0);
    // The underside runs back into the rock, so the shelf never hangs clear of a near-upright face.
    const below = -thick - out * 2.2 - 0.3, inside = max(x - thick * 0.25, reach(d, k.rise(d, side * x) + below) + 0.3);
    return {
      x, out, point,
      back: point(x + 0.5, 0.1),
      edge: point(x - out, 0),
      middle: point(x - out * 0.92, -thick * 0.4),
      low: point(x - out * 0.75, -thick),
      foot: point(inside, below),
    };
  });
  for (let i = 0; i < steps; i++) {
    const [a, b] = [rows[i], rows[i + 1]], shade = 0.9 + 0.1 * k.random();
    k.quad(i % 3 ? '#6f6a42' : '#83603f', a.back, b.back, b.edge, a.edge, shade);
    k.quad(band, a.edge, b.edge, b.middle, a.middle, shade);
    k.quad('#786669', a.middle, b.middle, b.low, a.low, shade);
    k.quad('#625256', a.low, b.low, b.foot, a.foot, shade);
  }
  for (const { out, x, point } of rows) {
    if (out < depth * 0.5) continue;
    const spot = point(x - out * 0.5, 0.02), f = Object.assign((u: number, y: number, v: number) => spot.clone().set(spot.x + u, spot.y + y, spot.z + v), { base: spot });
    if (k.random() < 0.16) pine(k, f, 0, 0, 2 + k.random() * 2.2, { tint: '#28504a' });
    else if (k.random() < 0.75) grow(k, f, LEDGE_PLANTS[Math.floor(k.random() * 2)], k.random());
  }
}

/** Ledges at many heights over 50 m of cliff, except in the gaps left for a waterfall. */
export function cliff(at: number, side: -1 | 1, o: { low: number; high: number; between: readonly [number, number]; depth?: number; count?: number; gaps?: ReadonlyArray<readonly [number, number]> }): Sight {
  const { low, high, between, depth = 1.5, count = 8, gaps = [] } = o;
  return {
    name: `Ledges ${at}`, at,
    build(k) {
      for (let i = 0; i < count; i++) {
        // Steps of the golden ratio spread them evenly, so no stretch of wall stays bare.
        const length = 18 + k.random() * 24, along = (((i + k.random() * 0.4) * 0.618 + 0.3) % 1 - 0.5) * PIECE, height = low + ((i + k.random()) / count) * (high - low);
        if (gaps.some(([from, to]) => at + along + length / 2 > from && at + along - length / 2 < to)) continue;
        ledge(k, { side, along, length, height, depth: depth * (0.6 + 0.6 * k.random()), between, band: ['#8a736c', '#967d70', '#7f6a6b'][i % 3] });
      }
    },
  };
}

/** A dark evergreen shrub shaped like a flame. */
export function juniper(k: Kit, along: number, x: number, h: number) {
  const f = k.ground(along, x, k.random() * 6);
  k.pillar(f, 0, -0.3, 0, h * 0.2, h * 0.55, '#33553f', h * 0.27, 6, false);
  k.pillar(f, 0, h * 0.55 - 0.3, 0, h * 0.27, h * 0.5, '#446a47', 0.02, 6);
  k.pillar(f, h * 0.24, -0.3, 0.1, h * 0.15, h * 0.62, '#3c6044', 0.02, 5);
}

export function stump(k: Kit, along: number, x: number, r = 0.6) {
  const f = k.ground(along, x, k.random() * 6);
  k.pillar(f, 0, -0.4, 0, r * 1.25, 0.95, hue.bark, r, 8, false);
  k.pillar(f, 0, 0.55, 0, r, 0.02, '#d99a5c', r, 8);
  k.pillar(f, 0, 0.57, 0, r * 0.55, 0.02, '#b87843', r * 0.55, 8);
  for (let i = 0; i < 4; i++) {
    const [u, v, h] = [r * 1.5 * cos(i * 1.1), r * 1.5 * sin(i * 1.1), 0.18 + (i % 3) * 0.08];
    k.pillar(f, u, -0.05, v, 0.05, h, hue.cream, 0.04, 5);
    k.pillar(f, u, h - 0.05, v, 0.17, 0.12, hue.scarlet, 0.03, 6);
  }
}

/** Hay hung to dry on long racks, as on Norwegian farms. */
export function hayRack(k: Kit, along: number, x: number, length = 9) {
  const steps = Math.round(length / 1.5);
  for (let i = 0; i <= steps; i++) {
    const d = along + (i / steps - 0.5) * length, f = k.ground(d, x);
    if (i % 2 === 0) k.beam(f, [0, -0.4, 0], [0, 1.95, 0], 0.12, hue.wood);
    if (i === steps) continue;
    const next = k.ground(d + length / steps, x);
    for (const u of [-1, 1]) for (const [row, tint] of ['#d9ae55', '#c99a45', '#e6c06a'].entries()) {
      const y = 1.75 - row * 0.52, hang = 0.52 + 0.13 * ((i * 2 + row) % 3);
      k.quad(tint, f(0.06 * u, y, 0), next(0.06 * u, y, 0), next(0.42 * u, y - hang, 0), f(0.42 * u, y - hang, 0), u < 0 ? 1 : 0.86);
    }
  }
}

export function beehives(k: Kit, along: number, x: number, count = 4) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + (i - (count - 1) / 2) * 1.7, x, 0.25 * sin(i * 3)), tint = [hue.cream, hue.gold, '#7fa7a0', '#d8765a'][i % 4];
    for (const u of [-0.35, 0.35]) k.box(f, u, -0.3, 0, 0.12, 0.65, 0.8, hue.bark);
    for (let tier = 0; tier < 2 + (i % 2); tier++) k.box(f, 0, 0.35 + tier * 0.44, 0, 0.95 - tier * 0.05, 0.41, 0.9, tint, 1 - tier * 0.05);
    k.box(f, 0, 0.35 + (2 + (i % 2)) * 0.44, 0, 1.1, 0.1, 1.05, hue.slate);
    k.box(f, -0.49, 0.42, 0, 0.03, 0.07, 0.4, '#2d2529');
  }
}

/** Barrels, crates and round floats left by the fishermen. */
export function gear(k: Kit, along: number, x: number) {
  const f = k.ground(along, x, 0.3 + k.random());
  for (const [i, [u, v]] of [[0, 0], [0.95, 0.5], [0.3, 1.1]].entries()) {
    k.pillar(f, u, -0.2, v, 0.4, 0.6, ['#8d5a3b', '#a56a40', hue.petrol][i], 0.46, 9, false);
    k.pillar(f, u, 0.4, v, 0.46, 0.55, ['#8d5a3b', '#a56a40', hue.petrol][i], 0.4, 9);
    for (const y of [0.12, 0.66]) k.pillar(f, u, y, v, 0.47, 0.08, hue.navy, 0.47, 9, false);
  }
  for (const [u, y, v] of [[-1.3, -0.1, 0.6], [-1.5, -0.1, -0.7], [-1.35, 0.5, 0.1]]) {
    k.box(f, u, y, v, 1, 0.6, 1.1, hue.plank);
    for (const side of [-0.3, 0.05]) k.box(f, u, y + side + 0.36, v, 1.04, 0.1, 1.14, '#d39a5f');
  }
  for (let i = 0; i < 5; i++) k.ball(f, 0.3 + 0.55 * i * cos(i), 0.2, -1.1 - 0.3 * (i % 2), 0.27, i % 2 ? hue.gold : hue.scarlet, 0.27, 7, 4);
}

/** A little mountain pool with a stony rim and cotton grass. */
export function pool(k: Kit, along: number, x: number, r = 3) {
  const f = k.ground(along, x), edge = (i: number, share: number) => {
    const a = (i * PI) / 7, wide = r * share * (1 + 0.14 * sin(a * 3));
    return k.ground(along + wide * 1.3 * sin(a), x + wide * cos(a))(0, 0.12, 0);
  };
  for (let i = 0; i < 14; i++) {
    k.face('#4f98a0', 0.92 + 0.05 * (i % 3), f(0, 0.14, 0), edge(i, 1), edge(i + 1, 1));
    k.quad('#8f7f6a', edge(i, 1), edge(i + 1, 1), edge(i + 1, 1.16), edge(i, 1.16));
    if (i % 3 === 0) boulder(k.face, edge(i, 1.12), 0.25 + k.random() * 0.3);
  }
  for (const side of [-1, 1]) drift(k, along + side * r * 1.5, x, { plant: 'cotton', tints: ['#fff6e2', '#f3e6cc'], size: 1.2 }, { count: 14, length: 3, width: r * 1.5 });
}

/** A broad outcrop of bare rock with lichen and boulders on it. */
export function outcrop(k: Kit, along: number, x: number, s = 1) {
  const f = k.ground(along, x, k.random() * 6), tints = ['#7d6d6f', '#93807b', '#a8968a'];
  k.pillar(f, 0, -1.4, 0, 2.7 * s, 1.4 + 0.7 * s, tints[0], 2.1 * s, 7);
  k.pillar(f, 0.5 * s, 0.68 * s, 0.3 * s, 1.6 * s, 0.6 * s, tints[1], 1.05 * s, 6);
  k.pillar(f, 0.7 * s, 1.26 * s, 0.2 * s, 0.75 * s, 0.4 * s, tints[2], 0.4 * s, 5);
  for (let i = 0; i < 5; i++) cushion(k, k.ground(along + 3 * s * cos(i * 1.3), x + 2.8 * s * sin(i * 1.3), i), min(0.7, 0.55 * s), ['#8a4a63', '#6f7440'][i % 2], '#a86a72');
}
