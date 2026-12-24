import { block, grow, lid, panel, walls, windows } from '../drammen-new-parts';
import type { Outline } from '../drammen-new-outlines';
import type { Frame, Shapes } from '../kit';
import type { Landmark } from '../town-landmark';

type Spot = readonly [number, number];

/** Capitals five dots high and three wide, for the two names painted on walls here. */
const DOTS: Record<string, string> = {
  A: '010101111101101', D: '110101101101110', E: '111100110100111', H: '101101111101101', I: '010010010010010', K: '101101110101101',
  L: '100100100100111', N: '110101101101101', O: '111101101101111', R: '110101110101101', S: '011100010001110', U: '101101101101111',
  V: '101101101101010', Ø: '111101101101111', Å: '010101111101101', ' ': '000000000000000',
};
/** Letters `h` metres high, their middle `mid` metres along the wall, readable from outside. */
function name(k: Shapes, f: Frame, from: Spot, to: Spot, mid: number, y: number, h: number, text: string, tint: string) {
  const dot = h / 5, start = mid + ((text.length * 4 - 1) * dot) / 2;
  [...text].forEach((letter, n) => {
    for (let line = 0; line < 5; line++) for (let c = 0; c < 3; c++) {
      if (DOTS[letter][line * 3 + c] !== '1') continue;
      const s = start - (n * 4 + c) * dot;
      panel(k, f, from, to, s - dot * 1.05, s, { y: y + (4 - line) * dot, h: dot * 1.02 }, tint, 0.14);
    }
    if (letter === 'Ø') {
      // The stroke through the O, from bottom left to top right.
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]), ux = (to[0] - from[0]) / long, uz = (to[1] - from[1]) / long;
      const point = (s: number, up: number): [number, number, number] => [from[0] + ux * s + uz * 0.18, up, from[1] + uz * s - ux * 0.18];
      const left = start - n * 4 * dot, right = left - 3 * dot;
      k.beam(f, point(left + dot * 0.4, y - dot * 0.3), point(right - dot * 0.4, y + h + dot * 0.3), dot * 0.7, tint);
    }
    if (letter === 'Å') panel(k, f, from, to, start - (n * 4 + 2) * dot, start - (n * 4 + 1) * dot, { y: y + h + dot * 0.4, h: dot }, tint, 0.14);
  });
}
/** A turned frame of reference: `u` and `v` are metres along two directions on the ground. */
const turned = (ux: number, uz: number, vx: number, vz: number) => (u: number, v: number): Spot => [u * ux + v * vx, u * uz + v * vz];

// ---- Senterkirken Eiker: a low white boarded church under one broad gabled roof, the entrance porch to the east.

const WHITE = '#e8e7e0', BOARD = '#cfcec6', CHURCH_ROOF = '#43484d', GLASS = '#34424e', FASCIA = '#f4f3ee';
const [WEST, EAST, NORTH, SOUTH] = [-16.1, 14.3, -12.1, 12.5];
const EAVES = 2.9, RIDGE = 9.2, MID = (NORTH + SOUTH) / 2, HALF = (SOUTH - NORTH) / 2;

/** A gabled roof with its ridge east to west, with white bargeboards under a dark edge. */
function gabled(k: Shapes, f: Frame, x0: number, x1: number, mid: number, half: number, eaves: number, ridge: number) {
  const out = 0.45, low = eaves - ((ridge - eaves) * out) / half;
  for (const side of [-1, 1]) {
    const z = mid + side * (half + out);
    k.quad(CHURCH_ROOF, f(x0, ridge + 0.12, mid), f(x1, ridge + 0.12, mid), f(x1, low + 0.12, z), f(x0, low + 0.12, z), side < 0 ? 1.08 : 0.92);
    // A white boarded ceiling under it.
    k.quad(WHITE, f(x0, ridge + 0.03, mid), f(x1, ridge + 0.03, mid), f(x1, low + 0.03, z), f(x0, low + 0.03, z));
    for (let t = 0.12; t < 1; t += 0.12) {
      const y = ridge + (low - ridge) * t, across = mid + (z - mid) * t;
      k.quad(BOARD, f(x0 + 0.1, y - 0.04, across - 0.03), f(x1 - 0.1, y - 0.04, across - 0.03), f(x1 - 0.1, y - 0.04, across + 0.03), f(x0 + 0.1, y - 0.04, across + 0.03));
    }
    k.quad(FASCIA, f(x0, low - 0.18, z), f(x1, low - 0.18, z), f(x1, low + 0.12, z), f(x0, low + 0.12, z));
    for (const x of [x0, x1]) {
      k.quad(FASCIA, f(x, ridge - 0.4, mid), f(x, ridge - 0.04, mid), f(x, low - 0.04, z), f(x, low - 0.4, z));
      k.quad(CHURCH_ROOF, f(x, ridge - 0.04, mid), f(x, ridge + 0.14, mid), f(x, low + 0.14, z), f(x, low - 0.04, z));
    }
  }
}
function church(k: Shapes, f: Frame) {
  const body: Outline = [[WEST, NORTH], [EAST, NORTH], [EAST, SOUTH], [WEST, SOUTH]];
  walls(k, f, body, -3, EAVES, WHITE);
  for (const x of [WEST, EAST]) k.face(WHITE, 0.98, f(x, EAVES, NORTH), f(x, EAVES, SOUTH), f(x, RIDGE, MID));
  // Upright boarding on the two gables, which is what shows from the road.
  for (const [x, out] of [[WEST, -0.07], [EAST, 0.07]]) {
    for (let z = NORTH + 0.6; z < SOUTH - 0.3; z += 0.62) {
      const top = RIDGE - ((RIDGE - EAVES) * Math.abs(z - MID)) / HALF - 0.35;
      k.quad(BOARD, f(x + out, 0, z), f(x + out, 0, z + 0.07), f(x + out, top, z + 0.07), f(x + out, top, z));
    }
  }
  gabled(k, f, WEST - 0.5, EAST + 0.5, MID, HALF, EAVES, RIDGE);
  // The same boarding along the long walls, and framed windows with a post and a bar.
  for (const [z, out] of [[NORTH, -0.07], [SOUTH, 0.07]]) {
    for (let x = WEST + 0.3; x < EAST; x += 0.62) k.quad(BOARD, f(x, 0, z + out), f(x + 0.07, 0, z + out), f(x + 0.07, EAVES - 0.15, z + out), f(x, EAVES - 0.15, z + out));
  }
  for (const [z, out] of [[NORTH, -1], [SOUTH, 1]]) {
    for (let x = WEST + 2.4; x < EAST - 1; x += 4.3) {
      k.box(f, x, 0.7, z + out * 0.09, 1.4, 1.8, 0.08, FASCIA);
      k.box(f, x, 0.8, z + out * 0.14, 1.15, 1.6, 0.08, GLASS);
      k.box(f, x, 0.8, z + out * 0.2, 0.08, 1.6, 0.05, FASCIA);
      k.box(f, x, 1.75, z + out * 0.2, 1.15, 0.08, 0.05, FASCIA);
    }
  }
  for (const z of [-7.6, -4.6, 4.9, 7.9]) {
    k.box(f, WEST - 0.09, 0.8, z, 0.08, 1.7, 1.3, FASCIA);
    k.box(f, WEST - 0.14, 0.9, z, 0.08, 1.5, 1.1, GLASS);
    k.box(f, WEST - 0.2, 0.9, z, 0.05, 1.5, 0.08, FASCIA);
  }
  // Small bays on the north and west walls.
  block(k, f, [[3.5, -14.5], [9.8, -14.5], [9.8, NORTH], [3.5, NORTH]], -3, 2.9, WHITE, CHURCH_ROOF);
  k.box(f, 6.65, 0.8, -14.52, 2.6, 1.4, 0.12, GLASS);
  block(k, f, [[-17, -2.3], [WEST, -2.3], [WEST, 2.7], [-17, 2.7]], -3, 3.6, WHITE, CHURCH_ROOF);
  // The deep porch: a broad low gable on posts before a dark double door.
  const front = 18.7, centre = 0.3, wide = 4.5;
  gabled(k, f, EAST, front + 0.25, centre, wide, 2.95, 4.55);
  for (const z of [centre - wide + 0.25, centre + wide - 0.25]) {
    k.box(f, front - 0.2, -0.3, z, 0.42, 3.3, 0.42, FASCIA);
    k.beam(f, [EAST, 2.9, z], [front, 2.9, z], 0.24, FASCIA);
  }
  k.box(f, EAST + 2.2, -0.6, centre, 4.4, 0.7, 9, '#9a938a');
  k.box(f, EAST + 4.6, -0.6, centre, 0.4, 0.65, 9, '#8d867e');
  k.box(f, EAST + 0.1, 0, centre, 0.14, 2.45, 4.1, '#1f252b');
  for (const z of [-1.72, centre, 2.32]) k.box(f, EAST + 0.2, 0.05, z, 0.08, 2.35, 0.09, '#8b9399');
  // The round lamp right of the door and the small box above it.
  k.ball(f, EAST + 0.25, 2.05, centre - 2.6, 0.2, '#d9a441');
  k.box(f, EAST + 0.14, 3.2, centre, 0.12, 0.4, 0.3, '#3a3f44');
  for (const z of [centre - 3.6, centre + 3.6]) {
    k.box(f, EAST + 0.11, 1.2, z, 0.12, 0.95, 1.55, FASCIA);
    k.box(f, EAST + 0.18, 1.3, z, 0.08, 0.75, 1.35, GLASS);
  }
}

// ---- Hokksundhallen: dark grey cladding with big white fields, the name top left, a taller half to the south-west.

const hallAt = turned(0.815, 0.58, 0.58, -0.815);
const corner = ([x, z]: Spot): Spot => [x - 46.4, z + 12.5];
const at = (u: number, v: number) => corner(hallAt(u, v));
/** Walls in turn: north-west (towards the car park), north-east, south-east, south-west. */
const part = (u0: number, u1: number, v0: number, v1: number): Outline => [at(u0, v0), at(u0, v1), at(u1, v1), at(u1, v0)];
const DARK = '#54585d', PALE = '#dfe0de', HALL_ROOF = '#787c80', SEAM = '#aeb1b2', PANE = '#242f38', STEEL = '#8e969b';

/** A flat field on wall `side` of a part, from `a` to `b` metres along it. */
const field = (k: Shapes, f: Frame, o: Outline, side: number, a: number, b: number, y: number, h: number, tint: string, out = 0.08) =>
  panel(k, f, o[side], o[(side + 1) % o.length], a, b, { y, h }, tint, out);

function hall(k: Shapes, f: Frame) {
  const low = part(1.1, 61.6, 45.7, 74.5), link = part(-3.9, 61.6, 29.9, 45.7), high = part(0.1, 61.6, 0, 29.9);
  block(k, f, low, -3, 10, DARK, HALL_ROOF);
  block(k, f, link, -3, 10.2, DARK, HALL_ROOF);
  block(k, f, high, -3, 12, DARK, HALL_ROOF);
  for (const [o, top] of [[low, 10], [link, 10.2], [high, 12]] as const) walls(k, f, grow(o, 0.1), top - 0.15, top + 0.2, '#3d4146');

  // Upright joints between the dark cladding sheets, all the way round.
  for (const [o, top] of [[low, 10], [link, 10.2], [high, 12]] as const) {
    o.forEach((from, i) => {
      const to = o[(i + 1) % 4], long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const ux = (to[0] - from[0]) / long, uz = (to[1] - from[1]) / long;
      for (let d = 2.4; d < long - 1; d += 2.4) {
        const x = from[0] + ux * d + uz * 0.03, z = from[1] + uz * d - ux * 0.03;
        k.beam(f, [x, 0, z], [x, top - 0.2, z], 0.06, '#484c51');
      }
    });
  }

  // The lower half: the white field with its seams, the name above it and a door in the dark end.
  field(k, f, low, 0, 0, 23.8, 0, 8.1, PALE);
  for (const s of [4.6, 9.4, 14.2, 19]) field(k, f, low, 0, s, s + 0.07, 0, 8.1, SEAM, 0.11);
  field(k, f, low, 0, 0, 23.8, 3.55, 0.06, SEAM, 0.11);
  field(k, f, low, 0, 25.1, 27.3, 0, 2.5, '#33373c', 0.1);
  name(k, f, low[0], low[1], 18.6, 8.5, 0.95, 'HOKKSUNDHALLEN', '#ffffff');

  // The entrance between the halves: two rows of windows in groups, glass doors and a canopy.
  for (const s of [0.9, 5.6, 10.3]) {
    field(k, f, link, 0, s, s + 3.8, 5.2, 1.15, PANE);
    for (let n = 1; n < 4; n++) field(k, f, link, 0, s + n * 0.95, s + n * 0.95 + 0.08, 5.2, 1.15, STEEL, 0.11);
  }
  for (const s of [0.9, 5.6]) field(k, f, link, 0, s, s + 3.8, 1.35, 1.05, PANE);
  field(k, f, link, 0, 10.3, 14.6, 0, 2.6, PANE);
  for (const s of [11.3, 12.4, 13.5]) field(k, f, link, 0, s, s + 0.09, 0, 2.6, STEEL, 0.11);
  field(k, f, link, 3, 1.2, 3.6, 5.2, 1.15, PANE);
  block(k, f, part(-5.7, -3.9, 40.5, 47.5), 2.75, 3.15, '#33373c', '#4a4e53');

  // The taller half: its white field, a small door and the steel stair up to the middle.
  field(k, f, high, 0, 3.6, 29.9, 0, 8.4, PALE);
  for (const s of [9, 14.4, 19.8, 25.2]) field(k, f, high, 0, s, s + 0.07, 0, 8.4, SEAM, 0.11);
  field(k, f, high, 0, 7.6, 9.4, 0, 2.2, '#33373c', 0.12);
  const foot = 19.5, head = 28.5, rise = 4.5;
  for (const u of [-0.25, -1.45]) {
    k.beam(f, step(u, foot, 0), step(u, head, rise), 0.22, STEEL);
    k.beam(f, step(u, foot, 1.05), step(u, head, rise + 1.05), 0.09, '#5c6368');
    k.beam(f, step(u, head, rise + 1.05), step(u, 30.5, rise + 1.05), 0.09, '#5c6368');
    for (let v = foot; v <= head; v += 1.5) k.beam(f, step(u, v, ((v - foot) / (head - foot)) * rise), step(u, v, ((v - foot) / (head - foot)) * rise + 1.05), 0.07, '#5c6368');
    k.beam(f, step(u, head, -0.2), step(u, head, rise), 0.14, STEEL);
  }
  for (let i = 0; i < 18; i++) {
    const v = foot + i * 0.5, y = ((i + 0.5) / 18) * rise;
    k.quad(STEEL, f(...step(-1.45, v, y)), f(...step(-0.25, v, y)), f(...step(-0.25, v + 0.4, y)), f(...step(-1.45, v + 0.4, y)));
  }
  block(k, f, part(-1.55, 0.1, 28.5, 30.5), rise - 0.15, rise, STEEL, STEEL);

  // The other sides have no photographs: dark walls with a high band of windows into the hall and a few low ones.
  field(k, f, low, 1, 4, 56, 6.6, 1.2, PANE);
  for (let s = 8; s < 56; s += 4) field(k, f, low, 1, s, s + 0.1, 6.6, 1.2, STEEL, 0.11);
  for (let s = 10; s < 60; s += 10) field(k, f, low, 1, s, s + 0.08, 0, 6.5, '#6c7074', 0.09);
  field(k, f, low, 1, 52, 54.4, 0, 2.3, '#33373c', 0.12);
  field(k, f, low, 2, 3, 26, 6.6, 1.3, PANE);
  field(k, f, high, 2, 3, 27, 1.2, 1.4, PANE);
  for (let s = 6; s < 58; s += 9) field(k, f, high, 3, s, s + 3.2, 1.3, 1.4, PANE);
}
function step(u: number, v: number, y: number): [number, number, number] {
  const [x, z] = at(u, v);
  return [x, y, z];
}

// ---- Øvre Eiker rådhus: cream render, stepped end walls, rows of dark-framed windows, a clock and a slanted hall.

const hallway = turned(0.9927, -0.121, 0.121, 0.9927);
/** Walls in turn: north, east, south, west. */
const wing = (u0: number, u1: number, v0: number, v1: number): Outline => [hallway(u0, v0), hallway(u1, v0), hallway(u1, v1), hallway(u0, v1)];
const spot = (u: number, v: number, y: number): [number, number, number] => {
  const [x, z] = hallway(u, v);
  return [x, y, z];
};
const CREAM = '#e7e2cc', FRAME = '#453b34', PANES = '#2e3b46', TRIM = '#34353a', TOP = '#6d7072', GOLD = '#7d5c24';

/** A run of tall windows with dark frames between two places along a wall. */
function ribbonOf(k: Shapes, f: Frame, o: Outline, side: number, a: number, b: number, y: number, h: number, bay = 1.7) {
  const count = Math.max(1, Math.round((b - a) / bay)), wide = (b - a) / count;
  for (let i = 0; i < count; i++) {
    const s = a + i * wide;
    field(k, f, o, side, s + 0.12, s + wide - 0.12, y, h, FRAME, 0.08);
    field(k, f, o, side, s + 0.24, s + wide - 0.24, y + 0.12, h - 0.24, PANES, 0.11);
  }
}
function parapet(k: Shapes, f: Frame, o: Outline, top: number) {
  walls(k, f, grow(o, 0.1), top - 0.1, top + 0.22, TRIM);
}
/** The municipal shield and the name, as they stand on the end walls. */
function signed(k: Shapes, f: Frame, o: Outline, side: number, mid: number, y: number) {
  const from = o[side], to = o[(side + 1) % o.length];
  field(k, f, o, side, mid - 0.75, mid + 0.75, y + 2.9, 1.2, '#4f86b5', 0.12);
  field(k, f, o, side, mid - 0.5, mid + 0.5, y + 2.45, 0.46, '#4f86b5', 0.12);
  // Three white leaves on the blue shield.
  for (const [s, up, w, h] of [[0, 3.25, 0.22, 0.65], [-0.34, 3.05, 0.24, 0.45], [0.34, 3.05, 0.24, 0.45], [0, 2.65, 0.14, 0.5]] as const) {
    field(k, f, o, side, mid + s - w / 2, mid + s + w / 2, y + up, h, '#eef2ee', 0.16);
  }
  name(k, f, from, to, mid, y + 1.25, 0.9, 'ØVRE EIKER', GOLD);
  name(k, f, from, to, mid, y, 0.9, 'RÅDHUS', GOLD);
}
function townHall(k: Shapes, f: Frame) {
  // The long wing in three steps, highest towards the street on the west.
  const tall = wing(-21.7, -13.4, -57, 31.6), middle = wing(-13.4, -9.3, -57, 31.6), low = wing(-9.3, -4.8, -57, 31.6);
  const northEnd = wing(-22.6, -13.4, -59.2, -57), southEnd = wing(-22.6, -13.4, 31.6, 34);
  for (const [o, top] of [[tall, 15.6], [middle, 14.1], [low, 11.1], [northEnd, 15.6], [southEnd, 15.6]] as const) {
    block(k, f, o, -3, top, CREAM, TOP);
    parapet(k, f, o, top);
  }
  for (const y of [1, 4.4, 7.8, 11.2]) ribbonOf(k, f, tall, 3, 1.2, 87.4, y, 1.75);
  for (const y of [1, 4.4, 7.8]) ribbonOf(k, f, low, 1, 1, 38.5, y, 1.75);
  ribbonOf(k, f, middle, 1, 1, 38.5, 11.7, 1.4);
  signed(k, f, southEnd, 2, 4.6, 9.4);
  signed(k, f, northEnd, 0, 4.6, 9.4);
  for (const y of [1.1, 4.6]) {
    for (const o of [middle, low]) ribbonOf(k, f, o, 2, 0.4, 3.9, y, 1.8, 1.15);
  }
  ribbonOf(k, f, low, 0, 0.8, 3.6, 4.6, 1.6, 1.3);
  field(k, f, tall, 2, 0.5, 0.9, 2, 8, PANES, 0.1);
  // The covered walk along the street side and the small porches.
  block(k, f, wing(-24.4, -21.7, -38, 2.5), 3.05, 3.35, TRIM, TOP);
  for (let v = -36; v < 2; v += 5) k.beam(f, spot(-24.1, v, -0.5), spot(-24.1, v, 3.1), 0.18, '#6c6258');
  for (const v of [5.5, 24.5]) block(k, f, wing(-24.6, -21.7, v, v + 3.1), -1, 3.2, CREAM, TRIM);

  // The entrance: a low link, the clock on a raised white wall with its shaft, and a dark canopy on white posts.
  const lobby = wing(-4.8, 1.5, -8, 10.6), clock = wing(-4.8, -2.4, -18.5, -8), shaft = wing(-4.8, -2.2, -20.2, -18.5);
  for (const [o, top] of [[lobby, 9], [clock, 13.2], [shaft, 14.6]] as const) {
    block(k, f, o, -3, top, CREAM, TOP);
    parapet(k, f, o, top);
  }
  block(k, f, wing(-4.8, -1, -19, -6.5), 13.25, 13.6, CREAM, TRIM);
  ribbonOf(k, f, lobby, 1, 0.5, 18, 6, 1.7, 1.5);
  ribbonOf(k, f, lobby, 1, 0.5, 18, 0.2, 3, 1.5);
  for (let hour = 0; hour < 12; hour++) {
    const turn = (hour * Math.PI) / 6, s = 5.2 + Math.cos(turn) * 2, y = 9.6 + Math.sin(turn) * 2;
    field(k, f, clock, 1, s - 0.13, s + 0.13, y - 0.13, 0.26, TRIM, 0.12);
  }
  k.beam(f, spot(-2.22, -13.2, 9.6), spot(-2.22, -12, 10.7), 0.16, TRIM);
  k.beam(f, spot(-2.22, -13.2, 9.6), spot(-2.22, -14.5, 10.5), 0.13, TRIM);
  block(k, f, wing(1.5, 7.8, -7.4, 3), 4.3, 4.75, '#3f4a48', '#566462');
  for (const v of [-6.9, 2.5]) k.beam(f, spot(7.3, v, -0.5), spot(7.3, v, 4.4), 0.4, FASCIA);
  const annex = wing(1.5, 7.8, -13.7, -7.4);
  block(k, f, annex, -3, 6.4, CREAM, TOP);
  parapet(k, f, annex, 6.4);
  ribbonOf(k, f, annex, 1, 0.6, 5.7, 0.4, 2.6, 1.3);

  // The south wing: a band of dark glass over a band of red panels.
  const south = wing(-4.8, 37.8, 10.6, 31.4);
  block(k, f, south, -3, 8.6, CREAM, TOP);
  parapet(k, f, south, 8.6);
  ribbonOf(k, f, south, 2, 0.8, 41.8, 4.9, 1.9, 1.3);
  field(k, f, south, 2, 0.8, 41.8, 0.5, 2.9, '#8e3b3f', 0.07);
  for (let s = 1.4; s < 41; s += 2.1) field(k, f, south, 2, s, s + 1.2, 0.9, 2.2, PANES, 0.11);
  for (const y of [1, 4.8]) ribbonOf(k, f, south, 0, 6.5, 16, y, 1.7, 1.6);

  // The council hall block: glass along the ground, plain cream above, and a roof falling towards the west.
  const [U0, U1, V0, V1, H0, H1] = [11.6, 40.8, 4.1, 22.4, 10, 12.8];
  const hallBlock = wing(U0, U1, V0, V1), tops = [H0, H1, H1, H0];
  hallBlock.forEach(([x, z], i) => {
    const [px, pz] = hallBlock[(i + 1) % 4], high = tops[(i + 1) % 4];
    k.quad(CREAM, f(x, -3, z), f(px, -3, pz), f(px, high, pz), f(x, tops[i], z));
    k.beam(f, [x, tops[i] + 0.08, z], [px, high + 0.08, pz], 0.34, TRIM);
  });
  k.quad(TOP, f(...spot(U0, V0, H0)), f(...spot(U1, V0, H1)), f(...spot(U1, V1, H1)), f(...spot(U0, V1, H0)));
  ribbonOf(k, f, hallBlock, 0, 1, 28.2, 0.25, 3.2, 1.25);
  field(k, f, hallBlock, 0, 0, 29.2, 3.6, 0.3, FASCIA, 0.3);
  for (const s of [5, 8, 26]) field(k, f, hallBlock, 0, s, s + 0.9, 5, 0.9, PANES, 0.1);
  signed(k, f, hallBlock, 0, 16.5, 5);
  ribbonOf(k, f, hallBlock, 1, 1, 17, 0.25, 3.2, 1.3);
  ribbonOf(k, f, hallBlock, 1, 12.5, 15.5, 4.4, 6, 1);
  const stair = wing(11.6, 18, -3, 4.1);
  block(k, f, stair, -3, 7.4, CREAM, TOP);
  parapet(k, f, stair, 7.4);
  lid(k, f, wing(-4.6, 9, -40, -20), 0.06, '#8c8780');

  // The tall dark stone before the hall, and the two flagpoles of the square.
  for (const [u, v, r, h, tint] of [[23, -3.5, 2, 6.4, '#55575a'], [24.9, -2.8, 1.6, 4.3, '#696b6e'], [21.2, -2.6, 1.4, 3.3, '#4b4d50']] as const) {
    const [x, z] = hallway(u, v);
    k.pillar(f, x, -0.4, z, r, h * 0.7, tint, r * 0.55, 5);
    k.pillar(f, x + 0.25, h * 0.7 - 0.4, z - 0.15, r * 0.6, h * 0.3, tint, r * 0.12, 4);
  }
  for (const v of [-27, -24]) {
    k.beam(f, spot(8, v, -0.5), spot(8, v, 13), 0.16, '#eef0ee', 0.09);
  }
}

export const landmarks: readonly Landmark[] = [
  { name: 'Senterkirken Eiker', at: [1296.1, 746.1], base: 9.1, replaces: [496240198], reach: 22, build: church },
  { name: 'Hokksundhallen', at: [995.9, 508.3], base: 6.7, replaces: [1001723576], reach: 52, build: hall },
  { name: 'Øvre Eiker rådhus', at: [-61, -34.3], base: 8.5, replaces: [497848768], reach: 64, build: townHall },
];
