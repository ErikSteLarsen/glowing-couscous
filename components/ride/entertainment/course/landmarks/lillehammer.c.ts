import { CatmullRomCurve3, Vector3 } from 'three';
import type { Frame, Shapes } from '../kit';
import type { Landmark } from '../town-landmark';
import { clock, letters, opening, place, prism, row, span, taper, type Opening, type Spot } from '../drammen-old-town-parts';

/* Mariakirken: a steep A-shaped roof over low wings, with a glazed front gable to the north-east. */

const RENDER = '#bbb6a8', SLATE = '#474d4b', FASCIA = '#2c3532', MULLION = '#6b4430', CHURCH_GLASS = '#46525c', SKY_GLASS = ['#8799a6', '#75868f', '#93a5b2', '#687780'], PIPE = '#4a4f4e';

function mariakirken(k: Shapes, ground: Frame) {
  // z runs along the ridge towards the front, x to the right for someone facing the front door from inside.
  const f = place(ground, 0, 0, 0.874, -0.486);
  const ridge = -6.8, apex = 13.4, foot = 5.5, low = 3.1, back = -10, front = 15.6;
  const hall: Spot[] = [[ridge - 8.7, back], [ridge + 8.7, back], [ridge + 8.7, front], [ridge - 8.7, front]];
  prism(k, f, hall, -3, low, RENDER, FASCIA);
  // The low roof all round, with its dark eaves.
  k.box(f, ridge, low, (back + front) / 2, 18.6, 0.28, front - back + 1.2, FASCIA);
  taper(k, f, ridge, low + 0.28, (back + front) / 2, 18.4, front - back + 1, 0.75, 9, front - back - 2, SLATE);
  // The steep roof.
  const z0 = back - 0.4, z1 = front + 1.1;
  for (const s of [-1, 1]) {
    const x = ridge + s * foot;
    k.quad(SLATE, f(x, 3.5, z0), f(x, 3.5, z1), f(ridge, apex, z1), f(ridge, apex, z0), s > 0 ? 1 : 0.9);
    for (const z of [z0, z1]) k.beam(f, [x + s * 0.12, 3.4, z], [ridge, apex + 0.1, z], 0.42, FASCIA);
    k.beam(f, [x, 3.55, z0], [x, 3.55, z1], 0.22, FASCIA);
    // Courses in the slate.
    for (let j = 1; j < 22; j++) {
      const at = x - (s * foot * j) / 22, y = 3.5 + ((apex - 3.5) * j) / 22;
      k.beam(f, [at + s * 0.04, y + 0.04, z0 + 0.2], [at + s * 0.04, y + 0.04, z1 - 0.2], 0.05, '#414745');
    }
  }
  k.beam(f, [ridge, apex, z0], [ridge, apex, z1], 0.25, FASCIA);
  // Back gable, plain: there is no photograph of it.
  k.face(RENDER, 0.92, f(ridge - foot, 3.4, back), f(ridge + foot, 3.4, back), f(ridge, apex - 0.1, back));
  // The front gable: glass between upright timbers.
  const g = place(f, ridge, front);
  const rise = (x: number) => 3.6 + (apex - 4) * (1 - Math.abs(x) / (foot - 0.25));
  k.face('#3a2b24', 1, g(-foot, 3.4, 0), g(foot, 3.4, 0), g(0, apex - 0.15, 0));
  // Narrow lights side by side, each catching the sky a little differently.
  const half = foot - 0.55, tip = apex - 1.1, under = (x: number) => 3.8 + (tip - 3.8) * (1 - Math.abs(x) / half);
  const pane = 0.62;
  for (let i = -8; i < 8; i++) {
    const a = Math.max(-half, i * pane), b = Math.min(half, (i + 1) * pane);
    if (a >= b) continue;
    const split = 3.8 + (under((a + b) / 2) - 3.8) * (i % 2 ? 0.62 : 0.4);
    k.quad(SKY_GLASS[(i + 9) % 2 ? 1 : 3], g(a, 3.8, 0.07), g(b, 3.8, 0.07), g(b, Math.min(split, under(b)), 0.07), g(a, Math.min(split, under(a)), 0.07));
    k.quad(SKY_GLASS[(i + 9) % 2 ? 0 : 2], g(a, Math.min(split, under(a)), 0.07), g(b, Math.min(split, under(b)), 0.07), g(b, under(b), 0.07), g(a, under(a), 0.07));
    k.box(g, a, 3.8, 0.13, 0.11, under(a) - 3.8, 0.1, MULLION);
    k.box(g, (a + b) / 2, split, 0.12, b - a, 0.09, 0.08, MULLION);
  }
  for (const s of [-1, 1]) k.beam(g, [s * half, 3.8, 0.14], [0, tip, 0.14], 0.22, MULLION);
  // The rough render, the steps and the handles.
  for (let i = 0; i < 300; i++) {
    const chance = (n: number) => Math.abs(Math.sin(i * n) * 4375.85) % 1;
    const x = -8.3 + chance(12.99) * 16.6, y = 0.35 + chance(78.23) * 2.4;
    if (Math.abs(x) > 1.6 && Math.abs(Math.abs(x) - 2.9) > 0.6) k.quad('#b0ab9e', g(x, y, 0.07), g(x + 0.22, y, 0.07), g(x + 0.22, y + 0.1, 0.07), g(x, y + 0.1, 0.07));
  }
  for (const [y, out] of [[-0.3, 1.1], [-0.15, 0.7]] as const) k.box(g, 0, y, out / 2, 4.2 + out, 0.15, out, '#8d8a83');
  for (const x of [-0.25, 0.25]) k.box(g, x, 1.55, 0.16, 0.14, 0.24, 0.06, '#2a1d14');
  for (let x = -10.4; x <= -7.4; x += 1) k.box(g, x, -0.3, 1.4, 0.1, 1.25, 0.1, TIMBER);
  for (const y of [0.55, 0.95]) k.beam(g, [-10.4, y, 1.4], [-7.4, y, 1.4], 0.09, TIMBER);
  // Downpipes, the plaque by the door and the rail of the ramp.
  for (const x of [-6, 6]) k.box(g, x, -0.3, 0.12, 0.14, 3.4, 0.14, PIPE);
  k.box(g, 2.1, 1.45, 0.07, 0.4, 0.4, 0.06, '#9a8250');
  // Porch roof, wooden double door and the narrow lights beside it.
  k.box(g, 0, 3.05, 1.2, 9.8, 0.25, 2.8, FASCIA);
  k.roof(g, 0, 3.3, 1.2, 9.2, 0.65, 2.4, SLATE, FASCIA, 'z');
  opening(k, g, 0, 0, { w: 2.2, h: 2.55, fill: '#8d5c34', bars: '#5d3b22', grid: [3, 0], trim: '#4a3224', edge: 0.14 });
  row(k, g, [-2.9, 2.9], 0.1, { w: 0.55, h: 2.85, fill: CHURCH_GLASS, trim: FASCIA, edge: 0.1, grid: [0, 0] });
  for (const x of [-3.3, 3.3]) k.beam(g, [x, -0.3, 2.3], [x, 3.1, 2.3], 0.2, FASCIA);
  // The low wing to the north-west, plain: it is not in the photograph.
  const wing: Spot[] = [[-2.7, -0.3], [-6.8, -8.2], [-5.5, -8.8], [-12.5, -22.2], [-22.8, -16.8], [-15.8, -3.6], [-14.2, -4.5], [-8, 7.3]];
  prism(k, ground, wing, -3, 3.5, RENDER, FASCIA);
  const w = place(ground, -12.4, -9.5, 0.465, 0.885);
  k.box(w, 0, 3.4, 0, 12, 0.25, 24, FASCIA);
  k.roof(w, 0, 3.65, 0, 11.6, 2, 23.4, SLATE, RENDER, 'z');
}

/* Lillehammer stasjon: red brick with yellow dressings, a two-storey middle under a hipped slate roof, wings and end pavilions. */

const BRICK = '#96433b', YELLOW = '#dbb46c', SLATE_BROWN = '#5d4e4b', DIAMOND = '#8d6c5b', TIMBER = '#382c29', CHIMNEY = '#aaa294', FRAME = '#294a40', PANE = '#35444c';
const sash: Opening = { w: 1.3, h: 2.05, fill: PANE, trim: FRAME, edge: 0.12, bars: FRAME, grid: [1, 1], out: 0.02 };

/** A yellow arch over a window, or a flat lintel with ears. */
function hood(k: Shapes, f: Frame, x: number, y: number, w: number, arched: boolean) {
  const a = w / 2 + 0.3;
  if (!arched) {
    k.box(f, x, y + 0.1, 0.08, a * 2, 0.32, 0.12, YELLOW);
    for (const s of [-1, 1]) k.box(f, x + s * (a - 0.12), y - 0.16, 0.08, 0.24, 0.3, 0.12, YELLOW);
    return;
  }
  const at = (i: number, r: number, up: number): [number, number, number] => [x - Math.cos((i * Math.PI) / 6) * r, y + 0.05 + Math.sin((i * Math.PI) / 6) * up, 0.14];
  for (let i = 0; i < 6; i++) k.poly(f, YELLOW, [at(i, a, 0.65), at(i + 1, a, 0.65), at(i + 1, a - 0.3, 0.33), at(i, a - 0.3, 0.33)]);
}
function pair(k: Shapes, f: Frame, x: number, y: number, arched: boolean, o: Opening = sash) {
  opening(k, f, x, y, o);
  hood(k, f, x, y + o.h, o.w, arched);
  k.box(f, x, y - 0.18, 0.12, o.w + 0.45, 0.18, 0.24, YELLOW);
}
/** Alternating yellow blocks up a corner. */
function quoins(k: Shapes, f: Frame, x: number, top: number) {
  k.box(f, x, -0.2, 0.05, 0.34, top + 0.2, 0.12, YELLOW);
  for (let y = 0.5; y < top - 0.3; y += 0.75) k.box(f, x, y, 0.07, 0.66, 0.36, 0.14, YELLOW, 1, false);
}
/** Yellow frieze and the dark brackets that carry the eaves. */
function frieze(k: Shapes, f: Frame, width: number, top: number) {
  k.box(f, 0, top - 0.85, 0.05, width, 0.6, 0.12, YELLOW);
  const n = Math.round(width / 1.3);
  for (let i = 0; i <= n; i++) {
    const x = -width / 2 + 0.15 + (i * (width - 0.3)) / n;
    k.beam(f, [x, top - 0.55, 0.12], [x, top - 0.12, 0.55], 0.15, TIMBER);
  }
}
function chimney(k: Shapes, f: Frame, x: number, z: number, from: number, to: number) {
  k.box(f, x, from, z, 0.75, to - from, 0.95, CHIMNEY);
  k.box(f, x, to, z, 0.95, 0.18, 1.15, '#8d867a');
}
/** A hipped slate roof with eaves and a ridge `long` metres along z, patterned with lighter diamonds. */
function slates(k: Shapes, f: Frame, x: number, z: number, w: number, d: number, eaves: number, top: number, long: number, out: number) {
  const a = w / 2 + out, b = d / 2 + out, h = top - eaves;
  k.box(f, x, eaves - 0.08, z, a * 2, 0.22, b * 2, TIMBER);
  taper(k, f, x, eaves + 0.14, z, a * 2, b * 2, h, 0.08, long, SLATE_BROWN);
  for (const s of [-1, 1]) for (let j = 1; j < 5; j++) {
    const t = j / 5.5, u = x + s * (a * (1 - t) + 0.05), y = eaves + 0.14 + h * t, half = b + (long / 2 - b) * t - 0.7;
    const dx = (s * a * 0.3) / h;
    for (let v = -half + (j % 2) * 0.65; v <= half; v += 1.3) {
      k.quad(DIAMOND, f(u + dx, y - 0.3 + 0.04, z + v), f(u, y + 0.04, z + v + 0.36), f(u - dx, y + 0.3 + 0.04, z + v), f(u, y + 0.04, z + v - 0.36));
    }
  }
}

/** The end pavilions: one storey under a pyramid roof, with a clock on the town side. */
function pavilion(k: Shapes, f: Frame, x0: number, x1: number, z0: number, z1: number) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, top = 4.5;
  k.box(f, cx, -3, cz, w, top + 3, d, BRICK);
  const sides = [span(f, [x1, z1], [x1, z0]), span(f, [x0, z0], [x0, z1]), span(f, [x1, z0], [x0, z0]), span(f, [x0, z1], [x1, z1])];
  sides.forEach((side, i) => {
    k.box(side.f, 0, top - 1.35, 0.04, side.width, 1.1, 0.12, YELLOW);
    frieze(k, side.f, side.width, top);
    for (const s of [-1, 1]) quoins(k, side.f, s * (side.width / 2 - 0.3), top - 0.8);
    const xs = side.width > 11 ? [-side.width * 0.27, 0, side.width * 0.27] : [-side.width * 0.22, side.width * 0.22];
    for (const x of xs) pair(k, side.f, x, 0.9, false, { ...sash, w: 1.2, h: 1.7 });
    if (i < 2) clock(k, side.f, 0, top - 0.75, 0.48);
  });
  slates(k, f, cx, cz, w, d, top, 7.2, Math.max(0.1, w - d), 0.6);
}

/** The one-storey wings between the middle and the pavilions. */
function stationWing(k: Shapes, f: Frame, z0: number, z1: number) {
  const x0 = -6.3, x1 = 6, d = z1 - z0, top = 4.9;
  k.box(f, (x0 + x1) / 2, -3, (z0 + z1) / 2, x1 - x0, top + 3, d, BRICK);
  for (const side of [span(f, [x0, z0], [x0, z1]), span(f, [x1, z1], [x1, z0])]) {
    frieze(k, side.f, side.width, top);
    const xs = d > 7 ? [-d * 0.29, 0, d * 0.29] : [-d * 0.23, d * 0.23];
    for (const x of xs) pair(k, side.f, x, 1, false);
  }
  taper(k, f, (x0 + x1) / 2, top, (z0 + z1) / 2, x1 - x0 + 1, d, 0.8, x1 - x0 - 3, d, '#4c4d4f');
}

function stasjon(k: Shapes, f: Frame) {
  const x0 = -7.1, x1 = 6.3, z0 = -3.4, z1 = 14.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, d = z1 - z0, eaves = 7.6;
  pavilion(k, f, -7.2, 8.65, -19.3, -11);
  pavilion(k, f, -7.5, 6.2, 20.5, 27.4);
  stationWing(k, f, -11, z0);
  stationWing(k, f, z1, 20.5);
  k.box(f, cx, -3, cz, x1 - x0, eaves + 3, d, BRICK);
  slates(k, f, cx, cz, x1 - x0, d, eaves, 12.2, 8, 0.75);

  // Platform side: a middle bay with a tall gable, two windows a floor on either side.
  const west = span(f, [x0, z0], [x0, z1]);
  frieze(k, west.f, west.width, eaves);
  k.box(west.f, 0, 3.75, 0.08, west.width, 0.24, 0.16, YELLOW);
  for (const x of [-7.2, -4.4, 4.4, 7.2]) {
    pair(k, west.f, x, 1, false, { ...sash, h: 2 });
    pair(k, west.f, x, 4.45, true);
  }
  for (const s of [-1, 1]) quoins(k, west.f, s * (d / 2 - 0.3), eaves - 0.8);
  const bay = place(west.f, 0, 0.3), half = 2.55, spring = 8.4, tip = 11.3;
  k.box(bay, 0, -3, -0.3, half * 2, spring + 3, 0.6, BRICK);
  k.box(bay, 0, 3.75, 0.04, half * 2, 0.24, 0.16, YELLOW);
  for (const s of [-1, 1]) quoins(k, bay, s * (half - 0.28), spring - 0.6);
  // Two doors with a brick pier between them.
  for (const s of [-1, 1]) {
    opening(k, bay, s * 0.85, 0, { w: 1, h: 3.05, fill: FRAME, trim: YELLOW, edge: 0.22 });
    opening(k, bay, s * 0.85, 0.9, { w: 0.6, h: 1.95, fill: PANE, out: 0.14 });
  }
  for (const x of [-1.35, 0, 1.35]) pair(k, bay, x, 4.45, true, { ...sash, w: 0.85 });
  clock(k, place(bay, 0, 0.3), 0, 3.95, 0.45);
  k.face(BRICK, 1, bay(-half, spring, 0), bay(half, spring, 0), bay(0, tip, 0));
  for (const s of [-1, 1]) {
    k.quad(SLATE_BROWN, bay(s * (half + 0.55), spring - 0.3, 0.55), bay(0, tip + 0.3, 0.55), bay(0, tip + 0.3, -5.5), bay(s * (half + 0.55), spring - 0.3, -3.2));
    k.beam(bay, [s * (half + 0.55), spring - 0.4, 0.55], [0, tip + 0.22, 0.55], 0.3, TIMBER);
    k.beam(bay, [s * (half - 0.2), spring + 0.1, 0.45], [0, tip - 0.3, 0.45], 0.14, TIMBER);
    pair(k, bay, s * 0.55, spring + 0.1, false, { ...sash, w: 0.7, h: 1.15, arch: 'round', grid: [0, 1] });
  }
  k.beam(bay, [-1.1, tip - 1, 0.45], [1.1, tip - 1, 0.45], 0.14, TIMBER);
  k.beam(bay, [0, tip - 1, 0.45], [0, tip + 0.9, 0.45], 0.12, TIMBER);
  k.box(west.f, 4.4, 3.44, 0.14, 2.6, 0.32, 0.08, '#1f4587');
  letters(k, west.f, 'LILLEHAMMER', 4.4, 3.49, 0.22, 0.22, '#f4f1e6');

  // Town side: end bays under their own little hipped roofs, and a flat canopy between them.
  const east = span(f, [x1, z1], [x1, z0]);
  frieze(k, east.f, east.width, eaves);
  k.box(east.f, 0, 3.75, 0.05, east.width, 0.24, 0.12, YELLOW);
  for (const x of [-3, -1.2, 0.6, 2.4]) {
    pair(k, east.f, x, 4.45, true, { ...sash, w: 1.05 });
    if (x !== -1.2) pair(k, east.f, x, 0.6, false, { ...sash, w: 1.1, h: 2.2 });
  }
  opening(k, east.f, -1.2, 0, { w: 1.5, h: 3.05, fill: '#1d2a2c', trim: YELLOW, edge: 0.16, bars: FRAME, grid: [1, 0] });
  k.box(east.f, -0.3, 3.3, 0.9, 8.4, 0.22, 1.8, '#3f3d3e');
  for (const [at, south] of [[-6.6, true], [6.4, false]] as const) {
    const end = place(east.f, at, 0.7), w = 4.7;
    k.box(end, 0, -3, -0.9, w, eaves + 3, 1.8, BRICK);
    frieze(k, end, w, eaves);
    k.box(end, 0, 3.75, 0.05, w, 0.24, 0.12, YELLOW);
    for (const s of [-1, 1]) {
      quoins(k, end, s * (w / 2 - 0.28), eaves - 0.8);
      pair(k, end, s * (south ? 0.7 : 1), 4.45, true, { ...sash, w: south ? 0.75 : 1.1, h: south ? 1.7 : 2.05 });
      if (!south) pair(k, end, s, 0.9, false, { ...sash, h: 2.1 });
    }
    if (south) {
      opening(k, end, 0, 0, { w: 1.7, h: 3.4, arch: 'round', fill: '#c9a262', trim: YELLOW, edge: 0.2 });
    }
    slates(k, f, x1 - 1.4, cz - at, 4.2, w, eaves + 0.05, 10.2, 0.4, 0.6);
  }
  for (const [x, z] of [[-3.6, 2.2], [-3.4, 10.2], [1.8, 1], [1.6, 9]] as const) chimney(k, f, x, z, 9, 13.3);
  for (const z of [-0.8, 11.6]) {
    const dormer = place(f, -4.9, z, -1, 0);
    k.box(dormer, 0, 8.6, -0.6, 1.3, 1.3, 1.6, TIMBER);
    k.roof(dormer, 0, 9.9, -0.6, 1.5, 0.7, 1.7, SLATE_BROWN, TIMBER, 'z');
    opening(k, place(dormer, 0, 0.2), 0, 8.75, { w: 0.65, h: 1, arch: 'round', fill: PANE, trim: BRICK, edge: 0.1 });
  }
}

/* Lillehammer Kunstmuseum: a waving box of weathered larch that hangs over a glazed ground floor. */

const LARCH = ['#d6d5cf', '#c9c8c2', '#dedcd5', '#cfcdc6', '#d3d2cb'], SOFFIT = '#332f2c', ZINC = '#77797a', MUSEUM_GLASS = '#456069', CONCRETE = '#bcbab3';

/** One wave of the front: points along it, with the wall's lower and upper edge there. */
type Wave = ReadonlyArray<readonly [x: number, z: number, bottom: number, top: number]>;
const WAVES: readonly Wave[] = [
  [[-40.7, 3.2, 4.1, 10.4], [-38.1, 8.7, 3.7, 10.2], [-32.2, 9.4, 3.3, 9.7], [-26.7, 8.7, 3.3, 9.2]],
  [[-26.2, 10, 3.4, 10.1], [-22.3, 10.4, 3.3, 10.8], [-14, 8.6, 3.4, 10.8], [-5.5, 7.4, 3.6, 9.6], [0.9, 8.2, 4, 8.8]],
  [[1.5, 10, 3.9, 10.2], [7.8, 11.2, 3.4, 9.4], [13.6, 9.6, 3.2, 8.5], [19.2, 6.3, 2.8, 9]],
  [[19.7, 7.9, 1.4, 9], [21, 7.5, 1.2, 9], [25.1, 5.2, 0.8, 8.8], [29.4, 0.7, 0.4, 8.5]],
];
const BEHIND: readonly Spot[] = [[23.8, -16.9], [21.2, -15.5], [-22.2, -2.3]];

/** Upright boards along a line, each its own shade of grey, each edge following `bottom` and `top`. */
function boards(k: Shapes, f: Frame, wave: Wave, flare: number) {
  const curve = new CatmullRomCurve3(wave.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal');
  const length = curve.getLength(), n = Math.max(2, Math.round(length / 0.5));
  const level = (u: number, i: 2 | 3) => {
    const s = curve.getUtoTmapping(u, 0) * (wave.length - 1), j = Math.min(wave.length - 2, Math.floor(s));
    return wave[j][i] + (wave[j + 1][i] - wave[j][i]) * (s - j);
  };
  const at = (u: number, out: number) => {
    const p = curve.getPointAt(u), t = curve.getTangentAt(u);
    return [p.x - t.z * out, p.z + t.x * out] as const;
  };
  for (let i = 0; i < n; i++) {
    const u = i / n, v = (i + 1) / n, [a, b] = [at(u, 0), at(v, 0)], [p, q] = [at(u, flare), at(v, flare)];
    const [la, lb, ha, hb] = [level(u, 2), level(v, 2), level(u, 3), level(v, 3)];
    const tint = LARCH[(i * 7 + (i >> 2) * 3) % LARCH.length];
    k.quad(tint, f(p[0], la, p[1]), f(q[0], lb, q[1]), f(b[0], la + 0.9, b[1]), f(a[0], lb + 0.9, a[1]), 0.92);
    k.quad(tint, f(a[0], la + 0.9, a[1]), f(b[0], lb + 0.9, b[1]), f(b[0], hb, b[1]), f(a[0], ha, a[1]));
    // The dark lip that rolls in under the box.
    const [c, d] = [at(u, -0.5), at(v, -0.5)];
    k.quad(SOFFIT, f(c[0], la - 0.8, c[1]), f(d[0], lb - 0.8, d[1]), f(q[0], lb, q[1]), f(p[0], la, p[1]), 0.75);
    k.beam(f, [p[0], la, p[1]], [q[0], lb, q[1]], 0.3, SOFFIT);
    k.beam(f, [a[0], ha, a[1]], [b[0], hb, b[1]], 0.2, ZINC);
    if (i % 2) k.beam(f, [at(u, 0.07)[0], la + 0.95, at(u, 0.07)[1]], [at(u, 0.07)[0], ha - 0.1, at(u, 0.07)[1]], 0.05, '#a3a29c');
  }
}

function museum(k: Shapes, f: Frame) {
  WAVES.forEach((wave) => boards(k, f, wave, 0.45));
  // Narrow windows in the gaps between the waves.
  for (let i = 0; i + 1 < WAVES.length; i++) {
    const a = WAVES[i][WAVES[i].length - 1], b = WAVES[i + 1][0], inset = 0.45;
    // The eastern slit runs down to the ground.
    const p = [a[0] - 0.3, a[1] - inset] as const, q = [b[0] + 0.3, b[1] - inset] as const, low = i === 2 ? -0.3 : Math.min(a[2], b[2]), high = Math.min(a[3], b[3]) - (i === 2 ? 0.15 : 1.2);
    k.quad(i === 2 ? '#6d8ba6' : '#2b3a45', f(p[0], low, p[1]), f(q[0], low, q[1]), f(q[0], high, q[1]), f(p[0], high, p[1]));
    k.quad('#5d5a55', f(p[0], high, p[1]), f(q[0], high, q[1]), f(q[0], Math.min(a[3], b[3]), q[1]), f(p[0], Math.min(a[3], b[3]), p[1]));
    k.quad(LARCH[1], f(a[0], low, a[1]), f(p[0], low, p[1]), f(p[0], high, p[1]), f(a[0], high, a[1]), 0.8);
    k.quad(LARCH[1], f(q[0], low, q[1]), f(b[0], low, b[1]), f(b[0], high, b[1]), f(q[0], high, q[1]), 0.8);
  }
  const rim: Spot[] = [...WAVES.flatMap((wave) => wave.map(([x, z]) => [x, z - 1.1] as const)), ...BEHIND];
  // Roof and the dark underside of the overhang, set in so their straight edges stay behind the curved walls.
  prism(k, f, rim, 8.2, 8.3, '#66696b');
  prism(k, f, rim, 3.9, 4, SOFFIT);
  // The east end in larch, the back towards the sculpture garden in plain panels.
  const larch = (a: Spot, b: Spot, low: number, high: number) => {
    const side = span(f, a, b), n = Math.round(side.width / 0.55);
    for (let i = 0; i < n; i++) {
      const x = -side.width / 2 + (i * side.width) / n, y = x + side.width / n;
      k.quad(LARCH[(i * 3) % LARCH.length], side.f(x, low, 0), side.f(y, low, 0), side.f(y, high, 0), side.f(x, high, 0));
    }
  };
  larch([29.4, 0.7], [23.8, -16.9], -3, 8.6);
  larch([23.8, -16.9], [21.2, -15.5], -3, 8.6);
  larch([-22.2, -2.3], [-40.7, 3.2], 4, 10);
  const back = span(f, [21.2, -15.5], [-22.2, -2.3]);
  k.quad('#8f9497', back.f(-back.width / 2, -3, 0), back.f(back.width / 2, -3, 0), back.f(back.width / 2, 8.6, 0), back.f(-back.width / 2, 8.6, 0));
  for (let x = -back.width / 2 + 2.4; x < back.width / 2 - 1; x += 2.4) k.box(back.f, x, 0, 0.04, 0.08, 8.4, 0.08, '#6f7578');
  // The glazed ground floor, set back under the overhang, and the round columns at the west end.
  const glass: readonly Spot[] = [[-31, 3], [-25, 7.2], [-14, 6.2], [-5.5, 4.8], [1, 5.6], [8, 8.4], [13.6, 6.8], [19.2, 3.8]];
  glass.slice(1).forEach((b, i) => {
    const side = span(f, glass[i], b), w = side.width, n = Math.max(1, Math.round(w / 1.6));
    k.quad(MUSEUM_GLASS, side.f(-w / 2, -3, 0), side.f(w / 2, -3, 0), side.f(w / 2, 3.95, 0), side.f(-w / 2, 3.95, 0), 0.92 + (i % 3) * 0.06);
    for (let j = 0; j <= n; j++) k.box(side.f, -w / 2 + (j * w) / n, 0, 0.05, 0.09, 3.9, 0.1, '#a3acae');
    k.box(side.f, 0, 2.7, 0.05, w, 0.09, 0.1, '#a3acae');
  });
  const side = span(f, [-31, 3], [-22.2, -2.3]);
  k.quad(MUSEUM_GLASS, side.f(side.width / 2, -3, 0), side.f(-side.width / 2, -3, 0), side.f(-side.width / 2, 3.95, 0), side.f(side.width / 2, 3.95, 0), 0.85);
  prism(k, f, [[19.2, 3.8], [28.4, 0.4], [23.8, -12], [19, -8]], -3, 3.9, '#8d8a84');
  for (const [x, z] of [[-37.4, 6.6], [-31.6, 7.6], [-22, 8.6]] as const) k.pillar(f, x, -3, z, 0.32, 7, CONCRETE, 0.32, 10, false);
}

export const landmarks: readonly Landmark[] = [
  { name: 'Mariakirken', at: [-29.5, 872.4], base: 182.1, replaces: [232405801], reach: 27, build: mariakirken },
  { name: 'Lillehammer stasjon', at: [-259.1, 41], base: 179.7, replaces: [124009382, 1036046243], reach: 29, build: stasjon },
  { name: 'Lillehammer Kunstmuseum', at: [-105.5, -51.5], base: 188.6, replaces: [124009380], reach: 42, build: museum },
];
