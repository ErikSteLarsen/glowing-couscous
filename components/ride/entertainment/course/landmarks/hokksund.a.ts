import type { Frame, Shapes } from '../kit';
import type { Landmark } from '../town-landmark';
import { around, band, clock, cross, dentils, hipped, opening, place, prism, span, taper, type Opening, type Spot, type Wall } from '../drammen-old-town-parts';

/** A flat coloured rectangle on a wall frame, from `a` to `b` along it. */
function sheet(k: Shapes, f: Frame, a: number, b: number, y: number, h: number, tint: string, out = 0.07, shade = 1) {
  k.quad(tint, f(a, y, out), f(b, y, out), f(b, y + h, out), f(a, y + h, out), shade);
}

// Haug kirke: whitewashed stone, a heavy medieval west tower under two dark roofs.
const LIME = '#f0eee7', TILE = '#3b3c40', IRON = '#2d3134', GOLD = '#c9a24a';
const tall: Opening = { w: 1.6, h: 4.5, arch: 'round', trim: '#d3d1c9', edge: 0.16, fill: '#3e4b54', bars: '#f4f2ea', grid: [3, 6], sill: '#d3d1c9' };
const little: Opening = { ...tall, w: 0.9, h: 1.7, grid: [1, 2] };

/** A gabled body with its ridge from west to east. */
function body(k: Shapes, f: Frame, from: number, to: number, v: number, width: number, eaves: number, ridge: number) {
  const x = (from + to) / 2, length = to - from;
  k.box(f, x, -3, v, length, eaves + 3, width, LIME);
  k.roof(f, x, eaves, v, length, ridge - eaves, width, TILE, LIME);
  for (const s of [-1, 1]) k.box(f, x, eaves - 0.3, v + (s * width) / 2, length + 0.1, 0.3, 0.3, '#dddbd3');
  k.box(f, x, -3, v, length + 0.24, 3.45, width + 0.24, '#b9b5ab');
}

function church(k: Shapes, g: Frame) {
  // x runs east along the nave, z to the south.
  const f = place(g, 0, 0, 0.112, 0.994);
  const mid = 0.45;
  body(k, f, -11.4, 14.6, mid, 15.4, 8, 12.4);
  body(k, f, 14.6, 21.9, mid, 9.6, 7, 10.1);
  body(k, f, 21.9, 25.9, 0.6, 6.4, 3.6, 5.6);
  for (const s of [-1, 1]) {
    const nave = place(f, 0, mid + s * 7.7, 0, s), chancel = place(f, 0, mid + s * 4.8, 0, s), vestry = place(f, 0, 0.6 + s * 3.2, 0, s);
    for (const u of [-8, -2.7, 2.7, 8.2]) opening(k, nave, s * u, 1.9, tall);
    opening(k, chancel, s * 18.4, 1.9, { ...tall, w: 1.6, h: 4.1 });
    opening(k, vestry, s * 23.9, 1.2, little);
    for (const u of [-0.1, 14.3]) k.beam(nave, [s * u, 0.4, 0.14], [s * u, 7.8, 0.14], 0.14, '#4a4d50');
    k.beam(chancel, [s * 21.6, 0.4, 0.14], [s * 21.6, 6.8, 0.14], 0.14, '#4a4d50');
  }
  opening(k, place(f, 25.9, 0.6, 1, 0), 0, 1.2, little);

  // The low porch on the north side of the tower.
  k.box(f, -16.5, -3, -6.4, 9.8, 6.3, 5.2, LIME);
  hipped(k, f, -16.5, 3.3, -6.4, 9.8, 5.2, 2.9, TILE, 0.35);
  const porch = place(f, -16.5, -9, 0, -1);
  for (const x of [-1.6, 1.6]) opening(k, porch, x, 1, { ...little, w: 0.75, h: 1.4 });
  opening(k, place(f, -21.4, -6.4, -1, 0), 0, 0.2, { w: 1.3, h: 2.5, arch: 'round', trim: '#d3d1c9', fill: '#41463c' });

  const t = place(f, -16.2, 1.2);
  taper(k, t, 0, -3, 0, 11, 11, 3.6, 11, 11, '#b9b5ab');
  taper(k, t, 0, 0.6, 0, 10.7, 10.7, 17.2, 10, 10, LIME);
  // The lower roof, the white wooden belfry and the flared cap.
  k.box(t, 0, 17.65, 0, 10.9, 0.3, 10.9, LIME);
  taper(k, t, 0, 17.95, 0, 11.3, 11.3, 1.25, 8, 8, TILE);
  k.box(t, 0, 19.1, 0, 7.7, 3.1, 7.7, LIME);
  k.box(t, 0, 22.1, 0, 8, 0.25, 8, LIME);
  taper(k, t, 0, 22.3, 0, 8.7, 8.7, 1, 5.4, 5.4, TILE);
  taper(k, t, 0, 23.3, 0, 5.4, 5.4, 1.5, 2.7, 2.7, TILE);
  taper(k, t, 0, 24.8, 0, 2.7, 2.7, 2.2, 0.2, 0.2, TILE);
  for (const [i, side] of around(t, 7.7, 7.7).entries()) {
    for (let x = -3.3; x <= 3.31; x += 0.55) sheet(k, side.f, x - 0.02, x + 0.02, 19.3, 2.8, '#d5d3cb');
    for (const x of [-1.4, 1.4]) sheet(k, side.f, x - 0.65, x + 0.65, 19.6, 1.9, '#dedcd4', 0.09);
    const face = place(side.f, 0, 1.33);
    for (const x of [-1.8, 1.8]) opening(k, face, x, 13.6, { w: 0.75, h: 1.55, arch: 'round', trim: '#d3d1c9', edge: 0.14, fill: '#454f56', bars: '#e8e6de', grid: [1, 3] });
    // The door faces west, away from the nave.
    if (i === 3) opening(k, place(side.f, 0, 1.62), 0, 0.5, { w: 2.1, h: 3.4, arch: 'round', trim: '#d3d1c9', edge: 0.3, fill: '#4a5143', bars: '#343a30', grid: [3, 0] });
  }
  k.beam(t, [0, 26.8, 0], [0, 30, 0], 0.14, IRON, 0.08);
  cross(k, t, 0, 27.3, 0, 1.1, IRON);
  k.ball(t, 0, 29.2, 0, 0.24, GOLD);
  k.poly(t, GOLD, [[-0.15, 30, 0], [0.7, 30.15, 0], [0.55, 30.6, 0], [0.15, 30.3, 0], [-0.3, 30.5, 0]]);
}

// Hokksund stasjon: red and yellow brick framed in white plaster, two storeys between low wings.
const PLASTER = '#f7f4ec', BRICK = '#dc925f', RED = '#b05343', SLATE = '#4a4e54', STONE = '#8a827b', WOOD = '#573238';
const bow: Opening = { w: 1.4, h: 2.65, arch: 'round', trim: PLASTER, edge: 0.32, fill: '#39434d', bars: WOOD, grid: [1, 1], sill: '#d8d3c8' };
const door: Opening = { ...bow, h: 3.3, sill: undefined, fill: WOOD, bars: '#3c2024' };

/** A brick field with its two red courses, in the plaster frame of the wall. */
function field(k: Shapes, f: Frame, a: number, b: number, y: number, h: number) {
  sheet(k, f, a, b, y, h, BRICK, 0.06);
  for (const up of [0.2, h * 0.4, h - 0.3]) sheet(k, f, a, b, y + up, 0.14, RED, 0.07);
}
/** A round-headed window on a brick field, with the white hood proud of it. */
function arched(k: Shapes, f: Frame, x: number, y: number, o: Opening) {
  const r = o.w / 2 + 0.28, spring = y + o.h - o.w / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 8, b = ((i + 1) * Math.PI) / 8;
    k.beam(f, [x + r * Math.cos(a), spring + r * Math.sin(a), 0.16], [x + r * Math.cos(b), spring + r * Math.sin(b), 0.16], 0.2, PLASTER);
  }
  for (const s of [-1, 1]) k.box(f, x + s * r, spring - 0.14, 0.14, 0.34, 0.18, 0.2, PLASTER);
  opening(k, f, x, y, { ...o, edge: 0.14 });
}
/** The toothed cornice under an eave. */
function cornice(k: Shapes, wall: Wall, y: number) {
  sheet(k, wall.f, -wall.width / 2, wall.width / 2, y - 0.85, 0.12, '#d9d4c8', 0.09);
  dentils(k, wall.f, wall.width, y - 0.55, '#dcd7cb', 0.5, 0.24);
  k.box(wall.f, 0, y - 0.28, 0.12, wall.width + 0.4, 0.32, 0.36, PLASTER);
}
function snowRail(k: Shapes, f: Frame, a: number, b: number, y: number, z: number) {
  k.beam(f, [a, y + 0.35, z], [b, y + 0.35, z], 0.06, IRON);
  for (let x = a; x <= b + 0.01; x += (b - a) / Math.round((b - a) / 0.8)) k.beam(f, [x, y, z], [x, y + 0.38, z], 0.05, IRON);
}

function station(k: Shapes, g: Frame) {
  // x runs south-east along the track, z out towards the platform; the street is at -z.
  const f = place(g, 0, 0, -0.838, 0.545);
  const front = 6.1, rear = -4.9;
  for (const s of [-1, 1]) {
    const cx = s * 12.6, w = 6.8, d = 11.3;
    k.box(f, cx, -3, -0.1, w, 8.4, d, PLASTER);
    k.box(f, cx, -3, -0.1, w + 0.2, 3.55, d + 0.2, STONE);
    const sides = around(f, w, d, cx, -0.1);
    for (const i of [0, 2, s < 0 ? 3 : 1]) {
      const wall = sides[i], half = wall.width / 2 - 0.65;
      field(k, wall.f, -half, half, 1, 3.45);
      cornice(k, wall, 5.45);
    }
    hipped(k, f, cx - s * 0.2, 5.5, -0.1, w + 0.3, d, 2.3, SLATE, 0.4);
    snowRail(k, f, cx - w / 2, cx + w / 2, 5.75, -0.1 + d / 2 + 0.2);
    snowRail(k, f, cx - w / 2, cx + w / 2, 5.75, -0.1 - d / 2 - 0.2);
    // Platform side: doors in the north-west wing, the café's windows in the other.
    const face = sides[0].f;
    for (const x of [-1.25, 1.25]) arched(k, face, x - s * 0.1, s < 0 ? 0.1 : 1.1, s < 0 ? { ...door, w: 1.35, h: 3.1 } : { ...bow, w: 1.35, h: 2.3 });
    // Street side: one window towards the north-west, a plain brick field towards the south-east.
    if (s < 0) arched(k, sides[2].f, 0.3, 1, { ...bow, w: 1.5 });
    else sheet(k, sides[2].f, -0.8, 0.8, 2.6, 1.1, '#f6f4ee', 0.12);
    const end = sides[s < 0 ? 3 : 1].f;
    for (const x of [-3.6, -1.2, 1.2, 3.6]) arched(k, end, x, 1, { ...bow, w: 1.2 });
    opening(k, sides[s < 0 ? 1 : 3].f, 0, 1, bow);
  }

  // The two storeys in the middle.
  const depth = front - rear, z = (front + rear) / 2;
  k.box(f, 0.07, -3, z, 18.4, 12.3, depth, PLASTER);
  k.box(f, 0.07, -3, z, 18.6, 3.55, depth + 0.2, STONE);
  hipped(k, f, 0.07, 9.35, z, 18.4, depth, 1.9, SLATE, 0.45, 3.2);
  const sides = around(f, 18.4, depth, 0.07, z), platform = sides[0].f;
  for (const i of [0, 1, 3]) cornice(k, sides[i], 9.35);
  snowRail(k, f, -8.6, -2.2, 9.65, front + 0.2);
  snowRail(k, f, 2.2, 8.7, 9.65, front + 0.2);
  for (const [a, b] of [[-8.6, -2.15], [-1.5, 1.5], [2.15, 8.6]]) field(k, platform, a, b, 4.7, 3.45);
  for (const x of [-6.55, -3.3, 0, 3.3, 6.55]) {
    if (x) arched(k, platform, x, 0.9, bow);
    else arched(k, platform, 0, 0.1, door);
    opening(k, platform, x, 4.9, { w: 1.2, h: 1.9, trim: PLASTER, edge: 0.14, fill: '#3c4650', bars: WOOD, grid: [1, 1], sill: '#ddd8cc', out: 0.04 });
    sheet(k, platform, x - 0.95, x + 0.95, 6.95, 0.95, PLASTER, 0.14);
    for (const s of [-1, 1]) k.box(platform, x + s * 0.9, 6.82, 0.18, 0.22, 0.16, 0.14, PLASTER);
  }
  sheet(k, platform, -9.2, 9.2, 4.3, 0.22, '#d9d4c8', 0.11);
  // Pilasters at the corners and either side of the middle bay.
  for (const x of [-8.95, -1.85, 1.85, 8.95]) {
    k.box(platform, x, 0.55, 0.12, 0.45, 8.3, 0.28, PLASTER);
    k.box(platform, x, 4.2, 0.2, 0.6, 0.35, 0.3, PLASTER);
  }
  // The balcony on its brackets, and the station clock.
  k.box(platform, 0, 4.35, 0.55, 3.7, 0.3, 1.1, PLASTER);
  for (const s of [-1, 1]) k.box(platform, s * 1.55, 3.55, 0.38, 0.45, 0.8, 0.65, '#6b4a3d');
  for (let x = -1.75; x <= 1.76; x += 0.35) k.beam(platform, [x, 4.65, 1.05], [x, 5.6, 1.05], 0.06, IRON);
  k.beam(platform, [-1.8, 5.6, 1.05], [1.8, 5.6, 1.05], 0.1, IRON);
  clock(k, place(platform, 0, 0.2), -4.93, 3.55, 0.36);
  // The middle gable with its three arched lights.
  const top = place(platform, 0, 0.3);
  k.box(top, 0, 8, -0.55, 3.5, 2.6, 1, PLASTER);
  k.roof(top, 0, 10.6, -0.9, 3.5, 1.9, 1.8, SLATE, PLASTER, 'z');
  k.poly(top, PLASTER, [[-1.75, 10.6, 0.02], [1.75, 10.6, 0.02], [0, 12.5, 0.02]]);
  for (const s of [-1, 1]) k.beam(top, [s * 1.95, 10.5, 0.12], [0, 12.65, 0.12], 0.24, PLASTER);
  sheet(k, top, -1.2, 1.2, 8.7, 2, BRICK, 0.06);
  k.poly(top, BRICK, [[-1.2, 10.7, 0.06], [1.2, 10.7, 0.06], [0, 11.55, 0.06]]);
  for (const [x, h] of [[-0.75, 1.7], [0, 2], [0.75, 1.7]]) opening(k, top, x, 8.8, { w: 0.55, h, arch: 'round', trim: RED, edge: 0.09, fill: '#353d47' });
  opening(k, top, 0, 10.95, { w: 0.55, h: 0.55, arch: 'round', trim: PLASTER, edge: 0.1, fill: RED });

  // Street side: two towers standing forward, three arches between them.
  const between = place(f, 0.1, rear, 0, -1);
  field(k, between, -3.4, 3.4, 4.7, 3.45);
  cornice(k, { f: between, width: 7.4 }, 9.35);
  for (const x of [-2.45, 0, 2.45]) {
    arched(k, between, x, x ? 0.9 : 0.1, x ? { ...bow, w: 1.45 } : door);
    sheet(k, between, x - 0.85, x + 0.85, 7.1, 0.3, PLASTER, 0.12);
    for (const u of x ? [-0.4, 0.4] : [-0.35, 0.35]) opening(k, between, x + u, 5, { w: x ? 0.5 : 0.65, h: 2, trim: PLASTER, edge: 0.14, fill: '#3c4650', bars: WOOD, grid: [0, 1] });
  }
  for (const [cx, entrance] of [[-6.4, true], [6.55, false]] as const) {
    k.box(f, cx, -3, -4.2, 5.45, 12.8, 4.7, PLASTER);
    k.box(f, cx, -3, -4.2, 5.65, 3.55, 4.9, STONE);
    hipped(k, f, cx, 9.85, -4.2, 5.45, 4.7, 1.8, SLATE, 0.4);
    const walls = around(f, 5.45, 4.7, cx, -4.2), face = walls[2].f;
    for (const i of [1, 2, 3]) cornice(k, walls[i], 9.85);
    for (const s of [-1, 1]) k.box(face, s * 2.4, 0.55, 0.12, 0.5, 8.45, 0.28, PLASTER);
    field(k, face, -1.75, 1.75, 4.6, 4.2);
    field(k, face, -1.75, 1.75, 1, 3.2);
    sheet(k, face, -2.7, 2.7, 4.25, 0.28, PLASTER, 0.13);
    if (entrance) {
      arched(k, face, 0, 0.6, { ...door, w: 1.2, h: 3 });
      arched(k, face, 0, 4.8, { ...bow, w: 1.7, h: 1.9 });
      for (const x of [-0.8, 0, 0.8]) arched(k, face, x, 7.2, { ...bow, w: 0.5, h: 0.95, sill: undefined, grid: [0, 0] });
      for (let i = 0; i < 3; i++) k.box(face, 0, -0.2 + i * 0.25, 1.1 - i * 0.35, 2.4, 0.3, 0.4, STONE);
    } else {
      arched(k, face, 0, 1, { ...bow, w: 1.5 });
      for (const x of [-0.5, 0.5]) arched(k, face, x, 5.1, { ...bow, w: 0.62, h: 2.7, grid: [0, 2] });
    }
  }
  for (const [x, cz, h] of [[-3.5, 0, 2.2], [3.2, -1.2, 2.6]]) {
    k.box(f, x, 10.2, cz, 0.8, h, 0.8, '#8d4b3a');
    k.box(f, x, 10.2 + h, cz, 1, 0.18, 1, IRON);
  }
}

// Eiker Senter: a low flat hall, white panels and red brick, with a curved dark canopy over the glass entrance.
const PANEL = '#dddcd7', CLAY = '#a14f3f', DEEP = '#86392f', FELT = '#777d80', STEEL = '#34383d', PANE = '#4a5f68';
const HALL: Spot[] = [[19.1, -79.2], [13.5, -77.8], [-7.5, -91.7], [-74.3, 8.6], [-23.8, 42.5], [0, 43], [26.2, 3.2], [59.7, -47], [38.8, -60.9], [37.4, -66.9]];
const GARDEN: Spot[] = [[0, 43], [26.2, 3.2], [58.8, 24.8], [32.3, 65.5]];
const SOUTH: Spot[] = [[-23.8, 42.5], [0, 43], [32.3, 65.5], [45.1, 74.3], [40.4, 81.5], [35.2, 77.7], [22, 97.5], [-20.8, 69]];

/** Upright seams between wall panels, or piers in brick. */
function seams(k: Shapes, f: Frame, a: number, b: number, y: number, h: number, step: number, tint: string, wide = 0.08) {
  for (let x = a + step; x < b - 0.1; x += step) sheet(k, f, x - wide / 2, x + wide / 2, y, h, tint, 0.14);
}
function brickwork(k: Shapes, f: Frame, a: number, b: number, h: number) {
  sheet(k, f, a, b, 0, h, CLAY, 0.08);
  for (const [y, t] of [[0, 0.5], [3.4, 0.7], [h - 0.25, 0.25]]) sheet(k, f, a, b, y, t, DEEP, 0.11);
  seams(k, f, a, b, 0.5, h - 0.75, 3.6, '#914436', 0.35);
}
function glazing(k: Shapes, f: Frame, width: number, h: number) {
  const half = width / 2;
  sheet(k, f, -half, half, 0, h, PANE, 0.08);
  sheet(k, f, -half, half, 0.1, 2.5, '#8d8a74', 0.1);
  sheet(k, f, -half, half, 2.7, 1.6, '#677a7e', 0.1);
  for (let x = -half; x <= half + 0.01; x += width / Math.max(1, Math.round(width / 1.5))) sheet(k, f, x - 0.05, x + 0.05, 0, h, STEEL, 0.15);
  for (const y of [0, 2.7, 4.3, h - 0.12]) sheet(k, f, -half, half, y, 0.12, STEEL, 0.17);
}

function centre(k: Shapes, g: Frame) {
  prism(k, g, HALL, -3, 7.5, PANEL, FELT);
  band(k, g, HALL, 7.3, 0.14, '#666b6e', 0.12);
  prism(k, g, GARDEN, -3, 4.4, '#cfd3ce', '#a9b4b6');
  prism(k, g, SOUTH, -3, 4.4, PANEL, FELT);

  // North-west, the long side: white panels at the corner, then red brick with doors.
  const long = span(g, [-7.5, -91.7], [-74.3, 8.6]), n = long.width / 2;
  seams(k, long.f, -n, -n + 24, 0, 7.3, 3, '#bdbcb7');
  brickwork(k, long.f, -n + 24, n, 5.6);
  seams(k, long.f, -n + 24, n, 5.6, 1.7, 6, '#bdbcb7');
  for (let x = -n + 29; x < n - 4; x += 9.6) {
    sheet(k, long.f, x, x + 2.2, 0, 2.5, STEEL, 0.16);
    for (const u of [3.6, 5.6]) sheet(k, long.f, x + u, x + u + 1.3, 1.3, 1.3, PANE, 0.16);
  }

  // South-west, towards the old car park: the brick wall with its board of shop plates.
  const back = span(g, [-74.3, 8.6], [-23.8, 42.5]), m = back.width / 2;
  brickwork(k, back.f, -m, m, 7.3);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) sheet(k, back.f, -m + 8 + i * 2.6, -m + 10.3 + i * 2.6, 1.5 + j * 0.9, 0.75, (i + j * 3) % 7 ? '#ecebe6' : '#c9cfd2', 0.2);
  for (const u of [-1.6, 0]) sheet(k, back.f, u, u + 1.5, 0, 2.6, '#8c2f2c', 0.17);
  for (let i = 0; i < 5; i++) sheet(k, back.f, 3 + i * 3.6, 3.6 + i * 3.6, 1.7, 0.6, '#3f6fa5', 0.17);
  const east = span(g, [26.2, 3.2], [59.7, -47]);
  brickwork(k, east.f, -east.width / 2, east.width / 2, 7.3);
  // The lower garden hall and the newer shop to the south, with glass at street level.
  for (const [a, b] of [[[32.3, 65.5], [58.8, 24.8]], [[58.8, 24.8], [26.2, 3.2]], [[-20.8, 69], [22, 97.5]], [[22, 97.5], [35.2, 77.7]], [[-23.8, 42.5], [-20.8, 69]]] as const) {
    const wall = span(g, a, b), w = wall.width - 3;
    glazing(k, wall.f, w, 3.2);
    sheet(k, wall.f, -w / 2, w / 2, 3.4, 0.7, a[0] > 30 || a[0] === -23.8 ? '#4f8a55' : '#b9bcb8', 0.14);
  }
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    k.beam(g, [26.2 * t, 4.48, 43 - 39.8 * t], [32.3 + 26.5 * t, 4.48, 65.5 - 40.7 * t], 0.22, '#e3e8e6');
  }

  // The glass pyramid over the middle of the old hall, and plant on the roof.
  const peak = place(g, -9.9, 29, -0.557, 0.83);
  k.box(peak, 0, 7.4, 0, 13.4, 0.35, 13.4, '#d5d8d8');
  taper(k, peak, 0, 7.7, 0, 13, 13, 3.1, 0.2, 0.2, '#dfe7ea');
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]]) k.beam(peak, [a * 6.5, 7.75, b * 6.5], [0, 10.85, 0], 0.16, '#8f999e');
  for (const [x, z] of [[-40, 0], [-22, -28], [-30, -12], [2, -52], [24, -44], [-52, 8], [6, -12]]) k.box(place(g, x, z, -0.557, 0.83), 0, 7.5, 0, 3.2, 0.9, 2, '#b4b9ba');

  // North-east, the front: `s` metres from the north corner.
  const face = span(g, [59.7, -47], [-7.5, -91.7]), half = face.width / 2, at = (s: number) => half - s;
  seams(k, face.f, at(24), at(0), 0, 7.3, 3, '#bdbcb7');
  seams(k, face.f, at(face.width), at(56), 0, 7.3, 3, '#bdbcb7');
  brickwork(k, face.f, at(72), at(58), 5.6);
  for (const s of [5, 11, 62, 68]) sheet(k, face.f, at(s) - 0.7, at(s) + 0.7, 0, 2.4, STEEL, 0.17);
  // The dark board of shop names beside the entrance, left blank.
  sheet(k, face.f, at(21), at(17.5), 2.4, 4.4, '#2b2f33', 0.2);
  for (let i = 0; i < 4; i++) sheet(k, face.f, at(20.4), at(18.1), 2.9 + i, 0.45, '#e8e8e4', 0.27);

  // The entrance stands 4 m forward of the wall under the canopy. Here z points out from the wall.
  const way = place(g, 25.8, -69.5, 0.554, -0.833);
  const glass: ReadonlyArray<readonly [number, number]> = [[15, 0.1], [11, 4.3], [-11, 4.3], [-15, 0.1]];
  for (let i = 0; i + 1 < glass.length; i++) {
    const [ax, az] = glass[i + 1], [bx, bz] = glass[i];
    const wall = span(way, [ax, az], [bx, bz]);
    glazing(k, wall.f, wall.width, 6.8);
  }
  sheet(k, place(way, 0, 4.3), -2.2, 2.2, 0, 2.6, '#1f282d', 0.19);
  for (const x of [-2.2, -0.75, 0.75, 2.2]) sheet(k, place(way, 0, 4.3), x - 0.06, x + 0.06, 0, 2.6, '#c2c8ca', 0.21);

  const lip = (x: number) => 1 + 9.2 * (1 - (x / 19.5) ** 2);
  const parts = 40;
  for (let i = 0; i < parts; i++) {
    const a = -18 + (36 * i) / parts, b = -18 + (36 * (i + 1)) / parts, c = (a + b) / 2;
    const p = (x: number, y: number, z: number) => way(x, y, z);
    k.quad('#42464b', p(a, 6.75, 0), p(b, 6.75, 0), p(b, 6.75, lip(b)), p(a, 6.75, lip(a)), 0.7);
    k.quad('#565b61', p(a, 7.95, 0), p(b, 7.95, 0), p(b, 7.95, lip(b)), p(a, 7.95, lip(a)));
    // Standing seams give the fascia its ridged metal.
    k.quad('#50555b', p(a, 6.7, lip(a)), p(c, 6.7, lip(c) + 0.18), p(c, 7.95, lip(c) + 0.18), p(a, 7.95, lip(a)));
    k.quad('#3a3e43', p(c, 6.7, lip(c) + 0.18), p(b, 6.7, lip(b)), p(b, 7.95, lip(b)), p(c, 7.95, lip(c) + 0.18));
  }
  for (const s of [-1, 1]) k.quad(STEEL, way(s * 18, 6.7, 0), way(s * 18, 6.7, lip(18)), way(s * 18, 7.95, lip(18)), way(s * 18, 7.95, 0));
  // Forked steel columns that carry the roof.
  for (const x of [-13.5, -5, 4, 12.5]) {
    const z = x > -11 && x < 11 ? 5 : 3.4;
    for (const s of [-1, 1]) {
      k.beam(way, [x + s * 0.3, -0.3, z], [x + s * 0.5, 4.6, z], 0.36, STEEL);
      k.beam(way, [x + s * 0.5, 4.5, z], [x + s * 2.6, 6.75, lip(x + s * 2.6) - 1], 0.3, STEEL);
    }
  }
}

export const landmarks: readonly Landmark[] = [
  { name: 'Haug kirke', at: [-317.3, 664.4], base: 17.5, replaces: [375913253], reach: 27, build: church },
  { name: 'Hokksund stasjon', at: [35.2, 405.9], base: 8.9, replaces: [299685531], reach: 20, build: station },
  { name: 'Eiker Senter', at: [-417.6, 1049.6], base: 9.5, replaces: [236883360], reach: 101, build: centre },
];
