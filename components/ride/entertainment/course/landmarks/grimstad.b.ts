import type { Frame, Shapes } from '../kit';
import type { Landmark } from '../town-landmark';
import { lid, rect, walls } from '../drammen-new-parts';
import type { Outline } from '../drammen-new-outlines';

type Plan = readonly [number, number];

/** A wall seen from outside: `s` metres from its left corner, `y` up, `out` metres proud of it. */
function side(k: Shapes, f: Frame, from: Plan, to: Plan) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), ux = (to[0] - from[0]) / long, uz = (to[1] - from[1]) / long;
  /** The point in the landmark's own metres, for `beam` and `poly`. */
  const spot = (s: number, y: number, out = 0.08): [number, number, number] => [from[0] + ux * s - uz * out, y, from[1] + uz * s + ux * out];
  const at = (s: number, y: number, out = 0.08) => f(...spot(s, y, out));
  return {
    long,
    at,
    spot,
    panel(a: number, b: number, y: number, top: number, tint: string, out = 0.08, shade = 1) {
      k.quad(tint, at(a, y, out), at(b, y, out), at(b, top, out), at(a, top, out), shade);
    },
    /** A flat shape with corners given as `s` and `y`. */
    shape(tint: string, corners: ReadonlyArray<Plan>, out = 0.08) {
      for (let i = 2; i < corners.length; i++) k.face(tint, 1, at(...corners[0], out), at(...corners[i - 1], out), at(...corners[i], out));
    },
  };
}
type Side = ReturnType<typeof side>;
/** An upright board standing proud of the wall, with the edges that catch the light. */
function board(k: Shapes, w: Side, a: number, b: number, y: number, top: number, tint: string, out = 0.12) {
  w.panel(a, b, y, top, tint, out);
  for (const s of [a, b]) k.quad(tint, w.at(s, y, 0), w.at(s, y, out), w.at(s, top, out), w.at(s, top, 0), 0.82);
}

/** Letters and figures five dots high and three wide. */
const DOTS: Record<string, string> = {
  A: '010101111101101', D: '110101101101110', E: '111100110100111', G: '011100101101011', H: '101101111101101', I: '010010010010010',
  L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '111101101101111', R: '110101110101101', S: '011100010001110',
  T: '111010010010010', 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 9: '111101111001111', ' ': '000000000000000',
};
function words(w: Side, mid: number, y: number, h: number, text: string, tint: string) {
  const dot = h / 5, left = mid - ((text.length * 4 - 1) * dot) / 2;
  [...text].forEach((letter, n) => {
    for (let line = 0; line < 5; line++) for (let c = 0; c < 3; c++) {
      if (DOTS[letter][line * 3 + c] !== '1') continue;
      const s = left + (n * 4 + c) * dot, up = y + (4 - line) * dot;
      w.panel(s, s + dot * 1.05, up, up + dot * 1.05, tint, 0.16);
    }
  });
}

/* Betania: ochre boarding under one roof that climbs westwards to a metal-clad prow. */

const OCHRE = '#d8953a', RIB = '#bd7d2c', ZINC = '#949ba2', SEAM = '#767e86', WHITE = '#f2f0e8', GREEN = '#3d544a', GLASS = '#34434d';
const rise = (x: number, z: number) => 6.53 - 0.162 * x + 0.071 * z;
const BETANIA: readonly Plan[] = [
  [-2.6, -18], [-1, -14.8], [4.5, -17.6], [5.1, -16.3], [8.5, -18], [18.7, 5.5], [15.6, 7], [16.2, 8.2], [10.4, 11], [11.8, 13.8],
  [-17.1, 11], [-17.4, 10.3], [-19.3, 6.5], [-19.6, 5.9],
];

function betania(k: Shapes, f: Frame) {
  BETANIA.forEach((p, i) => {
    const q = BETANIA[(i + 1) % BETANIA.length];
    const top = (v: Plan) => rise(...v);
    k.quad(OCHRE, f(p[0], -3, p[1]), f(q[0], -3, q[1]), f(q[0], top(q), q[1]), f(p[0], top(p), p[1]));
    k.beam(f, [p[0], top(p), p[1]], [q[0], top(q), q[1]], 0.3, WHITE);
  });
  // The one sloping roof.
  const hub: Plan = [-2, -1];
  BETANIA.forEach((p, i) => {
    const q = BETANIA[(i + 1) % BETANIA.length];
    k.face('#6d7276', 1, f(hub[0], rise(...hub), hub[1]), f(p[0], rise(...p), p[1]), f(q[0], rise(...q), q[1]));
    // Seams in the roofing.
    for (let n = 0; n < 6; n++) {
      const v: Plan = [p[0] + ((q[0] - p[0]) * n) / 6, p[1] + ((q[1] - p[1]) * n) / 6];
      k.beam(f, [hub[0], rise(...hub) + 0.04, hub[1]], [v[0], rise(...v) + 0.04, v[1]], 0.08, '#5d6266');
    }
  });

  // The two long walls that meet at the prow. `along` counts from the prow.
  for (const [from, to, mirrored] of [[[-17.1, 11], [11.8, 13.8], false], [[-2.6, -18], [-19.6, 5.9], true]] as const) {
    const w = side(k, f, from, to), s = (along: number) => (mirrored ? w.long - along : along);
    const top = (along: number) => {
      const t = s(along) / w.long;
      return rise(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
    };
    const strip = (a: number, b: number, y: number, high: number, tint: string, out = 0.1) => w.panel(Math.min(s(a), s(b)), Math.max(s(a), s(b)), y, high, tint, out);
    for (let a = 0.6; a < w.long; a += 0.45) board(k, w, s(a), s(a + 0.09), 0.3, top(a) - 0.25, RIB, 0.08);
    strip(0, w.long, -0.3, 0.3, '#a5a39d', 0.09);
    strip(0.2, 0.85, 0.5, top(0.5) - 1, GLASS);
    // Cross.
    strip(2.45, 2.63, top(2.5) - 4, top(2.5) - 1.3, '#5d5f62', 0.18);
    strip(1.9, 3.18, top(2.5) - 2.3, top(2.5) - 2.12, '#5d5f62', 0.18);
    for (const [a, high] of [[4.1, 6.4], [21.5, 3.6], [25.5, 3]] as const) {
      strip(a - 0.12, a + 0.77, 0.6, high + 0.15, GREEN, 0.09);
      strip(a + 0.05, a + 0.6, 0.8, high, GLASS, 0.12);
    }
    // A boarded fin standing out from the wall, with a white cap.
    const fin = top(6.8) - 1.3;
    strip(6.2, 7.6, -0.3, fin, OCHRE, 0.45);
    for (const a of [6.2, 7.6]) {
      const at = s(a);
      k.quad(RIB, w.at(at, -0.3, 0), w.at(at, -0.3, 0.45), w.at(at, fin, 0.45), w.at(at, fin, 0));
    }
    k.beam(f, w.spot(s(6.15), fin, 0.3), w.spot(s(7.65), fin, 0.3), 0.22, WHITE);
    if (!mirrored) {
      strip(10.2, 14.2, 0.7, 3.9, '#77746d');
      for (let y = 0.95; y < 3.8; y += 0.32) strip(10.3, 14.1, y, y + 0.1, '#59564f', 0.12);
      strip(16, 16.75, 0.6, 4, GREEN, 0.09);
    } else strip(11, 12.6, 0.8, 2.6, GREEN, 0.09);
  }

  // The prow: a porch box with two windows, and above it the narrow metal slope that stands up as a tower.
  const left: Plan = [-22.5, 7.9], right: Plan = [-20.7, 11.8];
  walls(k, f, [[-19.3, 6.5], [-17.4, 10.3], right, left], 0.1, 4.6, OCHRE);
  const front = side(k, f, left, right);
  front.panel(0, front.long, 4.5, 5, WHITE, 0.16);
  for (let a = 0.3; a < front.long; a += 0.4) board(k, front, a, a + 0.08, 0.3, 2.9, RIB);
  for (const a of [0.35, 2.25]) {
    front.panel(a, a + 1.7, 3, 4.35, WHITE, 0.09);
    for (const b of [0.1, 0.87]) {
      front.panel(a + b, a + b + 0.71, 3.1, 4.25, GLASS, 0.12);
      // Pale curtains drawn to the sides.
      for (const c of [0.03, 0.5]) front.panel(a + b + c, a + b + c + 0.18, 3.15, 4.2, '#cfd2c8', 0.14);
    }
  }
  for (const a of [-0.05, front.long + 0.05]) k.beam(f, front.spot(a, -0.5, 0.35), front.spot(a, 4.7, 0.12), 0.2, '#6f6c64');
  const top = 14.8, back = -1.9, narrow = 0.4;
  const foot = [front.spot(0, 4.95, 0.1), front.spot(front.long, 4.95, 0.1)] as const;
  const head = [front.spot(narrow, top, back), front.spot(front.long - narrow, top, back)] as const;
  k.poly(f, ZINC, [foot[0], foot[1], head[1], head[0]]);
  for (let i = 0; i < 2; i++) {
    const s = i ? front.long - narrow : narrow;
    k.poly(f, SEAM, [foot[i], head[i], front.spot(s, top - 1.2, back - 0.9), front.spot(s, rise(-18, i ? 9.6 : 7.4) - 0.3, back - 0.9)]);
    k.beam(f, foot[i], head[i], 0.28, WHITE);
  }
  k.beam(f, head[0], head[1], 0.26, WHITE);
  for (let n = 1; n < 6; n++) {
    const s = (n / 6) * front.long;
    k.beam(f, front.spot(s, 4.95, 0.14), front.spot(narrow + (n / 6) * (front.long - 2 * narrow), top - 0.1, back + 0.05), 0.07, SEAM);
  }

  // The east and north sides are not in the photograph: a plain row of windows.
  const east = side(k, f, [18.7, 5.5], [8.5, -18]);
  for (let a = 2; a + 1.4 < east.long; a += 4) east.panel(a, a + 1.4, 1, 2.3, GLASS);
}
/* Grimstadhallen: red steel cladding with ochre trim, and the two-storey entrance box with the name on it. */

const RED = '#b5363c', REDRIB = '#99282f', TRIM = '#c87a34', DECK = '#5f6468';
/** `x` runs from the entrance end to the far end, `z` across towards the south-west. */
const along = (f: Frame): Frame => (x, y, z) => f(x * 0.759 - z * 0.651, y, x * 0.651 + z * 0.759);

/** A red ribbed wall with an ochre edge along its top and a post at each corner. */
function sheet(k: Shapes, f: Frame, from: Plan, to: Plan, top: number) {
  const w = side(k, f, from, to);
  w.panel(0, w.long, -3, top, RED, 0);
  for (let a = 0.4; a < w.long - 0.3; a += 0.6) w.panel(a, a + 0.12, 0.05, top - 0.2, REDRIB, 0.06);
  w.panel(-0.1, w.long + 0.1, top - 0.22, top + 0.08, TRIM, 0.12);
  for (const a of [0, w.long - 0.22]) w.panel(a, a + 0.22, 0, top, TRIM, 0.13);
  return w;
}
/** A row of panes in an ochre frame. */
function band(w: Side, a: number, b: number, y: number, top: number, panes: number, glass: string) {
  w.panel(a, b, y - 0.12, top + 0.12, TRIM, 0.14);
  const step = (b - a) / panes;
  for (let i = 0; i < panes; i++) w.panel(a + i * step + 0.06, a + (i + 1) * step - 0.06, y, top, glass, 0.18);
}
function box(k: Shapes, f: Frame, x0: number, x1: number, z0: number, z1: number, top: number) {
  const ring: Outline = rect((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0);
  ring.forEach((p, i) => sheet(k, f, ring[(i + 1) % 4], p, top));
  lid(k, f, ring, top - 0.05, DECK);
}

function hall(k: Shapes, ground: Frame) {
  const f = along(ground);
  // The flat-roofed wing towards the north-east, in three steps.
  box(k, f, -26.1, 17.2, -14.4, -5.2, 7.4);
  box(k, f, -20.8, 2.9, -21.2, -14.4, 7.3);
  box(k, f, -20.8, -7.1, -25.5, -21.2, 7.45);
  box(k, f, -23.5, -18.9, 9.4, 18.6, 4.7);
  box(k, f, 25.7, 30.3, 9.4, 18.6, 4.7);

  // The hall itself under a low gable roof.
  const x0 = -18.9, x1 = 25.7, z0 = -5.2, z1 = 18.6, ridge = 5, eaves = 8.4, peak = 9.55;
  for (const [a, b] of [[[x0, z1], [x1, z1]], [[x1, z0], [x0, z0]]] as const) sheet(k, f, a, b, eaves);
  for (const x of [x0, x1]) {
    const [from, to]: [Plan, Plan] = x === x0 ? [[x0, z0], [x0, z1]] : [[x1, z1], [x1, z0]];
    const w = sheet(k, f, from, to, eaves - 0.1), top = x === x0 ? ridge - z0 : z1 - ridge;
    w.shape(RED, [[0, eaves - 0.15], [w.long, eaves - 0.15], [top, peak]], 0);
    k.beam(f, w.spot(0, eaves, 0.15), w.spot(top, peak + 0.05, 0.15), 0.3, TRIM);
    k.beam(f, w.spot(top, peak + 0.05, 0.15), w.spot(w.long, eaves, 0.15), 0.3, TRIM);
    // The goods door beside the entrance.
    if (x === x0) {
      w.panel(7.3, 11.1, 0, 3.9, TRIM, 0.14);
      w.panel(7.5, 10.9, 0, 3.7, '#a9222c', 0.18);
      for (let y = 0.45; y < 3.6; y += 0.45) w.panel(7.5, 10.9, y, y + 0.06, REDRIB, 0.2);
    }
  }
  for (const [edge, low] of [[z0, eaves - 0.2], [z1, eaves]] as const) k.quad(DECK, f(x0, low, edge), f(x1, low, edge), f(x1, peak, ridge), f(x0, peak, ridge));

  // The entrance face: a window band upstairs, glass and the doors below, the name above.
  const front = side(k, f, [-26.15, -14.4], [-26.15, -5.2]);
  front.panel(0, front.long, 0, 7.5, RED, 0.08);
  for (let a = 0.4; a < front.long - 0.3; a += 0.6) front.panel(a, a + 0.12, 0.05, 7.3, REDRIB, 0.11);
  front.panel(-0.1, front.long + 0.1, 7.3, 7.65, TRIM, 0.18);
  for (const a of [0, front.long - 0.25]) front.panel(a, a + 0.25, 0, 7.5, TRIM, 0.19);
  band(front, 0.3, 3.4, 4.15, 5.55, 3, '#dfe2e0');
  band(front, 3.8, 5.7, 4.15, 5.55, 2, '#dfe2e0');
  band(front, 6.2, 8.9, 4.15, 5.55, 3, '#c9d0d2');
  band(front, 0.3, 3.8, 0.5, 2.5, 3, '#3b3f45');
  band(front, 4.2, 6, 0.3, 2.55, 2, '#4a555e');
  band(front, 6.5, 8.9, 1.3, 2.4, 3, '#b9a97f');
  words(front, front.long / 2 + 0.25, 6.25, 0.62, 'GRIMSTAD HALLEN', '#f7f5ee');
  // Window bars, and the two lamps over the door.
  front.panel(0.3, 3.8, 1.8, 1.88, TRIM, 0.2);
  for (const a of [4.1, 6.1]) front.panel(a - 0.13, a + 0.13, 3.05, 3.31, '#e3b45c', 0.16);
  const flank = side(k, f, [-20.8, -14.45], [-26.1, -14.45]);
  band(flank, 0.3, flank.long - 0.3, 4.15, 5.55, 5, '#4b4550');
  band(flank, 0.3, flank.long - 0.3, 0.5, 2.5, 5, '#4b3f44');

  // No photograph shows the other walls; they stay plain.
}

/* The cemetery chapel of 1920: white render, red tiles, round-headed windows and an open bell frame. */

const LIME = '#f1efe8', TILE = '#b9502f', PLINTH = '#a8a9a7', FRAME = '#b0732f', SILL = '#8a4436', EDGE = '#3c2c2a', DOOR = '#9a5b34';
/** `x` runs across the nave, `z` from the porch towards the apse. */
const chapelFrame = (f: Frame): Frame => (x, y, z) => f(x * 0.821 - z * 0.571, y, x * 0.571 + z * 0.821);

function arched(w: Side, mid: number) {
  const round = (half: number, sill: number, spring: number): Plan[] => [[mid - half, sill], [mid + half, sill],
    ...Array.from({ length: 7 }, (_, i): Plan => [mid + half * Math.cos((i * Math.PI) / 6), spring + half * Math.sin((i * Math.PI) / 6)])];
  w.shape(FRAME, round(0.56, 1.8, 3.35), 0.08);
  w.shape('#3a4750', round(0.45, 1.9, 3.35), 0.11);
  for (const d of [-0.17, 0.17]) w.panel(mid + d - 0.025, mid + d + 0.025, 1.9, 3.65, '#d9cba8', 0.14);
  for (const y of [2.35, 2.8, 3.3]) w.panel(mid - 0.45, mid + 0.45, y, y + 0.05, '#d9cba8', 0.14);
  w.panel(mid - 0.7, mid + 0.7, 1.58, 1.8, SILL, 0.16);
}
/** A white wall with its grey foot, the cornice under the eaves and `windows` arched ones. */
function render(k: Shapes, f: Frame, from: Plan, to: Plan, top: number, windows = 0) {
  const w = side(k, f, from, to);
  w.panel(0, w.long, -3, top, LIME, 0);
  w.panel(0, w.long, -3, 0.5, PLINTH, 0.07);
  w.panel(0, w.long, top - 0.4, top - 0.22, '#dedbd2', 0.12);
  for (let i = 0; i < windows; i++) arched(w, ((i + 0.5) * w.long) / windows);
  return w;
}
function slope(k: Shapes, f: Frame, tint: string, ...corners: [number, number, number][]) {
  k.poly(f, tint, corners);
  if (corners.length !== 4) return;
  // Rolls of pantiles from eave to ridge, and the courses across them.
  const between = (a: [number, number, number], b: [number, number, number], u: number): [number, number, number] => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + 0.03, a[2] + (b[2] - a[2]) * u];
  const rolls = Math.round(Math.hypot(corners[1][0] - corners[0][0], corners[1][2] - corners[0][2]) / 0.45);
  for (let i = 1; i < rolls; i++) k.beam(f, between(corners[0], corners[1], i / rolls), between(corners[3], corners[2], i / rolls), 0.08, '#c25833');
  for (let i = 1; i < 6; i++) {
    const mix = (a: [number, number, number], b: [number, number, number]) => f(a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6 + 0.04, a[2] + ((b[2] - a[2]) * i) / 6);
    const low = mix(corners[0], corners[3]), high = mix(corners[1], corners[2]);
    k.quad('#a44326', low, high, high.clone().setY(high.y + 0.07), low.clone().setY(low.y + 0.07));
  }
}

function chapel(k: Shapes, ground: Frame) {
  const f = chapelFrame(ground);
  const half = 4.7, front = -6.75, rear = 5.5, eaves = 5, peak = 10.1;
  const roofEdge = half + 0.35, low = eaves - 0.3;

  // Nave: gables to the porch end and to the back.
  render(k, f, [-half, front], [-half, rear], eaves);
  render(k, f, [half, rear], [half, front], eaves);
  for (const s of [-1, 1]) {
    // Three windows between the cross arm and the porch end.
    const ends: [Plan, Plan] = [[s * (half + 0.02), front], [s * (half + 0.02), -1.35]];
    const w = side(k, f, ...(s < 0 ? ends : [ends[1], ends[0]] as const));
    for (let i = 0; i < 3; i++) arched(w, ((i + 0.5) * w.long) / 3);
    slope(k, f, TILE, [s * roofEdge, low, front - 0.2], [s * roofEdge, low, rear + 0.2], [0, peak, rear + 0.2], [0, peak, front - 0.2]);
    k.beam(f, [s * roofEdge, low, front - 0.22], [0, peak + 0.03, front - 0.22], 0.24, EDGE);
    k.beam(f, [s * roofEdge, low, rear + 0.22], [0, peak + 0.03, rear + 0.22], 0.24, EDGE);
  }
  for (const [from, to] of [[[half, front], [-half, front]], [[-half, rear], [half, rear]]] as const) {
    const w = render(k, f, from, to, eaves);
    w.shape(LIME, [[0, eaves], [w.long, eaves], [w.long / 2, peak - 0.15]], 0);
  }
  words(side(k, f, [half, front], [-half, front]), half, 7.75, 0.42, 'ANNO 1920', '#33302e');

  // Cross arms with three windows outward, hipped roofs, and a door facing the porch end.
  for (const s of [-1, 1]) {
    const out = s * 8.2, z0 = -1.35, z1 = 4.45, mid = (z0 + z1) / 2;
    render(k, f, [out, s < 0 ? z0 : z1], [out, s < 0 ? z1 : z0], eaves, 3);
    const face = render(k, f, s < 0 ? [s * half, z0] : [out, z0], s < 0 ? [out, z0] : [s * half, z0], eaves);
    face.panel(1.2, 2.4, 1, 3.3, DOOR, 0.1);
    // The steps up to the side door, and the downpipes at the corners.
    k.box(f, s * 6.5, -1, z0 - 0.55, 1.6, 2, 1.1, PLINTH);
    k.beam(f, [s * 8.3, 0, z0 - 0.1], [s * 8.3, low, z0 - 0.1], 0.12, EDGE);
    k.beam(f, [s * (half + 0.1), 0, front - 0.1], [s * (half + 0.1), low, front - 0.1], 0.12, EDGE);
    render(k, f, s < 0 ? [out, z1] : [s * half, z1], s < 0 ? [s * half, z1] : [out, z1], eaves);
    const eave = s * 8.55, hip = s * 5.9, ridge = 8.7, a = z0 - 0.35, b = z1 + 0.35;
    slope(k, f, TILE, [eave, low, a], [0, low, a], [0, ridge, mid], [hip, ridge, mid]);
    slope(k, f, TILE, [eave, low, b], [0, low, b], [0, ridge, mid], [hip, ridge, mid]);
    k.poly(f, '#a94729', [[eave, low, a], [eave, low, b], [hip, ridge, mid]]);
    k.beam(f, [eave, low, a], [eave, low, b], 0.18, EDGE);
  }

  // Porch with the double door and the black cross.
  const pz = -8.9, pe = 4.7, pp = 7.3, step = 1.55;
  render(k, f, [-2.3, pz], [-2.3, front], pe);
  render(k, f, [2.5, front], [2.5, pz], pe);
  const porch = render(k, f, [2.5, pz], [-2.3, pz], pe);
  porch.shape(LIME, [[0, pe], [porch.long, pe], [2.4, pp - 0.15]], 0);
  porch.panel(-0.02, porch.long + 0.02, -0.5, step, PLINTH, 0.09);
  porch.panel(1.35, 3.45, step, step + 2.45, DOOR, 0.1);
  porch.panel(2.37, 2.43, step, step + 2.45, EDGE, 0.13);
  for (const a of [0.8, 4]) porch.panel(a - 0.13, a + 0.13, 3.2, 3.5, EDGE, 0.12);
  porch.panel(2.35, 2.45, 4.75, 6.25, EDGE, 0.12);
  porch.panel(1.95, 2.85, 5.7, 5.8, EDGE, 0.12);
  for (const s of [-1, 1]) {
    const edge = 0.1 + s * 2.65;
    slope(k, f, TILE, [edge, pe - 0.2, pz - 0.2], [edge, pe - 0.2, front], [0.1, pp, front], [0.1, pp, pz - 0.2]);
    k.beam(f, [edge, pe - 0.2, pz - 0.22], [0.1, pp + 0.03, pz - 0.22], 0.2, EDGE);
    k.beam(f, [s * 2.36 + 0.1, 0, pz - 0.1], [s * 2.36 + 0.1, pe - 0.2, pz - 0.1], 0.11, EDGE);
  }

  // The lower, many-sided apse at the back.
  const apse: readonly Plan[] = [[3.3, rear], [2.9, 6.8], [1, 8.2], [-1.9, 7.6], [-3.2, 5.6]];
  for (let i = 0; i + 1 < apse.length; i++) render(k, f, apse[i + 1], apse[i], 4.2);
  for (let i = 0; i + 1 < apse.length; i++) k.poly(f, i % 2 ? '#a94729' : TILE, [[apse[i][0] * 1.08, 4, apse[i][1] + 0.2], [apse[i + 1][0] * 1.08, 4, apse[i + 1][1] + 0.2], [0, 7, rear]]);

  // Bell frame astride the ridge: four white posts, crossed braces and a little tiled gable.
  const bz = -5.2, up = 11.6, x = 1.05, z = 0.75;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(f, sx * x, 8.6, bz + sz * z, 0.2, up - 8.6, 0.2, WHITE);
  for (const s of [-1, 1]) {
    k.beam(f, [s * x, 9.2, bz - z], [s * x, up, bz + z], 0.13, WHITE);
    k.beam(f, [s * x, up, bz - z], [s * x, 9.2, bz + z], 0.13, WHITE);
    k.beam(f, [s * x, up, bz - z], [s * x, up, bz + z], 0.18, WHITE);
    const gable = bz + s * (z + 0.1);
    k.beam(f, [-x, up, gable], [x, up, gable], 0.18, WHITE);
    k.beam(f, [-x, up, gable], [0, 12.6, gable], 0.13, WHITE);
    k.beam(f, [x, up, gable], [0, 12.6, gable], 0.13, WHITE);
    k.beam(f, [0, up, gable], [0, 12.6, gable], 0.13, WHITE);
    slope(k, f, TILE, [s * 1.6, 11.45, bz - 1.2], [s * 1.6, 11.45, bz + 1.2], [0, 12.9, bz + 1.2], [0, 12.9, bz - 1.2]);
    for (const e of [-1.22, 1.22]) k.beam(f, [s * 1.6, 11.45, bz + e], [0, 12.93, bz + e], 0.18, WHITE);
  }
  k.box(f, 0, 10.2, bz, 0.55, 0.6, 0.55, '#3d3a36');
}

export const landmarks: readonly Landmark[] = [
  { name: 'Betania Grimstad', at: [-1337.1, -180.5], base: 29.2, replaces: [437972854], reach: 25, build: betania },
  { name: 'Grimstadhallen', at: [-853.7, 137.9], base: 24.1, replaces: [268591486], reach: 46, build: hall },
  { name: 'Grimstad kapell', at: [-1053.9, -727.8], base: 33, replaces: [437972874], reach: 11, build: chapel },
];
