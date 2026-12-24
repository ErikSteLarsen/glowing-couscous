import type { Frame, Shapes } from '../kit';
import type { Landmark } from '../town-landmark';
import { block, lettering } from '../drammen-new-parts';
import { bays, hipped, place, walls, type Spot } from '../drammen-old-town-parts';

/** A flat plate on a wall frame: centred on x, standing on y, `out` metres in front of the wall. */
function plate(k: Shapes, f: Frame, x: number, y: number, w: number, h: number, tint: string, out = 0.08, shade = 1) {
  k.quad(tint, f(x - w / 2, y, out), f(x + w / 2, y, out), f(x + w / 2, y + h, out), f(x - w / 2, y + h, out), shade);
}
/** A window with a surround and upright bars. */
function pane(k: Shapes, f: Frame, x: number, y: number, w: number, h: number, trim: string, glass = '#3b4a55', parts = 2, out = 0.08) {
  plate(k, f, x, y - 0.12, w + 0.24, h + 0.24, trim, out);
  plate(k, f, x, y, w, h, glass, out + 0.07);
  for (let i = 1; i < parts; i++) plate(k, f, x - w / 2 + (w * i) / parts, y, 0.08, h, trim, out + 0.11);
}

/* The shopping centre on the quay: a red gable to the north, white flats with folded roofs, the white hall under grey metal behind. */
const WHITE = '#f8f7f2', METAL = '#aeb4b7', RED = '#a63c43', RED_DARK = '#8a3038', OCHRE = '#bd762f', DARK = '#34414a';

const MALL: readonly Spot[] = [[-30.2, -33], [-38.1, -30.7], [-37.6, -18.6], [-29.4, -19], [-29.5, -7.7], [-33.8, -7.7], [-33.5, -0.7], [-31.6, -0.8], [-31.6, 5.1], [-29.1, 5], [-28.4, 36.2],
  [-37.4, 61.1], [-34.8, 62.1], [-37.6, 69.8], [-19.9, 76.3], [-15.6, 77.1], [-15.1, 78.3], [-1.9, 83.1], [1.5, 80], [4.6, 81], [7.7, 72.7], [6, 72.1], [8.6, 70.3], [19, 42.2], [17, 34], [17, -33]];
const ANNEX: readonly Spot[] = [[17, -16], [40.3, -9.3], [34.7, 5.7], [32.7, 5.2], [28, 22], [25.7, 21.8], [22.5, 34.1], [17, 34]];
const PODIUM: readonly Spot[] = [[-12, -64], [-3, -71.5], [42, -45.6], [51, -33], [39, -10], [17, -16], [17, -33], [-12, -33]];

/** One block of flats: white boards, roofs folded up and down, one ochre bay. */
function flats(k: Shapes, f: Frame, at: number, ochre: number) {
  // x runs along the quay front, z out towards the water.
  const g = place(f, -2.9 + 0.866 * at + -0.5 * 8.6, -72 + 0.5 * at + 0.866 * 8.6, 0.5, -0.866);
  const w = 16, d = 16.4, bay = w / 4, low = 9, high = 12;
  k.box(g, 0, -3, 0, w, low + 3, d, WHITE);
  for (let i = 0; i < 4; i++) {
    const a = -w / 2 + i * bay, b = a + bay, left = i % 2 ? low + 0.4 : high, right = i % 2 ? high : low + 0.4;
    const tint = i === ochre ? OCHRE : WHITE;
    for (const z of [-d / 2, d / 2]) k.quad(tint, g(a, low, z), g(b, low, z), g(b, right, z), g(a, left, z));
    k.quad('#5f666b', g(a, left, -d / 2 - 0.2), g(b, right, -d / 2 - 0.2), g(b, right, d / 2 + 0.2), g(a, left, d / 2 + 0.2));
    const tallSide = i % 2 ? b : a;
    k.quad(WHITE, g(tallSide, low, -d / 2), g(tallSide, low, d / 2), g(tallSide, high, d / 2), g(tallSide, high, -d / 2));
    k.beam(g, [a, left, d / 2 + 0.22], [b, right, d / 2 + 0.22], 0.18, '#f6f4ee');
  }
  for (const [i, side] of [place(g, 0, d / 2, 0, 1), place(g, 0, -d / 2, 0, -1)].entries()) {
    const col = i ? 3 - ochre : ochre;
    const x = -w / 2 + (col + 0.5) * bay;
    plate(k, side, x, 0, bay, low, OCHRE, 0.07);
    for (let s = -bay / 2 + 0.25; s < bay / 2; s += 0.5) plate(k, side, x + s, 0, 0.08, low, '#a5651f', 0.08);
    for (let c = 0; c < 4; c++) {
      const u = -w / 2 + (c + 0.5) * bay;
      plate(k, side, u, 0.2, bay - 0.5, 2.5, '#6b808b', 0.14);
      plate(k, side, u, 0.2, 0.1, 2.5, '#f6f4ee', 0.2);
      for (const y of [3.7, 6.6]) {
        if (c === col) pane(k, side, u, y, 1.1, 1.7, '#f6f4ee', DARK, 1, 0.14);
        else {
          pane(k, side, u, y, bay - 1.3, 2, '#f6f4ee', DARK, 2, 0.1);
          k.box(side, u, y - 0.32, 0.6, bay - 0.5, 0.16, 1.2, '#f6f4ee');
          k.box(side, u, y + 0.75, 1.18, bay - 0.5, 0.07, 0.07, '#8d9ca3');
          for (const e of [-1, 0, 1]) k.box(side, u + (e * (bay - 0.6)) / 2, y - 0.16, 1.18, 0.06, 0.95, 0.06, '#8d9ca3');
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    const end = place(g, (s * w) / 2, 0, s, 0);
    for (const x of bays(4, d - 1)) for (const y of [0.7, 3.7, 6.6]) pane(k, end, x, y, 1.3, 1.6, '#f6f4ee', DARK);
  }
}

/** The tall red entrance with its off-centre gable, canopy and upright fins. */
function redHouse(k: Shapes, f: Frame) {
  const nw: Spot = [-31.1, -63.7], ne: Spot = [-12, -65.8];
  const long = Math.hypot(ne[0] - nw[0], ne[1] - nw[1]), depth = 31.5;
  // Facing the north wall: x to the right is west, z out of the wall.
  const g = place(f, (nw[0] + ne[0]) / 2, (nw[1] + ne[1]) / 2, (nw[1] - ne[1]) / long, (ne[0] - nw[0]) / -long);
  const half = long / 2, peak = -half + long * 0.36, top: [number, number][] = [[-half, 9.4], [peak, 12.7], [half, 9]];
  for (const z of [0, -depth]) k.poly(g, RED, [[-half, -3, z], [half, -3, z], [half, 9, z], [peak, 12.7, z], [-half, 9.4, z]]);
  for (const s of [-1, 1]) k.quad(RED_DARK, g(s * half, -3, 0), g(s * half, -3, -depth), g(s * half, s < 0 ? 9.4 : 9, -depth), g(s * half, s < 0 ? 9.4 : 9, 0));
  for (let i = 0; i < 2; i++) {
    const [a, b] = [top[i], top[i + 1]];
    k.quad('#5a3338', g(a[0], a[1], 0.3), g(b[0], b[1], 0.3), g(b[0], b[1], -depth - 0.2), g(a[0], a[1], -depth - 0.2));
    k.beam(g, [a[0], a[1], 0.3], [b[0], b[1], 0.3], 0.3, RED_DARK);
  }
  const height = (u: number) => u < peak ? 9.4 + (3.3 * (u + half)) / (peak + half) : 12.7 - (3.7 * (u - peak)) / (half - peak);
  for (let u = -half + 0.35; u < half; u += 0.7) plate(k, g, u, 7.1, 0.12, height(u) - 7.3, RED_DARK, 0.07);
  for (const s of [-1, 1]) {
    const side = place(g, s * half, -depth / 2, s, 0);
    for (let u = -depth / 2 + 0.4; u < depth / 2; u += 0.8) plate(k, side, u, 3.6, 0.12, 5.2, '#6f2a30', 0.07);
  }
  // The band of tall windows between red fins.
  plate(k, g, 0, 4.1, long - 0.6, 2.8, '#5d7688', 0.1);
  for (let u = -half + 0.5; u < half; u += 1.35) k.box(g, u, 4, 0.3, 0.28, 3, 0.4, RED);
  k.box(g, 0, 6.95, 0.3, long, 0.3, 0.55, RED);
  // Glass at street level and the red canopy that rises towards the flats.
  plate(k, g, 0, 0, long - 0.8, 2.9, '#40525c', 0.1);
  for (let u = -half + 1.4; u < half - 1; u += 2.1) plate(k, g, u, 0, 0.14, 2.9, WHITE, 0.16);
  plate(k, g, 0, 2.3, long - 0.8, 0.12, WHITE, 0.18);
  k.box(g, 0, 2.95, 1.2, long, 0.75, 2.4, RED);
  k.poly(g, RED_DARK, [[-half, 3.7, 2.4], [-1, 3.7, 2.4], [-half, 4.9, 2.4]]);
  k.quad(RED, g(-half, 4.9, 2.4), g(-1, 3.7, 2.4), g(-1, 3.7, 0.05), g(-half, 4.9, 0.05));
}

function centre(k: Shapes, f: Frame) {
  block(k, f, MALL, -3, 6.2, WHITE, '#8b9093');
  block(k, f, ANNEX, -3, 4.8, '#dcd9d1', '#55595c');
  block(k, f, PODIUM, -3, 3.6, '#d9d7d0', '#6b6f70');
  redHouse(k, f);
  flats(k, f, 8, 3);
  flats(k, f, 26, 0);
  flats(k, f, 44, 3);

  // Boards and shop windows round the hall. The north and west sides are in no photograph.
  for (const [i, { f: face, width }] of walls(f, MALL).entries()) {
    if (width < 3 || i === MALL.length - 1) continue;
    for (let u = -width / 2 + 0.6; u < width / 2; u += 0.9) plate(k, face, u, 0, 0.07, 6, '#d6d3cc', 0.06);
    for (const x of bays(Math.floor(width / 3.6), width - 1)) {
      pane(k, face, x, 0.5, 1.8, 1.8, '#c8c8c4', DARK, 2, 0.09);
      pane(k, face, x, 3.9, 1.4, 1.2, '#c8c8c4', DARK, 2, 0.09);
    }
  }
  for (const { f: face, width } of walls(f, ANNEX).slice(0, -1)) {
    if (width > 4) for (const x of bays(Math.floor(width / 4), width - 1)) pane(k, face, x, 1, 1.8, 1.6, '#c8c8c4', DARK);
  }

  // Grey standing-seam roofs with a flat crown, the middle one and the turned south one.
  const middle = place(f, -6.5, 1);
  hipped(k, middle, 0, 6.2, 0, 45, 67, 3.5, METAL, 0.6, 7);
  const south = place(f, -10.2, 58.7, -0.35, 0.936);
  hipped(k, south, 0, 6.2, 0, 42.5, 39, 3.6, METAL, 0.6, 9);
  for (let u = -20; u <= 20; u += 2) k.beam(south, [u, 6.4, 20], [(u * 12.75) / 21.85, 9.85, 10.5], 0.09, '#8f969a');
  for (let v = -31; v <= 31; v += 2.5) for (const s of [-1, 1]) k.beam(middle, [s * 23.1, 6.35, v], [s * 15.6, 9.78, (v * 26.5) / 34.1], 0.09, '#8f969a');
  // The long rooflight down the middle.
  for (let v = -27; v <= 9; v += 4) {
    k.box(middle, -3, 9.6, v, 17, 0.8, 2.6, WHITE);
    k.roof(middle, -3, 10.4, v, 17, 0.6, 2.6, '#c9ced0', WHITE, 'x');
  }

  // The south front: the orange wing, roof windows in white and orange, a glazed gable.
  const front = place(south, 0, 19.5);
  k.box(front, 11, -3, 0.2, 20.5, 8.8, 0.8, OCHRE);
  for (let u = 1.2; u < 21; u += 0.6) plate(k, front, u, 0, 0.1, 5.7, '#a8682a', 0.66);
  plate(k, front, 17, 0, 2.6, 2.8, '#6d3b30', 0.72);
  plate(k, front, 4.5, 0, 1.2, 2.3, '#e4e2db', 0.72);
  k.quad(METAL, front(0.4, 5.8, 1), front(21.6, 5.8, 1), front(21.6, 7.4, -2.6), front(0.4, 7.4, -2.6));
  for (const [u, w, tint, count] of [[-13, 7, WHITE, 4], [12, 8, OCHRE, 4]] as const) {
    k.box(front, u, 6.6, -5, w, 2.4, 4, tint);
    k.roof(front, u, 9, -5, w, 0.9, 4, METAL, tint, 'x');
    for (const x of bays(count, w - 0.6, u)) pane(k, place(front, 0, -3), x, 7.2, 1.2, 1.3, '#f6f4ee', DARK);
  }
  k.box(front, -2.5, 6.4, -6, 4.6, 2, 5, WHITE);
  k.roof(front, -2.5, 8.4, -6, 4.6, 2.2, 5, METAL, WHITE, 'z');
  k.poly(front, DARK, [[-4.3, 8.5, -3.35], [-0.7, 8.5, -3.35], [-2.5, 10.2, -3.35]]);
  pane(k, place(front, 0, -3.5), -2.5, 6.8, 3.4, 1.4, '#f6f4ee', DARK, 3);
}

/* The indoor athletics hall: grey steel with slanted fields of stained boards, a red front in a wooden frame. */
const STEEL = '#8d9093', JOINT = '#7b7e82', WOOD = '#b06a34', GRAIN = '#935527', PLINTH = '#c3c2bc', SIGN_RED = '#e5282c', GLASS = '#33424e', FRAME = '#b9bdc0';

/** A field of level boards on a wall frame, its two ends free to lean: [left, right] at the foot and at the top. */
function boards(k: Shapes, f: Frame, foot: readonly [number, number], head: readonly [number, number], from: number, to: number, out = 0.07) {
  const at = (y: number, i: 0 | 1) => foot[i] + ((head[i] - foot[i]) * (y - from)) / (to - from);
  k.quad(WOOD, f(foot[0], from, out), f(foot[1], from, out), f(head[1], to, out), f(head[0], to, out));
  for (let y = from + 0.4; y < to - 0.1; y += 0.4) k.quad(GRAIN, f(at(y, 0), y, out + 0.015), f(at(y, 1), y, out + 0.015), f(at(y + 0.07, 1), y + 0.07, out + 0.015), f(at(y + 0.07, 0), y + 0.07, out + 0.015));
}
/** Upright joints of the steel panels and the concrete foot. */
function steel(k: Shapes, f: Frame, width: number, high: number) {
  for (let u = -width / 2 + 2; u < width / 2 - 1; u += 2) plate(k, f, u, 1.2, 0.07, high - 1.3, JOINT, 0.05);
  for (let y = 4; y < high - 1; y += 2.6) plate(k, f, 0, y, width, 0.06, JOINT, 0.05);
  plate(k, f, 0, -3, width, 4.2, PLINTH, 0.06);
  k.box(f, 0, high - 0.1, 0, width + 0.1, 0.22, 0.3, '#55595d');
}
function grille(k: Shapes, f: Frame, x: number, y: number, w: number, h: number, out = 0.1) {
  plate(k, f, x, y, w, h, FRAME, out);
  for (let v = y + 0.2; v < y + h - 0.1; v += 0.3) plate(k, f, x, v, w - 0.2, 0.12, '#6c7074', out + 0.04);
  plate(k, f, x, y, 0.1, h, FRAME, out + 0.08);
}

function arena(k: Shapes, ground: Frame) {
  // z runs to the north front, x to the right of someone facing it.
  const f = place(ground, 0, 0, 0.514, -0.857);
  const high = 11.7, south = -55.3;
  k.box(f, 0.5, -3, (south + 42) / 2, 55, high + 3, 42 - south, STEEL);
  k.box(f, 20.25, -3, 46.3, 15.5, 18, 8.6, STEEL);
  k.box(f, -7.5, -3, 49.5, 40, 13.5, 15, WOOD);
  k.box(f, -7.5, 10.45, 49.5, 39.4, 0.1, 14.4, '#d9dbda');
  k.box(f, 0.5, high, (south + 42) / 2, 54, 0.1, 41 - south, '#e2e4e3');

  const rear = place(f, 0.5, south, 0, -1);
  steel(k, rear, 55, high);
  for (const s of [-0.3, 0.3]) k.beam(rear, [6 + s, 1.2, 0.3], [6 + s, high + 1, 0.3], 0.08, FRAME);
  for (let y = 1.5; y < high + 1; y += 0.45) k.beam(rear, [5.7, y, 0.3], [6.3, y, 0.3], 0.05, FRAME);

  // The long sides: x on these frames is the distance north of `mid`, or south of it on the other side.
  for (const [side, edge, north] of [[1, 28, 50.6], [-1, -27, 42]] as const) {
    const mid = (south + north) / 2, half = (north - south) / 2;
    const face = place(f, edge, mid, side, 0);
    steel(k, face, north - south, high);
    // The south corner lies at x = +half on the west side and -half on the east side.
    const s = side;
    const along = (a: number, b: number) => (s > 0 ? [half - b, half - a] : [-half + a, -half + b]) as [number, number];
    boards(k, face, along(0, 15), along(0, 8), 1.2, high - 0.1);
    pane(k, face, s * (half - 2.4), 0.2, 1.5, 9.2, FRAME, GLASS, 1, 0.14);
    plate(k, face, s * (half - 8), 0, 1.6, 2.3, '#2f3235', 0.14);
  }
  // Near the north end: boards again, a tall window and a door on the parking side; steel stairs on the field side.
  const east = place(f, -27, -6.65, -1, 0);
  boards(k, east, [31, 48.7], [37, 48.7], 1.2, high + 0.3, 0.1);
  pane(k, east, 40, 0.2, 1.5, 9.4, FRAME, GLASS, 1, 0.18);
  plate(k, east, 34, 0, 3.4, 4, '#777b7f', 0.18);
  const east2 = place(f, -27.5, 49.5, -1, 0);
  boards(k, east2, [-7.5, 7.5], [-7.5, 7.5], 0, 10.5);
  grille(k, east2, 2.5, 6, 3.6, 3.4, 0.12);
  plate(k, east2, -3, 0, 1.3, 3.2, '#3a3d40', 0.12);
  const west = place(f, 28, -2.35, 1, 0);
  boards(k, west, [-52.9, -33], [-50, -36], 1.2, high - 0.1, 0.1);
  for (const x of [-38, -46]) k.box(west, x, 0, 0.9, 0.18, 5.6, 0.18, FRAME);
  k.beam(west, [-33, 0.2, 1], [-41, 5.6, 1], 0.35, '#9ea3a6');
  k.box(west, -45, 5.5, 0.9, 8, 0.2, 1.8, '#9ea3a6');
  for (let x = -49; x <= -41; x += 1) k.beam(west, [x, 5.7, 1.75], [x, 6.8, 1.75], 0.07, FRAME);
  k.beam(west, [-49, 6.8, 1.75], [-41, 6.8, 1.75], 0.09, FRAME);
  k.beam(west, [-41, 6.8, 1.75], [-33, 1.4, 1.75], 0.09, FRAME);

  // The red front inside its wooden frame.
  const front = place(f, -7.5, 57);
  boards(k, front, [-20, -11], [-20, -11], 0, 10.5);
  grille(k, front, -15.5, 6.3, 5.4, 3, 0.12);
  plate(k, front, 3.5, 0, 29, 9, SIGN_RED, 0.08);
  for (let u = -11; u <= 18; u += 5.8) plate(k, front, u, 0, 0.1, 9, '#c42226', 0.1);
  boards(k, front, [18, 20], [18, 20], 0, 10.5, 0.45);
  k.box(front, 4.5, 8.9, 0.25, 31, 1.7, 0.7, WOOD);
  for (const y of [9.4, 10]) plate(k, front, 4.5, y, 31, 0.07, GRAIN, 0.62);
  lettering(k, front, [14, 0.5], [2, 0.5], 9.2, 1.15, 'SENTER', '#f4f3ee');
  const window = (x: number, y: number, w: number, h: number, parts = 1) => pane(k, front, x, y, w, h, FRAME, GLASS, parts, 0.14);
  for (const x of [-3.6, 3.1]) window(x, 6, 1.9, 2.2);
  for (const x of [-6.5, -3.2]) window(x, 2.5, 2.1, 1.1);
  window(3.5, 1.2, 2.3, 2.1);
  window(11.3, 4.5, 4.9, 3.2, 3);
  plate(k, front, 11.3, 6.1, 4.9, 0.1, FRAME, 0.27);
  window(15.7, 5.6, 0.9, 1.4);
  window(18.1, 5.6, 0.8, 1.4);
  window(11.3, 0.1, 4.9, 3, 5);
  k.box(front, 3.5, -3, 1.6, 34, 3.02, 2.4, PLINTH);
  for (let u = -13; u <= 8; u += 1.5) k.beam(front, [u, 0, 2.7], [u, 1.1, 2.7], 0.07, '#35383b');
  k.beam(front, [-13, 1.1, 2.7], [8, 1.1, 2.7], 0.09, '#35383b');

  // The tall end of the hall beside it: steel in a wooden frame with one slit of glass.
  const end = place(f, 20.25, 50.6);
  const top = 15;
  steel(k, end, 15.5, top);
  k.box(end, 0, top - 1.2, 0.3, 15.8, 1.7, 0.7, WOOD);
  k.box(end, 7.2, -3, 0.3, 1.3, top + 1.8, 0.7, WOOD);
  pane(k, end, -2.6, 0.2, 2, 11.2, FRAME, GLASS, 1, 0.14);
  for (const y of [3.2, 6.2, 9.2]) plate(k, end, -2.6, y, 2, 0.12, FRAME, 0.3);
  // Its other faces rise above the roofs round it.
  for (const [face, width] of [[place(f, 28, 46.3, 1, 0), 8.6], [place(f, 12.5, 46.3, -1, 0), 8.6], [place(f, 20.25, 42, 0, -1), 15.5]] as const) {
    k.box(face, 0, top - 1.2, 0.2, width, 1.7, 0.4, WOOD);
  }
}

export const landmarks: readonly Landmark[] = [
  { name: 'Oddensenteret', at: [-37.2, 255.8], base: 2.1, replaces: [46770587], reach: 89, build: centre },
  { name: 'Kjøpesenter i Grimstad', at: [-1255.8, 472.8], base: 24.8, replaces: [606435746], reach: 66, build: arena },
];
