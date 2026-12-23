import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import { boulder } from './flora';
import { hull } from './riverside-boats';
import { bench, beside, CHALK, cue, end, floating, front, INK, IRON, lamp, link, onWater, panel, passer, pick, placeIn, prism, rail, shift, stretches, strip, wallRun, type Spot } from './world-west-parts';

const ORANGE = '#c0492f', DEEP = '#9c3a28', LIGHT = '#d45a3b', CONCRETE = '#b9b3a4', CONCRETE_DARK = '#979285';
/** Lap metres of the bridge and its two towers. */
const BRIDGE = { from: 2890, to: 3470 }, TOWERS = [3060, 3360] as const, ANCHORS = [2960, 3460] as const;
const CABLE = 11, SADDLE = 54, LOWEST = 6;

/** Height of the main cables above the road. */
function cableHeight(metre: number) {
  const [a, b] = TOWERS, middle = (a + b) / 2, half = (b - a) / 2;
  if (metre >= a && metre <= b) return LOWEST + (SADDLE - LOWEST) * ((metre - middle) / half) ** 2;
  const t = metre < a ? (metre - ANCHORS[0]) / (a - ANCHORS[0]) : (ANCHORS[1] - metre) / (ANCHORS[1] - b);
  return 2 + (SADDLE - 2) * (0.72 * t + 0.28 * t * t);
}
/** Deck, trusses, rails, cables and hangers for one stretch. */
function deck(k: Kit, from: number, to: number, metre: number) {
  const steps = Math.round((to - from) / 4), size = (to - from) / steps;
  for (const side of [-1, 1]) {
    const p = (d: number, x: number, y: number) => k.along(d, side * x, y);
    for (let i = 0; i < steps; i++) {
      const [a, b] = [from + i * size, from + (i + 1) * size];
      k.quad('#a9a398', p(a, 3.62, 0.02), p(b, 3.62, 0.02), p(b, 4.1, 0.02), p(a, 4.1, 0.02));
      k.quad(CONCRETE, p(a, 4.1, 0.02), p(b, 4.1, 0.02), p(b, 4.1, 0.24), p(a, 4.1, 0.24), 0.8);
      k.quad(CONCRETE, p(a, 4.1, 0.24), p(b, 4.1, 0.24), p(b, 8.3, 0.24), p(a, 8.3, 0.24), i % 2 ? 1 : 0.97);
      link(k, p(a, 8.4, 0.05), p(b, 8.4, 0.05), 0.5, ORANGE);
      // The stiffening truss below the footway.
      link(k, p(a, CABLE, -0.5), p(b, CABLE, -0.5), 0.55, ORANGE);
      link(k, p(a, CABLE, -4.2), p(b, CABLE, -4.2), 0.55, DEEP);
      link(k, p(a, CABLE, i % 2 ? -0.5 : -4.2), p(b, CABLE, i % 2 ? -4.2 : -0.5), 0.3, DEEP);
      link(k, p(a, CABLE, -0.5), p(a, CABLE, -4.2), 0.26, ORANGE);
      link(k, p(a, 8.2, -0.2), p(a, CABLE, -0.5), 0.34, DEEP);
      // Low rail beside the road, taller railing outside.
      link(k, p(a, 4.35, 0.8), p(b, 4.35, 0.8), 0.13, ORANGE);
      link(k, p(a, 4.35, 0.52), p(b, 4.35, 0.52), 0.07, ORANGE);
      link(k, p(a, 8.2, 1.35), p(b, 8.2, 1.35), 0.12, ORANGE);
      for (let n = 0; n < 4; n++) link(k, p(a + n * size / 4, 8.2, 0.2), p(a + n * size / 4, 8.2, 1.35), n ? 0.05 : 0.14, ORANGE);
      link(k, p(a, 4.35, 0.2), p(a, 4.35, 0.8), 0.11, ORANGE);
      const at = metre + a, next = metre + b;
      if (next <= ANCHORS[0] || at >= ANCHORS[1]) continue;
      const [h, g] = [cableHeight(Math.max(at, ANCHORS[0])), cableHeight(Math.min(next, ANCHORS[1]))];
      link(k, p(a, CABLE, h), p(b, CABLE, g), 0.85, i % 2 ? ORANGE : LIGHT);
      if (i % 2 === 0) {
        for (const v of [-0.28, 0.28]) link(k, p(a + v, CABLE, h), p(a + v, CABLE, -0.4), 0.075, DEEP);
        k.box(k.road(a), side * CABLE, h - 0.55, 0, 1.05, 1.1, 0.7, DEEP);
      }
    }
    for (let d = from + 12; d < to; d += 40) {
      const f = k.road(d), x = side * 7.7;
      k.box(f, x, 0.2, 0, 0.42, 0.9, 0.42, ORANGE);
      k.box(f, x, 1.1, 0, 0.2, 6.2, 0.2, ORANGE);
      k.beam(f, [x, 7.2, 0], [x - side * 1.5, 7.6, 0], 0.16, ORANGE);
      k.box(f, x - side * 1.6, 7.35, 0, 0.8, 0.28, 0.36, DEEP);
      k.glow(() => k.box(f, x - side * 1.6, 7.28, 0, 0.6, 0.08, 0.26, '#ffcf83'));
    }
    // Steel legs carry the approaches outside the main span.
    for (let d = from + 10; d < to; d += 24) if (metre + d < TOWERS[0] - 20 || metre + d > TOWERS[1] + 20) {
      const f = k.road(d), foot = k.afloat(d, 12).base.y - f.base.y - 2;
      k.box(f, side * 9.6, foot, 0, 2.2, -foot - 0.6, 2.6, CONCRETE_DARK);
      k.box(f, side * 9.6, -1.4, 0, 3.2, 0.9, 3.4, CONCRETE);
    }
  }
}
/** An Art Deco portal: fluted legs that step inwards as they rise, joined by four panelled beams. */
function tower(k: Kit, lampsLit: boolean) {
  const f = k.road(0), foot = k.afloat(0, 12).base.y - f.base.y;
  const tiers = [[foot + 2.5, 15.5, 4, 5.8], [15.5, 28.5, 3.6, 5.1], [28.5, 41, 3.2, 4.4], [41, 53, 2.8, 3.8]] as const;
  for (const side of [-1, 1]) {
    const x = side * CABLE;
    // The pier and its fender in the water.
    prism(k, f, ([[-4.5, -7], [-2, -10], [2, -10], [4.5, -7], [4.5, 7], [2, 10], [-2, 10], [-4.5, 7]] as Spot[]).map(([u, v]): Spot => [side * 12.5 + u, v]), foot - 3, 5.6, CONCRETE_DARK, 0.94, CONCRETE);
    for (const [low, high, w, depth] of tiers) {
      const h = high - low;
      k.box(f, x, low, 0, w * 0.72, h, depth, ORANGE);
      k.box(f, x, low, 0, w * 0.86, h - 0.7, depth * 0.72, DEEP);
      // Vertical flutes.
      for (const g of [end(f, 0), end(shift(f, 0, 0, 0, Math.PI), 0)]) {
        const sign = g(1, 0, 0).distanceTo(f(1, 0, 0)) < 0.01 ? 1 : -1;
        for (const u of [-0.36, 0, 0.36]) k.box(g, sign * x + u * w * 0.72, low, depth / 2, w * 0.13, h - 0.5, 0.5, LIGHT);
      }
      for (const u of [-1, 1]) for (const v of [-0.3, 0, 0.3]) k.box(f, x + u * w * 0.4, low, v * depth, 0.4, h - 0.9, depth * 0.13, LIGHT);
      k.box(f, x, high - 0.45, 0, w * 0.98, 0.45, depth * 1.06, LIGHT);
    }
    for (const [y, w, depth] of [[53, 2.4, 3.2], [54.1, 1.8, 2.4], [55, 1.2, 1.6]]) k.box(f, x, y, 0, w, 1.1, depth, ORANGE);
    k.glow(() => k.pillar(f, x, 56.1, 0, 0.3, 0.6, '#ff9a62', 0.2, 6));
  }
  // Beams between the legs: a panel framed by a stepped top and a corbelled underside.
  for (const [i, y] of [14, 26.8, 39.4, 50.4].entries()) {
    const h = 3.8 - i * 0.45, w = 2 * CABLE - 2.4;
    k.box(f, 0, y, 0, w, h, 2.6, ORANGE);
    k.box(f, 0, y + h, 0, w, 0.45, 3.2, LIGHT);
    k.box(f, 0, y - 0.35, 0, w, 0.35, 3, DEEP);
    for (const side of [-1, 1]) for (let n = 0; n < 3; n++) k.box(f, side * (w / 2 - 0.9 - n * 0.75), y - 1.7 + n * 0.55, 0, 0.8, 1.7 - n * 0.55, 2.4, n % 2 ? DEEP : ORANGE);
    for (const z of [-1.32, 1.32]) for (let n = 0; n < 11; n++) k.box(f, (n - 5) * (w / 12.5), y + 0.35, z, 0.5, h - 0.7, 0.24, n % 2 ? LIGHT : DEEP);
  }
  // Below the deck the legs are braced.
  k.beam(f, [-CABLE, foot + 3, 0], [CABLE, -5, 0], 0.7, DEEP);
  k.beam(f, [CABLE, foot + 3, 0], [-CABLE, -5, 0], 0.7, DEEP);
  if (!lampsLit) return;
  for (const side of [-1, 1]) {
    for (const z of [-3.6, 3.6]) k.glow(() => k.box(f, side * 9, 9.6, z, 0.3, 0.7, 0.3, '#ffc67a'));
    k.box(f, side * CABLE, 11.6, 0, 4.6, 0.2, 7.4, DEEP);
    for (const z of [-3.6, 3.6]) for (const y of [0.55, 1.05]) k.box(f, side * CABLE, 11.7 + y, z, 4.6, 0.09, 0.09, LIGHT);
  }
}
/** Massive concrete blocks where the cables end. */
function anchorage(k: Kit, forward: 1 | -1) {
  const f = k.road(0), low = k.afloat(0, 12).base.y - f.base.y - 2;
  for (const side of [-1, 1]) {
    const x = side * 14;
    k.box(f, x, low, 0, 9.4, 2.6, 13, CONCRETE_DARK);
    k.box(f, x, low + 2.6, 0, 8, -low - 2.6 + 0.8, 11, CONCRETE);
    const slope: Spot[] = [[-forward * 5, 0.8], [forward * 5, 0.8], [forward * 5, 4.4], [forward * 0.5, 4.4]];
    for (const u of [-4, 4]) k.poly(f, CONCRETE, slope.map(([z, y]) => [x + u, y, z]));
    k.quad('#c9c3b3', f(x - 4, 0.8, -forward * 5), f(x + 4, 0.8, -forward * 5), f(x + 4, 4.4, forward * 0.5), f(x - 4, 4.4, forward * 0.5));
    k.quad('#d2ccbc', f(x - 4, 4.4, forward * 0.5), f(x + 4, 4.4, forward * 0.5), f(x + 4, 4.4, forward * 5), f(x - 4, 4.4, forward * 5));
    k.quad(CONCRETE, f(x - 4, 0.8, forward * 5), f(x + 4, 0.8, forward * 5), f(x + 4, 4.4, forward * 5), f(x - 4, 4.4, forward * 5), 0.92);
    for (const u of [-2.4, 0, 2.4]) { k.box(f, x + u, low + 3, 5.55, 0.7, -low - 3.6, 0.35, '#cdc7b7'); k.box(f, x - side * 4.05, low + 3, u * 1.5, 0.35, -low - 3.6, 0.7, '#cdc7b7'); }
    k.box(f, side * CABLE, 0.6, -forward * 1.6, 1.8, 2.4, 2.6, ORANGE);
    panel(k, end(f, 5.55), x + side * 2.4, 0.9, 0.04, 1.2, 2.2, '#3c4a4c');
  }
}

/** A concrete block from the water up, where the deck and its trusses meet the bank. */
function abutment(k: Kit, away: 1 | -1) {
  const f = k.road(0), low = k.afloat(0, 12).base.y - f.base.y - 2;
  k.box(f, 0, low, 0, 23.4, -low - 0.2, 4, CONCRETE_DARK);
  // The rails bend down into the bank.
  for (const side of [-1, 1]) for (const [x, y, thick] of [[4.35, 0.8, 0.13], [8.2, 1.35, 0.12]]) link(k, k.along(0, side * x, y), k.along(away * 2.8, side * x, -0.25), thick, ORANGE);
}
function pilotBoat(s: Shapes, f: Frame) {
  hull(s, f, 16, 4.6, 1.9, '#f1ede0', '#9aa09a', INK);
  s.box(f, 0, 1.5, 1, 3.2, 1.7, 7, '#f7f2e4');
  s.box(f, 0, 3.2, -0.4, 2.8, 1.6, 3.4, '#f7f2e4');
  s.box(f, 0, 3.75, -0.4, 2.9, 0.75, 3.5, '#31464f');
  s.box(f, 0, 4.8, -0.2, 3.3, 0.18, 4.2, ORANGE);
  for (const v of [-1, 1]) { s.beam(f, [v * 0.9, 4.9, 0.8], [v * 1.1, 8.4, 1.2], 0.06, IRON); for (let i = 0; i < 4; i++) s.box(f, v * 1.62, 2.2, -1.6 + i * 1.5, 0.05, 0.6, 0.8, '#31464f'); }
  s.pillar(f, 0, 4.9, 1.4, 0.09, 2.6, '#dcd6c6', 0.06, 6);
}
function tugAndScow(s: Shapes, f: Frame) {
  hull(s, f, 13, 5, 2, '#2f3a3f', '#8a6a50', '#8f3d2c');
  s.box(f, 0, 1.7, 0.6, 3.3, 2, 5.4, '#ead8b4');
  s.box(f, 0, 3.7, -0.7, 2.6, 1.7, 2.6, '#ead8b4');
  s.box(f, 0, 4.25, -0.7, 2.7, 0.8, 2.7, '#31464f');
  s.box(f, 0, 5.4, -0.7, 3, 0.18, 3, '#8f3d2c');
  s.pillar(f, 0, 3.7, 1.9, 0.6, 2.4, '#c98a35', 0.55, 9);
  s.pillar(f, 0, 5.6, 1.9, 0.62, 0.5, INK, 0.6, 9);
  for (let i = 0; i < 6; i++) for (const v of [-1, 1]) s.ball(f, v * 2.5, 1.2, -3.6 + i * 1.6, 0.4, '#23282b', 0.45, 7, 4);
  const z = 18;
  s.box(f, 0, -0.5, z, 7, 1.8, 16, '#7a4a38');
  s.box(f, 0, 1.3, z, 6.6, 0.25, 15.6, '#94694a');
  for (let i = 0; i < 3; i++) s.pillar(f, 0, 1.5, z - 5 + i * 5, 2.7, 1.7, '#b69c74', 0.4, 8);
  s.beam(f, [0, 1.8, 6.2], [0, 1.4, z - 8], 0.09, IRON);
  for (const v of [-1, 1]) s.poly(f, '#cfe3dc', [[v * 1.6, 0.14, 6], [v * 3.6, 0.14, 13], [v * 5.2, 0.14, 13]]);
}
function yacht(s: Shapes, f: Frame) {
  hull(s, f, 11, 3, 1.1, '#f6f1e4', '#b98d5d', ORANGE);
  s.pillar(f, 0, 0.8, -0.8, 0.1, 14, '#d8d3c5', 0.06, 6);
  s.beam(f, [0, 2, -0.8], [0.7, 2.1, 4.4], 0.12, '#d8d3c5');
  s.poly(f, '#fbf6e8', [[0, 2.2, -0.7], [0.7, 2.3, 4.3], [0.8, 6.5, 2.9], [0.4, 11, 0.8], [0, 14.4, -0.7]]);
  s.poly(f, '#35566a', [[0, 1.5, -5.4], [0.8, 1.8, -0.2], [0.3, 7, -0.6], [0, 12.6, -0.95]]);
  s.box(f, 0, 1, 0.8, 1.5, 0.55, 2.6, '#f6f1e4');
}
function lookout(k: Kit) {
  const f = beside(k, 0, 13.2);
  k.pillar(f, 0, -6, 0, 5.6, 6.5, CONCRETE_DARK, 4.6, 16);
  k.pillar(f, 0, 0.35, 0, 4.7, 0.25, '#cdc7b7', 4.7, 16);
  for (let i = 0; i < 16; i++) {
    const p = (n: number): [number, number, number] => [Math.cos((n * Math.PI) / 8) * 4.4, 1.05, Math.sin((n * Math.PI) / 8) * 4.4];
    if (i > 5 && i < 10) continue;
    k.beam(f, p(i), p(i + 1), 0.5, CONCRETE); k.beam(f, [p(i)[0], 0.4, p(i)[2]], p(i), 0.5, CONCRETE);
    k.beam(f, [p(i)[0], 0.6, p(i)[2]], [p(i + 1)[0], 0.6, p(i + 1)[2]], 0.4, CONCRETE_DARK);
  }
  k.pillar(f, 1.6, 0.6, 0, 0.16, 1.1, '#6f7c80', 0.12, 7);
  for (const z of [-0.17, 0.17]) k.beam(f, [1, 1.95, z], [2.2, 2.0, z], 0.26, '#8f9b9d');
  passer(k, shift(f, 0.4, 0.55, 0.3), 3.2); passer(k, shift(f, 1.6, 0.55, -2.2), 3);
}
const SCRUB = ['#7d8450', '#97925a', '#6a7850', '#a99a5f'];
/** Low coastal scrub, ice plant and dry grass on the banks. */
function scrub(k: Kit, from: number, to: number, metre: number) {
  for (const side of [-1, 1]) for (let i = 0; i < 46; i++) {
    const f = beside(k, from + k.random() * (to - from), side * ((metre < 2900 ? 11.6 : 7) + k.random() * 8)), r = 0.35 + k.random() * 0.7;
    if (f.base.y < k.afloat(0, 9).base.y + 0.5) continue;
    k.ball(f, 0, 0.1, 0, r, pick(k, SCRUB), r * 0.75, 7, 4);
    if (i % 4 === 0) k.ball(f, r * 0.6, r * 0.5, 0.2, r * 0.3, pick(k, ['#c8643f', '#d99a3d', '#b8527a']), r * 0.22, 5, 3);
  }
}
/** A shore road before the bridge: sea wall, timber piles and white bay-window houses across the way. */
function bayShore(k: Kit) {
  wallRun(k, -98, 86, -10.8, 0.75, CONCRETE, '#cdc7b7');
  wallRun(k, -98, 46, 10.8, 0.75, CONCRETE, '#cdc7b7');
  for (const side of [-1, 1]) strip(k, -98, side < 0 ? 88 : 72, side * 6.4, side * 10.6, '#c2bba9', 0.13);
  for (let d = -86; d < 84; d += 24) for (const side of d < 60 ? [-1, 1] : [-1]) {
    lamp(k, beside(k, d + side * 6, side * 10), { h: 4.4, tint: '#3d5153' });
    if (d % 48 < 24) bench(k, beside(k, d + 8, side * 9.6), '#9a7658');
    if (k.random() < 0.6) passer(k, beside(k, d + 13, side * (7.6 + k.random() * 1.6)));
  }
  for (let d = -72; d < 30; d += 12) { const f = beside(k, d, 17.5); for (const [x, z, h] of [[0, 0, 2.6], [1.2, 1, 1.9], [0.4, 2, 2.3]]) k.pillar(onWater(k, d, 21), x, -2, z, 0.28, h + 2, '#6a5446', 0.24, 7); if (d % 24 === 0) k.ball(f, 0, 0, 0, 0.6, '#8f8a7c', 0.4, 6, 3); }
}
/** A timber pier with sheds, standing in the bay. */
function pier(k: Kit) {
  const f = onWater(k, 0, 33, 0.1);
  k.box(f, 0, 2.4, 0, 11, 0.5, 46, '#9a7658');
  for (let i = 0; i < 12; i++) for (const x of [-5, 5]) k.pillar(f, x, -3, -22 + i * 4, 0.35, 5.6, '#5f4a3d', 0.32, 7);
  for (const [i, z] of [-15, 0, 15].entries()) {
    const wall = ['#ece6d3', '#c0492f', '#e0d2b0'][i];
    k.box(f, 0.6, 2.9, z, 8, 5, 12.6, wall);
    k.roof(f, 0.6, 7.9, z, 8.6, 2.4, 12.8, '#6c7778', wall, 'z');
    const g = front(f, -3.4);
    for (const u of [-4, 0, 4]) { k.box(g, z + u, 3, 0.05, 2.6, 3.3, 0.16, CHALK); panel(k, g, z + u, 3.05, 0.17, 2.2, 3, '#4b5d60'); for (const v of [-0.7, 0, 0.7]) panel(k, g, z + u + v, 3.05, 0.21, 0.08, 3, CHALK); }
    k.box(g, z, 7, 0.1, 12.6, 0.3, 0.3, CHALK);
  }
  for (const u of [-2, 2.8]) { k.box(end(f, 21.3), u, 3.6, 0.05, 2, 2.6, 0.16, CHALK); panel(k, end(f, 21.3), u, 3.8, 0.17, 1.6, 2.2, '#4b5d60'); }
}
function seaStack(k: Kit) {
  const f = onWater(k, 0, -36);
  for (const [x, z, r, h, lean, tint] of [[0, 0, 6, 14, 1.2, '#a85c3f'], [5.5, 4, 4, 9, -0.8, '#8f4a36'], [-4.6, 5.5, 3.6, 6.5, -1, '#b56c49']] as const) {
    const sides = 7, ring = (level: number, i: number): [number, number, number] => {
      const t = level / 5, a = (i * 2 * Math.PI) / sides, wide = r * (1 - t * 0.62) * (0.88 + 0.2 * Math.sin(i * 2.7 + level * 1.3));
      return [x + lean * t * 2 + Math.cos(a) * wide, -2 + t * (h + 2), z + Math.sin(a) * wide];
    };
    for (let level = 0; level < 5; level++) for (let i = 0; i < sides; i++) k.poly(f, level ? tint : '#d9cdb0', [ring(level, i), ring(level, i + 1), ring(level + 1, i + 1), ring(level + 1, i)], 0.84 + ((i * 3 + level * 2) % 5) * 0.07);
    k.poly(f, '#c98a62', Array.from({ length: sides }, (_, i) => ring(5, i)));
  }
  for (const [x, z] of [[8, -4], [-7, -3], [9, 9]]) boulder((_, shade, ...points) => k.face('#9a5a42', shade, ...points), f(x, 0, z), 1.6);
}
/** Banks of red rock beside the road where the headlands begin. */
function redBanks(k: Kit) {
  for (const [d, x, size] of [[-52, 13, 2], [-38, 15, 2.8], [-20, 14, 1.8], [-4, 16, 3.2], [16, 14, 2.4], [34, 14, 3], [50, 13, 2.2], [26, -13, 1.4], [44, -13, 1.8]] as const) boulder((tint, shade, ...points) => k.face(tint === '#95807c' ? '#c98058' : '#a85a3e', shade, ...points), beside(k, d, x).base, size);
  for (const side of [-1, 1]) { for (const y of [0.45, 0.8]) rail(k, -66, 20, side * 6.3, y, 0.1, '#8a6a50'); for (let d = -66; d <= 20; d += 3) k.box(beside(k, d, side * 6.3), 0, -0.3, 0, 0.15, 1.25, 0.15, '#8a6a50'); }
}
/** Sea birds gliding over the water beside the bridge. */
function gulls(k: Kit) {
  const f = k.road(0);
  k.moving(placeIn(f, 24, 7, 0), (s, o) => {
    for (const [x, y, z] of [[0, 0, 0], [4, 1.6, 5], [-3, 2.4, 8]]) for (const v of [-1, 1]) {
      s.poly(o, '#f7f3e6', [[x, y, z - 0.25], [x + v * 0.75, y + 0.28, z - 0.1], [x + v * 0.7, y + 0.28, z + 0.2], [x, y, z + 0.3]]);
      s.poly(o, '#aeb8b8', [[x + v * 0.75, y + 0.28, z - 0.1], [x + v * 1.5, y + 0.1, z + 0.35], [x + v * 0.7, y + 0.28, z + 0.2]]);
      s.poly(o, '#f7f3e6', [[x, y, z - 0.55], [x + v * 0.1, y, z], [x, y - 0.05, z + 0.6]]);
    }
  }, (object, seconds) => { object.position.set(Math.sin(seconds * 0.23) * 6, Math.sin(seconds * 0.5) * 1.2, Math.cos(seconds * 0.23) * 9); });
}

export const goldenGateSights: Sight[] = [
  ...stretches('Coastal scrub', 2715, 2880, scrub),
  ...stretches('Golden Gate deck', BRIDGE.from, BRIDGE.to, deck),
  ...stretches('Headland scrub', 3482, 3620, scrub),
  { name: 'Bay shore', at: 2800, build: bayShore },
  { name: 'South abutment', at: BRIDGE.from, build: (k) => abutment(k, -1) },
  { name: 'North abutment', at: BRIDGE.to, build: (k) => abutment(k, 1) },
  { name: 'Pilot boat', at: 2760, build: (k) => floating(k, onWater(k, 0, -36, 0.4), pilotBoat) },
  { name: 'Timber pier', at: 2790, build: pier },
  { name: 'Lookout', at: 2860, build: lookout },
  { name: 'South anchorage', at: ANCHORS[0], build: (k) => anchorage(k, 1) },
  { name: 'Golden Gate south tower', at: TOWERS[0], build: (k) => tower(k, false) },
  { name: 'Gulls', at: 3110, build: gulls },
  { name: 'Tug and scow', at: 3160, build: (k) => floating(k, onWater(k, 0, 46), tugAndScow, { advance: 14, heel: 0.01 }) },
  { name: 'Racing yachts', at: 3260, build: (k) => { floating(k, onWater(k, 0, -45, 0.3), yacht, { heel: 0.09 }); floating(k, onWater(k, 22, -60, 0.4), yacht, { heel: 0.09 }); } },
  { name: 'Golden Gate north tower', at: TOWERS[1], build: (k) => tower(k, true) },
  { name: 'North anchorage', at: ANCHORS[1], build: (k) => anchorage(k, -1) },
  { name: 'Red banks', at: 3550, build: redBanks },
  { name: 'Sea stack', at: 3552, build: seaStack },
];
