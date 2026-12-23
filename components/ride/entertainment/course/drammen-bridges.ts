import type { Frame, Shapes } from './kit';
import type { Landmark } from './drammen-landmark';
import { BYBRUA, HOLMEN, LANDFALL, OVRESUND, TELTHUS } from './drammen-new-outlines';
import { boatsAt } from './drammen-long-bridges';
import { ROAD } from './road';
import { lamp, railing, ribbon, track, type Track } from './drammen-new-parts';

const STEEL = '#eceef0', CONCRETE = '#b9b6ad', ASPHALT = ROAD.asphalt, RAIL = '#9aa2a6', PAVING = '#b7b0a6', KERB = '#cfcac0';
/** The rider's strip is the lead's: only the flat deck may come nearer than this to its middle. */
const CLEAR = 4.3;
const left = (t: Track) => (i: number) => Math.min(-CLEAR, t.line[i][3]);
const right = (t: Track) => (i: number) => Math.max(CLEAR, t.line[i][4]);
const plus = (u: (i: number) => number, d: number) => (i: number) => u(i) + d;

/** Deck, edges and underside in one fold, `deep` metres thick over the middle. */
function deck(k: Shapes, f: Frame, t: Track, tint: string, deep: number, lean = 1.6) {
  const l = left(t), r = right(t);
  ribbon(k, f, t, ASPHALT, [[l, -0.1], [r, -0.1]]);
  ribbon(k, f, t, tint, [[l, 0.08], [l, -0.5], [plus(l, lean), -deep], [plus(r, -lean), -deep], [r, -0.5], [r, 0.08]]);
}
/** Closes both ends of a deck down into the bank, and lets the pavements beside the road slope down to the land. */
function abutments(k: Shapes, f: Frame, t: Track, l: (i: number) => number, r: (i: number) => number) {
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
function pavement(k: Shapes, f: Frame, t: Track, a: (i: number) => number, b: (i: number) => number, tint = PAVING, y = 0.06) {
  ribbon(k, f, t, tint, [[a, y], [b, y]]);
  const near = Math.abs(a(0)) < Math.abs(b(0)) ? a : b, out = near(0) < 0 ? -0.25 : 0.25;
  ribbon(k, f, t, KERB, [[near, -0.1], [near, y + 0.03], [plus(near, out), y + 0.03], [plus(near, out), y]]);
}

const city = track(BYBRUA);
/** Metre 0 of the lap lies this far along the stored line. */
const LAP = 75.8;
/** One of the two arms of a pier: an arch below, a straight edge above, a hole between it and the deck. */
function arm(k: Shapes, f: Frame, foot: number, y: number, way: number, long: number, open: number) {
  const cut = (n: number) => {
    const v = n / 10, soffit = (s: number) => city.height(s) - 1.2, low = foot + way * long * v;
    const up = foot + way * (v < 0.6 ? (open * v) / 0.6 : open + (long - open) * ((v - 0.6) / 0.4));
    const below = y + (soffit(low) - y) * (1 - (1 - v) ** 2), above = v < 0.6 ? y + 1.1 + (soffit(up) - y - 1.1) * (v / 0.6) : soffit(up);
    const half = 1.9 + 3.7 * Math.min(1, v / 0.6), at = (s: number, u: number, h: number) => f(...city.spot(s, 1.4 + u, h - city.height(s)));
    return [at(low, -half, Math.min(below, above)), at(low, half, Math.min(below, above)), at(up, half, above), at(up, -half, above)];
  };
  for (let n = 0; n < 10; n++) {
    const a = cut(n), b = cut(n + 1);
    for (let j = 0; j < 4; j++) k.quad(STEEL, a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4], j % 2 ? 1 : 0.7);
  }
}
/** The eight-sided concrete base of a pier in the river. */
function pile(k: Shapes, f: Frame, foot: number) {
  const s = LAP + foot, bed = -4.5 - city.height(s), h = 5.1;
  const p = (a: number, u: number, up: number) => f(...city.spot(s + a * 3.6, 1.4 + u * 5.4, bed + up));
  const ring = [[-1, -0.6], [-0.6, -1], [0.6, -1], [1, -0.6], [1, 0.6], [0.6, 1], [-0.6, 1], [-1, 0.6]];
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % 8];
    k.quad('#a99c8c', p(a, b, 0), p(c, d, 0), p(c, d, h), p(a, b, h));
    k.face('#b5a998', 1, p(0, 0, h), p(a, b, h), p(c, d, h));
  });
}
/** Stairs from the west side down to the quay by the station. */
function stairs(k: Shapes, f: Frame) {
  const from = LAP - 2, top = city.height(from), steps = 22, tread = 1.1, rise = (top - 1.9) / steps;
  for (let n = 0; n < steps; n++) {
    const s = from - n * tread, y = top - n * rise;
    const p = (a: number, u: number, h: number) => f(...city.spot(s - a, -8.2 - u, h - city.height(s - a)));
    k.quad('#c9c4ba', p(0, 0.4, y), p(tread, 0.4, y), p(tread, 4, y), p(0, 4, y));
    k.quad('#aaa59b', p(tread, 0.4, y), p(tread, 4, y), p(tread, 4, y - rise), p(tread, 0.4, y - rise));
    for (const u of [0.4, 4]) k.quad(STEEL, p(0, u, y + 1), p(tread, u, y + 1 - rise), p(tread, u, y - 0.7 - rise), p(0, u, y - 0.7));
  }
}
function cityBridge(k: Shapes, f: Frame) {
  const t = city, l = left(t), r = right(t);
  ribbon(k, f, t, ASPHALT, [[l, -0.1], [r, -0.1]]);
  ribbon(k, f, t, STEEL, [[l, 0.06], [plus(l, 0.25), -0.6], [plus(l, 1.6), -0.8], [plus(l, 3.4), -1.2], [plus(r, -3.4), -1.2], [plus(r, -1.6), -0.8], [plus(r, -0.25), -0.6], [r, 0.06]]);
  const red = '#a05c4f', kerb = () => 3.8, back = () => -3.8;
  pavement(k, f, t, kerb, () => 6.2, red);
  pavement(k, f, t, back, () => -5.6, red);
  pavement(k, f, t, () => 6.2, r, '#aba39c', 0.1);
  pavement(k, f, t, () => -5.6, l, '#aba39c', 0.1);
  for (const [edge, out] of [[l, -1], [r, 1]] as const) {
    ribbon(k, f, t, '#dfe2e4', [[edge, 0.05], [plus(edge, out * 0.16), 1.2]]);
    ribbon(k, f, t, '#a77c55', [[plus(edge, out * 0.04), 1.2], [plus(edge, out * 0.3), 1.2], [plus(edge, out * 0.3), 1.29], [plus(edge, out * 0.04), 1.29], [plus(edge, out * 0.04), 1.2]]);
    for (let s = 0.4; s < t.length; s += 0.6) for (const face of [-0.09, 0.09]) {
      const u = edge(Math.round((s / t.length) * (t.line.length - 1))) + face;
      k.quad('#f8fafc', f(...t.spot(s, u, 0.08)), f(...t.spot(s + 0.2, u, 0.08)), f(...t.spot(s + 0.2, u + out * 0.16, 1.2)), f(...t.spot(s, u + out * 0.16, 1.2)));
    }
  }
  for (const [foot, y, back, ahead] of [[14, 0.9, 25, 42], [99, 0.9, 43, 30], [153, 0.9, 27, 18], [-20, 2, 11, 13], [-38, 2, 9, 9]] as const) {
    arm(k, f, LAP + foot, y, -1, back, y > 1 ? 5 : 14);
    arm(k, f, LAP + foot, y, 1, ahead, y > 1 ? 5 : 14);
    if (y < 1) pile(k, f, foot);
  }
  // Masts stand between the road and the cycle lane on the right, as in the real bridge.
  for (let s = 14; s < t.length - 8; s += 25) {
    k.beam(f, t.spot(s, 4.35, 0), t.spot(s, 4.35, 10.5), 0.2, '#c9ced0', 0.11);
    for (const y of [7.2, 8.1, 9]) k.beam(f, t.spot(s, 4.35, y), t.spot(s, 3.95, y - 0.12), 0.24, '#e9ecea');
  }
  stairs(k, f);
}

const sund = track(OVRESUND);
function sundBridge(k: Shapes, f: Frame) {
  const t = sund, l = left(t), road = () => 4.6, path = () => 5.9, r = right(t);
  ribbon(k, f, t, ASPHALT, [[l, -0.1], [road, -0.1]]);
  ribbon(k, f, t, '#c9c8c2', [[l, 0.15], [l, -0.55], [plus(l, 2.4), -1.5], [() => 2.6, -1.5], [road, -0.55], [road, 0.15]]);
  ribbon(k, f, t, '#d9d9d3', [[plus(l, 0.02), 0.13], [plus(l, 0.5), 0.13], [plus(l, 0.5), -0.1]]);
  abutments(k, f, t, l, r);
  ribbon(k, f, t, '#8f6a5c', [[path, -0.2], [r, -0.2]]);
  ribbon(k, f, t, '#e4e5e1', [[path, -0.1], [path, -0.45], [r, -0.45], [r, -0.1]]);
  railing(k, f, t, plus(l, 0.25), RAIL, { bend: true });
  railing(k, f, t, road, RAIL, { h: 0.85, rails: [0.45], bend: true });
  railing(k, f, t, r, '#e4e5e1', { base: -0.1, h: 1.25, rails: [0.25, 0.5, 0.75, 1], bend: true });
  // White steel ribs carry the cycle path on the Ypsilon side.
  for (let s = 6; s < t.length - 6; s += 2.6) {
    const e = t.edge(s, 4);
    k.poly(f, '#eceeea', [t.spot(s, 4.2, -0.5), t.spot(s, e, -0.45), t.spot(s, e, -0.62), t.spot(s, 2.8, -1.45)]);
    k.poly(f, '#d6d8d4', [t.spot(s + 0.16, 4.2, -0.5), t.spot(s + 0.16, e, -0.45), t.spot(s + 0.16, e, -0.62), t.spot(s + 0.16, 2.8, -1.45)]);
  }
  for (let s = 5; s < t.length - 5; s += 9) k.quad('#dfe2e0', f(...t.spot(s, -7.35, -0.07)), f(...t.spot(s + 3, -7.35, -0.07)), f(...t.spot(s + 3, -7.22, -0.07)), f(...t.spot(s, -7.22, -0.07)));
  for (const s of [32, 62, 93, 123]) {
    const top = -1.45, low = -4.5 - t.height(s), p = (a: number, u: number, y: number) => t.spot(s + a, u, y);
    for (const a of [-0.8, 0.8]) k.poly(f, CONCRETE, [p(a, -8.6, low), p(a, 5, low), p(a, 4.4, 1.6 - t.height(s)), p(a, 0.6, top), p(a, -8.6, top)]);
    for (const [u, v, y, z] of [[-8.6, -8.6, low, top], [5, 4.4, low, 1.6 - t.height(s)], [4.4, 0.6, 1.6 - t.height(s), top]] as const) k.quad('#a5a299', f(...p(-0.8, u, y)), f(...p(0.8, u, y)), f(...p(0.8, v, z)), f(...p(-0.8, v, z)));
    k.beam(f, p(0, 4.2, 1.5 - t.height(s)), p(0, 8.8, -0.6), 0.32, '#f0f1ed', 0.45);
  }
  for (let s = 16; s < t.length - 6; s += 28) lamp(k, f, t, s, 5.25, 9, -1);
}

/** The plain concrete bridges: a slab on piers, a path on one side and a railing on both. */
function slab(t: Track, o: { deep: number; piers: readonly number[]; build: (k: Shapes, f: Frame, s: number) => void; lamps: number }) {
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
function wall(t: Track, deep: number, long: number) {
  return (k: Shapes, f: Frame, s: number) => {
    const c = (t.edge(s, 3) + t.edge(s, 4)) / 2, h = t.height(s), low = -4.5 - h, half = Math.min(4, (t.edge(s, 4) - t.edge(s, 3)) / 2 - 1);
    const p = (a: number, u: number, y: number) => f(...t.spot(s + a * long, c + u * half, y));
    const ring = [[-1, -0.85], [0, -1], [1, -0.85], [1, 0.85], [0, 1], [-1, 0.85]];
    ring.forEach(([a, u], i) => { const [b, v] = ring[(i + 1) % 6]; k.quad('#a8a59b', p(a, u, low), p(b, v, low), p(b, v, -deep), p(a, u, -deep), i % 2 ? 0.93 : 1); });
  };
}
function columns(t: Track, deep: number) {
  return (k: Shapes, f: Frame, s: number) => {
    const c = (t.edge(s, 3) + t.edge(s, 4)) / 2, h = t.height(s), low = Math.min(-4.5, t.ground(s) - 2);
    for (const u of [-2.3, 2.3]) { const [x, , z] = t.spot(s, c + u, 0); k.pillar(f, x, low, z, 0.75, h - deep - low + 0.05, '#aeaca3', 0.75, 10, false); }
    k.beam(f, t.spot(s, c - 3.6, -deep - 0.35), t.spot(s, c + 3.6, -deep - 0.35), 0.9, CONCRETE);
  };
}
const every = (t: Track, gap: number) => Array.from({ length: Math.floor((t.length - 10) / gap) }, (_, i) => (i + 0.75) * gap);
const landfall = track(LANDFALL), holmen = track(HOLMEN), telthus = track(TELTHUS);

export const riddenBridges: readonly Landmark[] = [
  { name: 'Bybrua', at: city.middle, base: 0, reach: city.reach, build: cityBridge, moving: boatsAt(city.middle) },
  { name: 'Øvre Sund bru', at: sund.middle, base: 0, reach: sund.reach, build: sundBridge },
  { name: 'Landfalløybrua', at: landfall.middle, base: 0, reach: landfall.reach, build: slab(landfall, { deep: 1.3, piers: every(landfall, 24), build: wall(landfall, 1.3, 0.6), lamps: 34 }) },
  { name: 'Holmenbrua', at: holmen.middle, base: 0, reach: holmen.reach, build: slab(holmen, { deep: 1.35, piers: every(holmen, 23), build: wall(holmen, 1.35, 0.7), lamps: 36 }) },
  { name: 'Telthusgata bru', at: telthus.middle, base: 0, reach: telthus.reach, build: slab(telthus, { deep: 1.4, piers: every(telthus, 21), build: columns(telthus, 1.4), lamps: 38 }) },
];
