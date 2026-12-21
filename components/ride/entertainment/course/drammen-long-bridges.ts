import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes, Update } from './kit';
import { MOTORWAY_EAST, MOTORWAY_WEST, RAIL_HOLMEN, RAIL_PLATE, RAIL_TRUSS } from './drammen-new-outlines';
import { lamp, ribbon, track, type Track } from './drammen-new-parts';

/** The motorway viaduct in eight parts, the railway bridges, and what moves on and under them. */
const CONCRETE = '#b4b2aa', SHADE = '#8f8e87', SCREEN = '#8fb7b0', IRON = '#5b5148', GIRDER = '#3a4643';
type Long = { piers: readonly number[]; line: ReadonlyArray<readonly number[]> };
const pair: readonly Long[] = [
  MOTORWAY_EAST,
  { piers: MOTORWAY_WEST.piers.map((i) => MOTORWAY_WEST.line.length - 1 - i), line: [...MOTORWAY_WEST.line].reverse() },
];

function viaduct(k: Shapes, f: Frame, t: Track, piers: readonly number[], outer: number) {
  ribbon(k, f, t, '#5b5f62', [[-4.9, 0], [4.9, 0]]);
  ribbon(k, f, t, CONCRETE, [[-4.9, 0.8], [-4.9, -0.45], [-2.9, -0.8], [-2.3, -2.3], [2.3, -2.3], [2.9, -0.8], [4.9, -0.45], [4.9, 0.8]]);
  ribbon(k, f, t, SCREEN, [[outer * 4.95, -0.5], [outer * 4.98, 1.35]]);
  for (const u of [-1.7, 1.7]) ribbon(k, f, t, '#d9dbd6', [[u - 0.08, 0.05], [u + 0.08, 0.05]]);
  for (const i of piers) {
    const ground = t.line[i][3], low = ground < 0.6 ? -4.5 : ground - 2, deep = t.line[i][2];
    const p = (a: number, u: number, y: number) => {
      const [x, , z] = t.at(i, u, 0), side = t.at(i, u + 1, 0);
      return f(x + (side[2] - z) * a, y, z - (side[0] - x) * a);
    };
    const ring = [[-0.7, -1.7], [0.7, -1.7], [1, 0], [0.7, 1.7], [-0.7, 1.7], [-1, 0]];
    ring.forEach(([a, u], n) => { const [b, v] = ring[(n + 1) % 6]; k.quad(n % 2 ? '#a5a39b' : CONCRETE, p(a, u, low), p(b, v, low), p(b, v, deep - 2.2), p(a, u, deep - 2.2)); });
  }
}
const PARTS = 8;
const motorway: Landmark[] = Array.from({ length: PARTS }, (_, n) => {
  const cuts = pair.map(({ piers, line }) => {
    const from = Math.round((n * (line.length - 1)) / PARTS), to = Math.round(((n + 1) * (line.length - 1)) / PARTS);
    return { line: line.slice(from, to + 1), piers: piers.filter((i) => i >= from && i < to).map((i) => i - from) };
  });
  const { middle, reach } = track([...cuts[0].line, ...cuts[1].line]);
  return {
    name: `Drammensbrua ${n + 1}`, at: middle, base: 0, reach,
    build(k: Shapes, f: Frame) {
      const lanes = cuts.map(({ line }) => track(line, middle)), a = lanes[0].at(0, 1, 0), b = lanes[0].at(0, 0, 0), c = lanes[1].at(0, 0, 0);
      const right = (a[0] - b[0]) * (c[0] - b[0]) + (a[2] - b[2]) * (c[2] - b[2]) > 0 ? 1 : -1;
      lanes.forEach((t, j) => viaduct(k, f, t, cuts[j].piers, j ? right : -right));
      for (let s = 20; s < lanes[0].length; s += 46) { lamp(k, f, lanes[0], s, right * 4.6, 10, -right * 1.6); lamp(k, f, lanes[1], Math.min(s, lanes[1].length), -right * 4.6, 10, right * 1.6); }
    },
  };
});

/** Wide piers under a railway deck, only where there is height for them. */
function railPiers(k: Shapes, f: Frame, t: Track, piers: readonly number[], deep: number) {
  for (const i of piers) {
    const [, , y, ground] = t.line[i];
    if (y - deep - ground < 2) continue;
    const s = t.far[i], low = (ground < 0.6 ? -4.5 : ground - 2) - y, p = (a: number, u: number, h: number) => f(...t.spot(s + a, u, h));
    const ring = [[-1.1, -3], [1.1, -3], [1.1, 3], [-1.1, 3]];
    ring.forEach(([a, u], n) => {
      const [b, v] = ring[(n + 1) % 4];
      k.quad(n % 2 ? '#a19d93' : CONCRETE, p(a, u, low), p(b, v, low), p(b, v, -deep - 1.4), p(a, u, -deep - 1.4));
      k.quad(CONCRETE, p(a, u, -deep - 1.4), p(b, v, -deep - 1.4), p(b, v * 1.55, -deep), p(a, u * 1.55, -deep));
    });
  }
}
function rails(k: Shapes, f: Frame, t: Track, half: number, middles: readonly number[]) {
  ribbon(k, f, t, '#77716a', [[-half, -0.3], [half, -0.3]]);
  for (const m of middles) for (const u of [-0.75, 0.75]) ribbon(k, f, t, '#4b4543', [[m + u - 0.06, -0.3], [m + u - 0.06, -0.12], [m + u + 0.06, -0.12], [m + u + 0.06, -0.3]]);
}
function wires(k: Shapes, f: Frame, t: Track, u: number, reach: number) {
  for (let s = 12; s < t.length; s += 48) {
    k.beam(f, t.spot(s, u, -0.3), t.spot(s, u, 7), 0.28, '#7b8184', 0.2);
    k.beam(f, t.spot(s, u, 6.2), t.spot(s, u + reach, 6.4), 0.12, '#7b8184');
  }
  ribbon(k, f, t, '#565b5e', [[u + reach, 5.6], [u + reach, 5.64]]);
}
/** The double-track bridge of steel plates with glass screens, beside the road on Telthusgata. */
function plates(k: Shapes, f: Frame, t: Track, piers: readonly number[]) {
  rails(k, f, t, 4.4, [-2.2, 2.2]);
  for (const v of [-1, 1]) {
    ribbon(k, f, t, GIRDER, [[v * 4.4, 0.9], [v * 4.5, 0.9], [v * 4.5, -1.3], [v * 3.9, -1.3]]);
    ribbon(k, f, t, '#9fb5ad', [[v * 4.46, 0.95], [v * 4.46, 2]]);
    for (let s = 2; s < t.length; s += 4) k.beam(f, t.spot(s, v * 4.58, -1.3), t.spot(s, v * 4.58, 2.05), 0.22, GIRDER);
  }
  ribbon(k, f, t, SHADE, [[-3.9, -1.3], [3.9, -1.3]]);
  railPiers(k, f, t, piers, 1.3);
  wires(k, f, t, 4.95, -2.75);
}
/** The older riveted lattice bridge: two trusses with the trains running between them. */
function lattice(k: Shapes, f: Frame, t: Track, piers: readonly number[]) {
  rails(k, f, t, 2.9, [0]);
  const from = t.line.findIndex((p) => p[3] < 0.5), last = t.line.findLastIndex((p) => p[3] < 0.5);
  // The land spans are shallow: the ridden road passes under the eastern one, camera and all.
  for (const [a, b, deep] of [[0, from, 0.55], [from, last, 1.4], [last, t.line.length - 1, 0.55]]) {
    ribbon(k, f, track(t.line.slice(a, b + 1), t.middle), IRON, [[-2.9, -0.3], [-2.9, -deep], [2.9, -deep], [2.9, -0.3]]);
    railPiers(k, f, t, piers.filter((i) => i >= a && i < b), deep);
  }
  const start = t.far[from], n = Math.floor((t.far[last] - start) / 5.4);
  for (const v of [-2.9, 2.9]) {
    for (let i = 0; i < n; i++) {
      const a = start + i * 5.4, b = a + 5.4;
      k.beam(f, t.spot(a, v, -0.4), t.spot(a, v, 5.4), 0.26, IRON);
      k.beam(f, i % 2 ? t.spot(a, v, 5.4) : t.spot(a, v, -0.4), i % 2 ? t.spot(b, v, -0.4) : t.spot(b, v, 5.4), 0.24, IRON);
      k.beam(f, t.spot(a, v, 5.4), t.spot(b, v, 5.4), 0.42, IRON);
    }
  }
  for (let i = 0; i <= n; i += 2) k.beam(f, t.spot(start + i * 5.4, -2.9, 5.4), t.spot(start + i * 5.4, 2.9, 5.4), 0.26, IRON);
}
/** Holmen side: plate girders with two tall curved trusses over the deep channel. */
function curved(k: Shapes, f: Frame, t: Track, piers: readonly number[]) {
  rails(k, f, t, 4.4, [-2.2, 2.2]);
  for (const v of [-4.5, 4.5]) {
    ribbon(k, f, t, IRON, [[v, 0.7], [v, -1.5]]);
    for (const middle of [96, 164]) {
      const top = (i: number) => 9.5 - 7.6 * ((i - 5) / 5) ** 2, s = (i: number) => middle + (i - 5) * 6.4;
      for (let i = 0; i < 10; i++) {
        k.beam(f, t.spot(s(i), v, top(i)), t.spot(s(i + 1), v, top(i + 1)), 0.55, IRON);
        k.beam(f, t.spot(s(i), v, -0.3), t.spot(s(i), v, top(i)), 0.32, IRON);
        k.beam(f, i < 5 ? t.spot(s(i), v, top(i)) : t.spot(s(i), v, 0), i < 5 ? t.spot(s(i + 1), v, 0) : t.spot(s(i + 1), v, top(i + 1)), 0.26, IRON);
        if (v > 0 && i > 2 && i < 9) k.beam(f, t.spot(s(i), -v, top(i)), t.spot(s(i), v, top(i)), 0.3, IRON);
      }
    }
  }
  ribbon(k, f, t, SHADE, [[-4.5, -1.5], [4.5, -1.5]]);
  railPiers(k, f, t, piers, 1.5);
}
const railway = (name: string, { piers, line }: Long, draw: (k: Shapes, f: Frame, t: Track, piers: readonly number[]) => void) => {
  const t = track(line);
  return { name, at: t.middle, base: 0, reach: t.reach, build: (k: Shapes, f: Frame) => draw(k, f, t, piers) };
};

const CAR = 23.4;
/** One car of the red regional train, 23 m long along z. */
function car(end: number) {
  return (k: Shapes, f: Frame) => {
    const red = '#c8313a', half = CAR / 2 - 0.25;
    k.box(f, 0, 0.55, 0, 2.9, 1.35, half * 2, red);
    k.box(f, 0, 1.9, 0, 2.86, 1.05, half * 2, '#28323a');
    k.box(f, 0, 2.95, 0, 2.9, 0.6, half * 2, red);
    k.box(f, 0, 3.55, 0, 2.2, 0.35, half * 1.86, '#a9b0b3');
    for (const z of [-6.6, 6.6]) k.box(f, 0, 0.7, z, 2.98, 2.3, 1.4, '#e4e7e6');
    for (const z of [-8.6, 8.6]) k.box(f, 0, 0.05, z, 2.3, 0.6, 3, '#33373a');
    if (!end) return;
    k.poly(f, '#28323a', [[-1.2, 1.9, end * (half + 0.06)], [1.2, 1.9, end * (half + 0.06)], [1, 3.1, end * (half + 0.06)], [-1, 3.1, end * (half + 0.06)]]);
    k.glow(() => { for (const x of [-0.95, 0.95]) k.box(f, x, 1.1, end * (half + 0.08), 0.3, 0.22, 0.06, '#fff6d8'); });
  };
}
function trainOn(t: Track): NonNullable<Landmark['moving']> {
  const speed = 19, wait = 70;
  return Array.from({ length: 4 }, (_, n) => {
    const update: Update = (object, seconds) => {
      const s = (seconds % wait) * speed - n * CAR;
      object.visible = s > CAR / 2 && s < t.length - CAR / 2;
      if (!object.visible) return;
      const [x, y, z] = t.spot(s, 2.2, -0.12), a = t.spot(s - 8, 2.2, 0), b = t.spot(s + 8, 2.2, 0);
      object.position.set(x, y, z);
      object.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
    };
    const end = [1, 0, 0, -1][n];
    return { build: car(end), update };
  });
}

/** A small white passenger boat with a blue stripe, its bow towards +z. */
function ferry(k: Shapes, f: Frame) {
  const hull = (y: number, w: number, l: number) => [[-w, y, -l], [w, y, -l], [w, y, l * 0.4], [0, y, l], [-w, y, l * 0.4]] as Array<[number, number, number]>;
  const low = hull(-0.6, 1.7, 6.2), rail = hull(1.1, 2.2, 7);
  low.forEach((p, i) => { const j = (i + 1) % 5; k.quad('#f3f5f5', f(...p), f(...low[j]), f(...rail[j]), f(...rail[i])); });
  const stripe = hull(0.75, 2.17, 6.95), stripeTop = hull(1.13, 2.27, 7.08);
  stripe.forEach((p, i) => { const j = (i + 1) % 5; k.quad('#2d5f8f', f(...p), f(...stripe[j]), f(...stripeTop[j]), f(...stripeTop[i])); });
  k.poly(f, '#b98d5e', rail);
  k.box(f, 0, 1.1, -1.2, 3.3, 1.35, 7, '#f7f8f7');
  for (const x of [-1.68, 1.68]) for (let n = 0; n < 5; n++) k.box(f, x, 1.55, -4 + n * 1.4, 0.08, 0.65, 1.05, '#39505c');
  k.box(f, 0, 2.45, -1.2, 3.7, 0.14, 7.5, '#2d5f8f');
  k.beam(f, [0, 2.5, -4.6], [0, 3.6, -4.9], 0.08, '#d9dcdc');
  k.poly(f, '#c8313a', [[0, 3.6, -4.9], [0, 3.1, -4.8], [0, 3, -5.9], [0, 3.5, -6]]);
}
function motorboat(k: Shapes, f: Frame) {
  k.poly(f, '#c79a63', [[-0.95, 0.65, -2.6], [0.95, 0.65, -2.6], [0.95, 0.65, 1], [0, 0.75, 2.9], [-0.95, 0.65, 1]]);
  for (const v of [-1, 1]) {
    k.quad('#f3f5f5', f(v * 0.95, 0.66, -2.6), f(v * 0.95, 0.66, 1), f(v * 0.6, -0.3, 0.8), f(v * 0.6, -0.3, -2.5));
    k.poly(f, '#f3f5f5', [[v * 0.95, 0.66, 1], [0, 0.76, 2.9], [0, -0.3, 2], [v * 0.6, -0.3, 0.8]]);
  }
  k.quad('#e3e6e6', f(-0.95, 0.66, -2.6), f(0.95, 0.66, -2.6), f(0.6, -0.3, -2.5), f(-0.6, -0.3, -2.5));
  k.poly(f, '#5d7c8a', [[-0.8, 0.66, 0.9], [0.8, 0.66, 0.9], [0.6, 1.25, 0.4], [-0.6, 1.25, 0.4]]);
  k.box(f, 0, 0.6, -0.9, 0.5, 0.75, 0.4, '#c8313a');
  k.ball(f, 0, 1.52, -0.9, 0.17, '#e0a37e', 0.19, 6, 4);
}
/** Long slow rounds on the river: `x`, `z` is the middle and `turn` the river's direction. */
function round(o: { x: number; z: number; turn: number; long: number; wide: number; period: number; start?: number }): Update {
  const c = Math.cos(o.turn), s = Math.sin(o.turn);
  return (object, seconds) => {
    const a = (seconds / o.period + (o.start ?? 0)) * Math.PI * 2, u = Math.cos(a) * o.long, v = Math.sin(a) * o.wide, du = -Math.sin(a) * o.long, dv = Math.cos(a) * o.wide;
    object.position.set(o.x + u * c - v * s, 0.05 + Math.sin(seconds * 1.3) * 0.05, o.z + u * s + v * c);
    object.rotation.y = Math.atan2(du * c - dv * s, du * s + dv * c);
  };
}
/** Boats that pass under the main arch of Bybrua, in the frame of a landmark standing at `at`. */
export function boatsAt([x, z]: readonly [number, number]): NonNullable<Landmark['moving']> {
  const river = { x: 21 - x, z: -52 - z, turn: 0.489 };
  return [
    { build: ferry, update: round({ ...river, long: 150, wide: 12, period: 230 }) },
    { build: motorboat, update: round({ ...river, long: 135, wide: 8, period: 120, start: 0.4 }) },
  ];
}

export const longBridges: readonly Landmark[] = [
  ...motorway,
  { ...railway('Railway bridge', RAIL_PLATE, plates), moving: trainOn(track(RAIL_PLATE.line)) },
  railway('Old railway bridge', RAIL_TRUSS, lattice),
  railway('Holmen railway bridge', RAIL_HOLMEN, curved),
];
