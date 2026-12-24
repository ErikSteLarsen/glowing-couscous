import type { City } from './town-data';
import type { Frame, Shapes } from './kit';
import type { Landmark } from './town-landmark';
import { lamp, railing, ribbon, track, type Track } from './drammen-new-parts';
import { ROAD } from './road';
import { stonePier, truss, trussPiers } from './town-truss';

export const CONCRETE = '#b9b6ad', RAIL = '#9aa2a6', PAVING = '#b7b0a6';
const KERB = '#cfcac0';
/** The rider's strip is the road's own: only the flat deck may come nearer than this to its middle. */
const CLEAR = 4.3;
export const left = (t: Track) => (i: number) => Math.min(-CLEAR, t.line[i][3]);
export const right = (t: Track) => (i: number) => Math.max(CLEAR, t.line[i][4]);
export const plus = (u: (i: number) => number, d: number) => (i: number) => u(i) + d;

/** Deck, edges and underside in one fold, `deep` metres thick over the middle. */
function deck(k: Shapes, f: Frame, t: Track, tint: string, deep: number, lean = 1.6) {
  const l = left(t), r = right(t);
  ribbon(k, f, t, ROAD.asphalt, [[l, -0.1], [r, -0.1]]);
  ribbon(k, f, t, tint, [[l, 0.08], [l, -0.5], [plus(l, lean), -deep], [plus(r, -lean), -deep], [r, -0.5], [r, 0.08]]);
}
/** Closes both ends of a deck down into the bank, and lets the pavements beside the road slope down to the land. */
export function abutments(k: Shapes, f: Frame, t: Track, l: (i: number) => number, r: (i: number) => number) {
  const last = t.line.length - 1;
  for (const [end, next] of [[0, 1], [last, last - 1]]) {
    // As high as the pavements, but below the asphalt of the road.
    for (const [from, to, top] of [[l(end), -3.85, 0.05], [-3.85, 3.85, -0.11], [3.85, r(end), 0.05]])
      k.quad(CONCRETE, f(...t.at(end, from, top)), f(...t.at(end, to, top)), f(...t.at(end, to, -3)), f(...t.at(end, from, -3)), 0.9);
    const [x, , z] = t.at(end, 0, 0), [a, , b] = t.at(next, 0, 0), out = 6 / Math.hypot(x - a, z - b);
    const low = (u: number) => {
      const [c, y, d] = t.at(end, u, -1.6);
      return f(c + (x - a) * out, y, d + (z - b) * out);
    };
    // Clear of the kerb of the road, which goes on beside it.
    for (const [from, to] of [[l(end), -4.9], [4.9, r(end)]]) if (from < to) k.quad(PAVING, f(...t.at(end, from, 0.05)), f(...t.at(end, to, 0.05)), low(to), low(from));
  }
}
/** A raised pavement from `a` to `b`, with its kerb on the road's side. */
export function pavement(k: Shapes, f: Frame, t: Track, a: (i: number) => number, b: (i: number) => number, tint = PAVING, y = 0.06) {
  ribbon(k, f, t, tint, [[a, y], [b, y]]);
  const near = Math.abs(a(0)) < Math.abs(b(0)) ? a : b, out = near(0) < 0 ? -0.25 : 0.25;
  ribbon(k, f, t, KERB, [[near, -0.1], [near, y + 0.03], [plus(near, out), y + 0.03], [plus(near, out), y]]);
}

/** A plain concrete bridge: a slab on piers, a path on one side and a railing on both. */
export function slab(t: Track, o: { deep: number; piers: readonly number[]; build: (k: Shapes, f: Frame, s: number) => void; lamps: number }) {
  return (k: Shapes, f: Frame) => {
    const l = left(t), r = right(t);
    deck(k, f, t, CONCRETE, o.deep);
    abutments(k, f, t, l, r);
    pavement(k, f, t, () => 3.85, r);
    // Where the deck is wider than the road, the rest of it is paved like the land it meets.
    for (let i = 0; i + 1 < t.line.length; i++) {
      if (Math.min(l(i), l(i + 1)) > -5.2) continue;
      const p = (j: number, u: number) => f(...t.at(j, u, -0.04));
      k.quad(PAVING, p(i, l(i)), p(i + 1, l(i + 1)), p(i + 1, Math.max(-4.5, l(i + 1))), p(i, Math.max(-4.5, l(i))));
    }
    for (const u of [plus(l, 0.12), plus(r, -0.12)]) railing(k, f, t, u, RAIL, { bend: true });
    for (const s of o.piers) if (t.height(s) - o.deep - t.ground(s) > 1.2) o.build(k, f, s);
    for (let s = o.lamps / 2; s < t.length; s += o.lamps) lamp(k, f, t, s, t.edge(s, 4) < 5 ? 4.45 : t.edge(s, 4) - 0.35, 8.5, -1.3);
  };
}

/** Paving where a ridden bridge lands: as wide as its deck there, and narrowing to the pavements of the road. */
export function landings(line: ReadonlyArray<readonly number[]>) {
  return [[line[0], line[1]], [line[line.length - 1], line[line.length - 2]]].map(([end, next], last) => {
    const length = Math.hypot(end[0] - next[0], end[1] - next[1]), x = (end[0] - next[0]) / length, z = (end[1] - next[1]) / length;
    // Left and right are seen along the line, so they change places at its first end.
    const way = last ? 1 : -1, near = Math.min(end[3], -4.6), far = Math.max(end[4], 4.6);
    const corners = [[-3, near], [1, near], [10, -4.6], [10, 4.6], [1, far], [-3, far]];
    return Float32Array.from(corners.flatMap(([out, side]) => [end[0] + x * out - z * side * way, end[1] + z * out + x * side * way]));
  });
}

/** Metres from the road to the underside: less where the ride also passes underneath and needs the room. */
const DEEP = 1.3, THIN = 0.6, ROOM = 4.5, SPAN = 24;

/** The bridges under the ridden road that nobody has modelled by hand, on its own line and as wide as the street. */
export function plainRiddenBridges(city: City, lengthM: number): Array<Landmark & { paving: Float32Array[] }> {
  return city.bridges.map(([from, to, ...ids]) => {
    const long = (to - from + lengthM) % lengthM, parts = Math.max(2, Math.round(long / 6));
    const line = Array.from({ length: parts + 1 }, (_, i) => {
      const metre = (from + (long * i) / parts) % lengthM, p = city.at(metre), wide = city.half(metre) + 0.8;
      return [p.x, p.z, p.y, -wide, wide + 1.4];
    });
    const t = track(line), [mx, mz] = t.middle;
    const deep = Math.max(THIN, Math.min(DEEP, ...line.flatMap(([x, z, y]) => {
      const under = city.nearestRoad(x, z, false, 9);
      return under && y - under.y > 3 ? [y - under.y - ROOM] : [];
    })));
    const land = (s: number) => {
      const [x, , z] = t.spot(s, 0, 0);
      return Math.min(city.natural(x + mx, z + mz), t.height(s));
    };
    const framed = ids.some((id) => city.trusses.has(id)), joints = framed ? trussPiers(line.length, t.length) : [];
    const pier = (k: Shapes, f: Frame, s: number) => {
      // The land under water is stored level with its banks, so a pier always goes on well below it.
      const h = t.height(s), low = land(s) - 6;
      if (h - deep - land(s) < 0.9 && !city.wet(...at(s))) return;
      if (framed) {
        const [left, right] = [line[0][3], line[0][4]];
        stonePier(k, (side, along, y) => {
          const [x, , z] = t.spot(s + along, (left + right) / 2 + side, 0);
          return f(x, y, z);
        }, (right - left) / 2, low, h - deep + 0.05);
        return;
      }
      for (const u of [-2.3, 2.3]) {
        const [x, , z] = t.spot(s, 0.5 + u, 0);
        k.pillar(f, x, low, z, 0.7, h - deep - low + 0.05, '#aeaca3', 0.7, 10, false);
      }
      k.beam(f, t.spot(s, -3.1, -deep - 0.3), t.spot(s, 4.1, -deep - 0.3), 0.8, CONCRETE);
    };
    const at = (s: number): [number, number] => {
      const [x, , z] = t.spot(s, 0, 0);
      return [x + mx, z + mz];
    };
    const count = Math.floor(long / SPAN), piers = framed ? joints.map((i) => (i * t.length) / (line.length - 1)) : Array.from({ length: count }, (_, i) => {
      // Beside a road that passes underneath, never on it.
      const place = ((i + 1) * t.length) / (count + 1);
      return [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10].map((off) => place + off).find((s) => s > 3 && s < t.length - 3 && ![-1.8, 0.5, 2.8].some((u) => {
        const [x, , z] = t.spot(s, u, 0);
        return city.onLane(x + mx, z + mz, 1.4);
      }));
    }).filter((s) => s !== undefined);
    const plain = slab({ ...t, ground: () => -Infinity }, { deep, piers, build: pier, lamps: 38 });
    return { name: `bridge at ${from} m`, at: t.middle, base: 0, reach: t.reach, build: (k: Shapes, f: Frame) => {
        plain(k, f);
        if (framed) truss(k, line.length, (i, side, up) => f(...t.at(i, side, up)), line[0][4] + 0.25, joints);
      }, paving: landings(line) };
  });
}
