import { Vector3 } from 'three';
import { tree } from './flora';
import type { Frame, Kit, Point, Shapes } from './kit';
import type { TreeKind } from './land';

/** Building tools shared by the places in the second half of World Tour. */
export type Place = ReturnType<Kit['ground']>;
type Corner = readonly [number, number, number];
/** A place on a wall: metres sideways, up, and out from the surface. */
export type Wall = (sideways: number, up: number, out?: number) => Point;

export const pick = <V,>(k: Kit, list: readonly V[]) => list[Math.floor(k.random() * list.length)];

/**
 * A frame exactly `x` metres to the side of the road, `up` metres above it. Unlike the ground,
 * which runs due east, this stays square to the road in every bend.
 */
export function beside(k: Kit, along: number, x: number, turn = 0, up = 0): Place {
  const { yaw } = k.road(along, turn);
  const side = x < 0 ? -1 : 1, base = k.along(along, x, up);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const frame = (u: number, y: number, z: number) => new Vector3(base.x + u * side * c + z * s, base.y + y, base.z - u * side * s + z * c);
  return Object.assign(frame, { base, yaw, side });
}
/** Like `beside`, standing on the ground there. */
export function stand(k: Kit, along: number, x: number, turn = 0, up = 0): Place {
  const target = k.along(along, x, 0), slant = Math.cos(k.road(along).yaw), side = Math.sign(x);
  let row = along;
  for (let i = 0; i < 8; i++) row += (k.along(row, side * 6.5, 0).z - target.z) / slant;
  const across = side * 6.5 + target.x - k.along(row, side * 6.5, 0).x;
  const height = Math.abs(x) <= 6.5 ? k.ground(along, x).base.y : k.ground(row, side * Math.max(0.1, side * across)).base.y;
  return beside(k, along, x, turn, height - target.y + up);
}
/** Like `beside`, on the water. */
export function floating(k: Kit, along: number, x: number, turn = 0, up = 0): Place {
  return beside(k, along, x, turn, k.afloat(along, x).base.y - k.along(along, x, 0).y + up);
}

/** A frame moved, turned and scaled inside another. */
export function shift(f: Frame, x: number, y: number, z: number, turn = 0, scale = 1): Frame {
  const c = Math.cos(turn) * scale, s = Math.sin(turn) * scale;
  return (u, up, v) => f(x + u * c - v * s, y + up * scale, z + u * s + v * c);
}

const world: Frame = (x, y, z) => new Vector3(x, y, z);
export const link = (k: Shapes, a: Point, b: Point, thick: number, tint: string) => k.beam(world, [a.x, a.y, a.z], [b.x, b.y, b.z], thick, tint);

/** The same frame with other proportions: `wide` along x and `tall` up. */
export const stretch = (f: Frame, wide: number, tall: number): Frame => (x, y, z) => f(x * wide, y * tall, z);

/** The wall of a box towards the road, and the end the approaching rider sees. */
export const roadWall = (f: Frame, x: number, z = 0): Wall => (u, y, out = 0) => f(x - out, y, z + u);
export const endWall = (f: Frame, z: number, x = 0): Wall => (u, y, out = 0) => f(x + u, y, z + out);

export function panel(k: Shapes, wall: Wall, u: number, y: number, w: number, h: number, tint: string, out = 0.05, shade = 1) {
  k.quad(tint, wall(u - w / 2, y, out), wall(u + w / 2, y, out), wall(u + w / 2, y + h, out), wall(u - w / 2, y + h, out), shade);
}
/** An opening with a round or pointed head. `h` is up to the top of the arch. */
export function archPanel(k: Shapes, wall: Wall, u: number, y: number, w: number, h: number, tint: string, out = 0.05, pointed = false) {
  const spring = y + h - (pointed ? w * 0.85 : w / 2);
  const rim = [wall(u - w / 2, y, out), wall(u + w / 2, y, out)];
  for (let i = 0; i <= 8; i++) {
    const t = i / 4 - 1;
    const height = pointed ? 0.85 * w * (1 - Math.abs(t) ** 1.7) : (w / 2) * Math.sqrt(1 - t * t);
    rim.push(wall(u - (t * w) / 2, spring + height, out));
  }
  for (let i = 2; i < rim.length; i++) k.face(tint, 1, rim[0], rim[i - 1], rim[i]);
}

export type Glazing = { frame?: string; glass?: string; lit?: string; bars?: boolean; arched?: boolean; pointed?: boolean };
/** A framed window with a sill and glazing bars. Lit ones glow. */
export function sash(k: Shapes, wall: Wall, u: number, y: number, w: number, h: number, glowing: boolean, { frame = '#efe6d6', glass = '#3c5468', lit = '#ffc36b', bars = true, arched, pointed }: Glazing = {}) {
  const shape = arched || pointed
    ? (tint: string, grow: number, out: number) => archPanel(k, wall, u, y - grow, w + grow * 2, h + grow * 2, tint, out, pointed)
    : (tint: string, grow: number, out: number) => panel(k, wall, u, y - grow, w + grow * 2, h + grow * 2, tint, out);
  shape(frame, 0.14, 0.05);
  if (glowing) k.glow(() => shape(lit, 0, 0.09));
  else shape(glass, 0, 0.09);
  if (bars) {
    panel(k, wall, u, y, 0.07, h * 0.97, frame, 0.12);
    panel(k, wall, u, y + h * 0.55, w, 0.07, frame, 0.12);
  }
  const [a, b, c, d] = [wall(u - w / 2 - 0.22, y - 0.16, 0.05), wall(u + w / 2 + 0.22, y - 0.16, 0.05), wall(u + w / 2 + 0.22, y - 0.16, 0.24), wall(u - w / 2 - 0.22, y - 0.16, 0.24)];
  k.quad(frame, a, b, c, d, 0.9);
}
/** Rows of windows over a stretch of wall. */
export function windows(k: Kit, wall: Wall, o: { width: number; from: number; floors: number; storey: number; bays: number; w?: number; h?: number; lit?: number } & { style?: Glazing }) {
  const { width, from, floors, storey, bays, w = 1.05, h = storey * 0.56, lit = 0.3, style } = o;
  for (let floor = 0; floor < floors; floor++)
    for (let bay = 0; bay < bays; bay++) sash(k, wall, ((bay + 0.5) / bays - 0.5) * width, from + floor * storey + storey * 0.24, w, h, k.random() < lit, style);
}

export type TownHouse = {
  /** Metres along the road, and back from it. */
  width: number; depth?: number; floors: number; storey?: number; bays?: number;
  wall: string; trim?: string; base?: string; roof?: string;
  top?: 'eaves' | 'gable' | 'stepped' | 'parapet' | 'mansard' | 'hip';
  ground?: 'shop' | 'door' | 'arches';
  accent?: string; lit?: number; style?: Glazing; dormers?: boolean; chimney?: boolean;
};
/**
 * An ordinary street house with its front at x = 0. It has windows towards the road
 * and on the end wall that the approaching rider sees.
 */
export function townHouse(k: Kit, f: Frame, o: TownHouse) {
  const { width, depth = 9, floors, storey = 3, wall, trim = '#efe6d6', base = '#6f6764', roof = '#8d4b3d', top = 'eaves', ground = 'door', accent = '#2f5148', lit = 0.33, style, dormers = top === 'eaves', chimney = true } = o;
  const bays = o.bays ?? Math.max(2, Math.round(width / 2.2));
  const first = 3.4, h = first + (floors - 1) * storey, half = width / 2;
  const front = roadWall(f, 0), end = endWall(f, half, depth / 2);
  k.box(f, depth / 2, -3, 0, depth, 3.5, width, base);
  k.box(f, depth / 2, 0.5, 0, depth, h - 0.5, width, wall);
  windows(k, front, { width: width * 0.94, from: first, floors: floors - 1, storey, bays, lit, style });
  windows(k, end, { width: depth * 0.8, from: first, floors: floors - 1, storey, bays: Math.max(2, Math.round(depth / 3)), lit: lit * 0.6, style });
  k.box(f, -0.08, first - 0.15, 0, 0.3, 0.22, width, trim, 0.94);
  if (ground === 'shop') shopFront(k, f, width, accent, trim);
  else {
    const door = (bays >> 1) % bays;
    for (let bay = 0; bay < bays; bay++) {
      const u = ((bay + 0.5) / bays - 0.5) * width * 0.94;
      if (bay === door || ground === 'arches') {
        archPanel(k, front, u, 0.1, 1.5, 2.8, trim, 0.05);
        archPanel(k, front, u, 0.1, 1.15, 2.6, bay === door ? accent : '#38434e', 0.1);
        if (bay === door) k.box(f, -0.45, -0.3, u, 0.9, 0.45, 1.8, base, 1.15);
      } else sash(k, front, u, 0.95, 1.05, 1.65, k.random() < lit, style);
    }
  }
  houseTop(k, f, { width, depth, h, wall, trim, roof, top, dormers, chimney, lit });
}
function shopFront(k: Kit, f: Frame, width: number, accent: string, trim: string) {
  const front = roadWall(f, 0);
  panel(k, front, 0, 0.1, width * 0.94, 2.95, accent, 0.06);
  const door = width * (k.random() < 0.5 ? -0.28 : 0.28), shown = -Math.sign(door);
  k.glow(() => {
    panel(k, front, shown * width * 0.14, 0.75, width * 0.52, 1.65, '#ffcf83', 0.12);
    panel(k, front, door, 0.75, 0.85, 1.6, '#f3b25f', 0.12);
  });
  for (let i = 0; i <= 3; i++) panel(k, front, shown * width * 0.14 + (i / 3 - 0.5) * width * 0.52, 0.7, 0.1, 1.75, accent, 0.15, 0.85);
  // Goods along the foot of the display window.
  for (let i = 0; i < 6; i++) panel(k, front, shown * width * 0.14 + (i / 6 - 0.42) * width * 0.5, 0.78, width * 0.05, 0.3 + (i % 3) * 0.16, ['#8a4a35', '#c98a4b', '#5b4a45'][i % 3], 0.14);
  const edge = (z: number, out: number, y: number) => f(-out, y, z);
  const strips = Math.round(width / 0.8);
  for (let i = 0; i < strips; i++) {
    const [a, b] = [i, i + 1].map((n) => (n / strips - 0.5) * width * 0.92), tint = i % 2 ? trim : accent;
    k.quad(tint, edge(a, 0.1, 3), edge(b, 0.1, 3), edge(b, 1.3, 2.5), edge(a, 1.3, 2.5), 1.08);
    k.quad(tint, edge(a, 1.3, 2.5), edge(b, 1.3, 2.5), edge(b, 1.3, 2.25), edge(a, 1.3, 2.25), 0.92);
  }
}
function houseTop(k: Kit, f: Frame, o: { width: number; depth: number; h: number; wall: string; trim: string; roof: string; top: NonNullable<TownHouse['top']>; dormers: boolean; chimney: boolean; lit: number }) {
  const { width, depth, h, wall, trim, roof, top, dormers, chimney, lit } = o, half = width / 2;
  const cornice = () => {
    k.box(f, depth / 2, h, 0, depth + 0.5, 0.25, width + 0.1, trim, 0.95);
    k.box(f, depth / 2, h + 0.25, 0, depth + 0.8, 0.2, width + 0.2, trim);
  };
  let ridge = h;
  if (top === 'parapet') {
    cornice();
    k.box(f, 0.05, h + 0.45, 0, 0.3, 0.8, width, wall);
    k.box(f, 0.05, h + 1.25, 0, 0.45, 0.14, width, trim);
    k.box(f, depth * 0.6, h + 0.45, width * 0.15, 2.4, 1.6, 2.6, trim, 0.72);
  } else if (top === 'gable' || top === 'stepped') {
    const rise = width * 0.75;
    ridge = h + rise;
    k.roof(f, depth / 2, h, 0, depth + 0.3, rise, width, roof, wall, 'x');
    const front = roadWall(f, 0);
    if (top === 'stepped') {
      const steps = 5;
      for (let i = 0; i < steps; i++) {
        const w = width * (1 - i / steps), y = h + (i * rise) / steps;
        k.box(f, 0.05, y, 0, 0.45, rise / steps + 0.25, w, wall);
        for (const side of [-1, 1]) k.box(f, 0.05, y + rise / steps + 0.2, (side * (w - width / steps / 2)) / 2, 0.6, 0.14, width / steps / 2 + 0.12, trim);
      }
    }
    sash(k, front, 0, h + rise * 0.18, 1.1, 1.5, k.random() < lit, {});
  } else if (top === 'mansard') {
    cornice();
    const y = h + 0.45, rise = 2.7;
    const ring = (inset: number, up: number) => [f(-0.1 + inset, up, -half + inset * 0.5), f(-0.1 + inset, up, half - inset * 0.5), f(depth - inset, up, half - inset * 0.5), f(depth - inset, up, -half + inset * 0.5)];
    const [low, high] = [ring(0, y), ring(1.1, y + rise)];
    for (let i = 0; i < 4; i++) k.quad(roof, low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i], i % 2 ? 0.9 : 1);
    k.quad(roof, high[0], high[1], high[2], high[3], 1.1);
    ridge = y + rise;
  } else {
    cornice();
    const rise = depth * 0.42, y = h + 0.45, inset = top === 'hip' ? half * 0.55 : 0;
    ridge = y + rise;
    const eaves = [f(-0.45, y, -half), f(-0.45, y, half), f(depth + 0.45, y, half), f(depth + 0.45, y, -half)];
    const [a, b] = [f(depth / 2, ridge, -half + inset), f(depth / 2, ridge, half - inset)];
    k.quad(roof, eaves[0], eaves[1], b, a, 1.04);
    k.quad(roof, eaves[2], eaves[3], a, b, 0.9);
    const gable = top === 'hip' ? roof : wall;
    k.face(gable, 0.95, eaves[1], eaves[2], b);
    k.face(gable, 0.95, eaves[3], eaves[0], a);
  }
  if (dormers) {
    const count = Math.max(1, Math.round(width / 3.4));
    for (let i = 0; i < count; i++) {
      const z = ((i + 0.5) / count - 0.5) * width * 0.9;
      k.box(f, 1.35, h + 0.6, z, 2, 1.55, 1.35, trim, 0.96);
      k.roof(f, 1.35, h + 2.15, z, 2.2, 0.6, 1.5, roof, trim, 'x');
      sash(k, roadWall(f, 0.35, z), 0, h + 0.85, 0.8, 1.05, k.random() < lit, {});
    }
  }
  if (chimney) {
    k.box(f, depth * 0.55, ridge - 1.4, half - 0.6, 0.9, 2.6, 0.8, '#7d5548');
    for (const u of [-0.2, 0.2]) k.pillar(f, depth * 0.55 + u, ridge + 1.2, half - 0.6, 0.13, 0.45, '#b06a4a', 0.11, 5);
  }
}

/** Joins houses into an unbroken street that follows the road. */
export function terrace(k: Kit, o: { from: number; to: number; x: number; styles: ReadonlyArray<Omit<TownHouse, 'width' | 'floors'>>; width: readonly [number, number]; floors: readonly [number, number]; up?: number; grounded?: boolean }) {
  const { from, to, x, styles, width, floors, up = 0.1, grounded } = o;
  for (let d = from, i = 0; d < to - width[0] * 0.6; i++) {
    const w = Math.min(width[0] + k.random() * (width[1] - width[0]), Math.max(width[0], to - d));
    const middle = d + w / 2;
    const f = grounded ? stand(k, middle, x, 0, up) : beside(k, middle, x, 0, up);
    townHouse(k, f, { ...styles[i % styles.length], width: w + 0.15, floors: floors[0] + Math.floor(k.random() * (floors[1] - floors[0] + 1)) });
    d += w;
  }
}

/** A level surface that follows the road, with an optional wall down from its outer edge. */
export function paving(k: Kit, o: { from: number; to: number; near?: number; far: number; side: 1 | -1; up?: number; tints: readonly [string, string]; edge?: string; drop?: number; joints?: number }) {
  const { from, to, near = 3.62, far, side, up = 0.1, tints, edge, drop = 6, joints = 2 } = o;
  const step = 2.5, lanes = Math.max(1, Math.round((far - near) / 2.2));
  const point = (d: number, x: number, y: number) => k.along(d, side * x, y);
  // Both ends are closed down into the ground, so no slab stops in the air.
  for (const d of [from, to]) k.quad(tints[1], point(d, near, up), point(d, far, up), point(d, far, edge ? up - drop : -1.1), point(d, near, edge ? up - drop : -1.1), 0.8);
  for (let d = from, row = 0; d < to - 0.01; d += step, row++) {
    const next = Math.min(to, d + step);
    for (let lane = 0; lane < lanes; lane++) {
      const [a, b] = [lane, lane + 1].map((n) => near + ((far - near) * n) / lanes);
      k.quad(tints[(row + lane) % joints ? 0 : 1], point(d, a, up), point(d, b, up), point(next, b, up), point(next, a, up), 0.97 + 0.05 * k.random());
    }
    k.quad(tints[1], point(d, near, up), point(next, near, up), point(next, near, -0.2), point(d, near, -0.2), 0.85);
    if (!edge) continue;
    // Coping stone, then courses of masonry down into the water.
    const cap = (x: number, y: number) => [point(d, x, y), point(next, x, y)] as const;
    const [a, b] = cap(far - 0.55, up + 0.16), [c, e] = cap(far + 0.15, up + 0.16);
    k.quad(edge, a, b, e, c, 1.12);
    k.quad(edge, a, b, cap(far - 0.55, up)[1], cap(far - 0.55, up)[0], 0.95);
    for (let course = 0; course < 4; course++) {
      const [high, low] = [course, course + 1].map((n) => up + 0.16 - (drop * n) / 4);
      const [p, q] = cap(far + (course ? 0 : 0.15), high), [r, s] = cap(far, low);
      k.quad(edge, p, q, s, r, 0.9 - 0.09 * course + ((row + course) % 2) * 0.05);
    }
  }
}

/** Posts with rails between them, following the road. */
export function railing(k: Kit, o: { from: number; to: number; x: number; up?: number; h?: number; step?: number; tint: string; rails?: number; lattice?: boolean; thick?: number }) {
  const { from, to, x, up = 0.1, h = 0.8, step = 3, tint, rails = 2, lattice, thick = 0.09 } = o;
  for (let d = from; d <= to + 0.01; d += step) {
    link(k, k.along(d, x, up), k.along(d, x, up + h), thick * 1.3, tint);
    if (d + step > to + 0.01) break;
    for (let i = 1; i <= rails; i++) link(k, k.along(d, x, up + (h * i) / rails), k.along(d + step, x, up + (h * i) / rails), thick, tint);
    if (!lattice) continue;
    link(k, k.along(d, x, up + 0.05), k.along(d + step, x, up + h), thick * 0.7, tint);
    link(k, k.along(d, x, up + h), k.along(d + step, x, up + 0.05), thick * 0.7, tint);
  }
}

export function bollard(k: Shapes, f: Frame, tint = '#2b3640') {
  k.pillar(f, 0, -0.3, 0, 0.2, 0.95, tint, 0.15, 7);
  k.ball(f, 0, 0.72, 0, 0.22, tint, 0.14, 7, 3);
}
/** A cast-iron street lamp with one or three lanterns. */
export function streetLamp(k: Shapes, f: Frame, o: { h?: number; tint?: string; light?: string; heads?: 1 | 3 } = {}) {
  const { h = 4.6, tint = '#26333b', light = '#ffd89a', heads = 1 } = o;
  k.pillar(f, 0, -0.4, 0, 0.26, 0.9, tint, 0.2, 7);
  k.pillar(f, 0, 0.5, 0, 0.1, h - 0.5, tint, 0.07, 6);
  k.pillar(f, 0, h * 0.45, 0, 0.14, 0.12, tint, 0.14, 6);
  const places = heads === 1 ? [0] : [-0.65, 0, 0.65];
  if (heads === 3) k.beam(f, [0, h - 0.15, -0.65], [0, h - 0.15, 0.65], 0.08, tint);
  for (const z of places) {
    const y = h + (z ? -0.05 : heads === 3 ? 0.35 : 0);
    k.pillar(f, 0, y - 0.1, z, 0.1, 0.12, tint, 0.2, 6);
    k.glow(() => k.pillar(f, 0, y, z, 0.17, 0.42, light, 0.25, 6));
    k.pillar(f, 0, y + 0.42, z, 0.3, 0.26, tint, 0.04, 6);
  }
}
export function bench(k: Shapes, f: Frame, wood = '#8a5a3c', iron = '#2c353c') {
  for (const z of [-0.75, 0.75]) {
    k.box(f, 0, -0.2, z, 0.5, 0.65, 0.09, iron);
    k.beam(f, [0.25, 0.4, z], [0.36, 0.95, z], 0.08, iron);
  }
  for (const x of [-0.18, 0.02, 0.2]) k.box(f, x, 0.45, 0, 0.15, 0.06, 1.9, wood);
  for (const y of [0.62, 0.8]) k.box(f, 0.32, y, 0, 0.06, 0.13, 1.9, wood, 1.08);
}
export function planter(k: Kit, f: Frame, tint: string, leaves: readonly string[], size = 1) {
  k.pillar(f, 0, -0.2, 0, 0.36 * size, 0.85 * size, tint, 0.5 * size, 8);
  k.pillar(f, 0, 0.6 * size, 0, 0.55 * size, 0.1 * size, tint, 0.55 * size, 8);
  k.ball(f, 0, 1.05 * size, 0, 0.55 * size, pick(k, leaves), 0.5 * size, 7, 4);
  for (let i = 0; i < 4; i++) k.ball(f, (k.random() - 0.5) * size, (1 + k.random() * 0.4) * size, (k.random() - 0.5) * size, 0.2 * size, pick(k, leaves), 0.2 * size, 5, 3);
}
export function cafeTable(k: Shapes, f: Frame, seat = '#a5683f', top = '#f0e6d2') {
  k.pillar(f, 0, 0, 0, 0.05, 0.72, '#30383d', 0.05, 5);
  k.pillar(f, 0, 0.72, 0, 0.42, 0.05, top, 0.42, 9);
  for (const z of [-0.8, 0.8]) {
    for (const u of [-0.17, 0.17]) for (const v of [-0.17, 0.17]) k.beam(f, [u, 0, z + v], [u, 0.45, z + v], 0.04, '#30383d');
    k.box(f, 0, 0.45, z, 0.42, 0.05, 0.42, seat);
    k.box(f, 0, 0.62, z + Math.sign(z) * 0.2, 0.4, 0.32, 0.05, seat, 0.9);
  }
}
/** A square canvas parasol on a stout pole. */
export function parasol(k: Shapes, f: Frame, tint: string, size = 1.5) {
  k.pillar(f, 0, 0, 0, 0.05, 2.7, '#8a6a4c', 0.04, 5);
  k.box(f, 0, -0.1, 0, 0.6, 0.18, 0.6, '#5b5f60');
  const rim = [[-size, -size], [size, -size], [size, size], [-size, size]];
  for (const [i, [x, z]] of rim.entries()) {
    const [u, v] = rim[(i + 1) % 4];
    k.poly(f, tint, [[x, 2.25, z], [u, 2.25, v], [0, 3, 0]], i % 2 ? 0.92 : 1.05);
    k.poly(f, tint, [[x, 2.25, z], [u, 2.25, v], [u, 2.02, v], [x, 2.02, z]], 0.88);
  }
}
/** Someone going about their day: a coat, legs mid-stride and hair. */
export function passerby(k: Kit, f: Frame, coat = pick(k, ['#30465a', '#7d3f35', '#c49a5a', '#4b5a4c', '#e2d6c2', '#6a4a5c'])) {
  const skin = pick(k, ['#e0a37e', '#f1c7a4', '#8d5a3f', '#c58a62']);
  for (const [z, stride] of [[-0.09, 0.2], [0.09, -0.2]]) k.beam(f, [stride * 0.4, 0, z + stride], [0, 0.85, z], 0.14, '#28303c');
  k.pillar(f, 0, 0.7, 0, 0.27, 0.8, coat, 0.2, 7);
  for (const side of [-1, 1]) k.beam(f, [0, 1.4, side * 0.22], [side * 0.12, 0.82, side * 0.28], 0.1, coat);
  k.ball(f, 0, 1.65, 0, 0.13, skin, 0.16, 6, 4);
  k.ball(f, 0.03, 1.71, 0.02, 0.14, pick(k, ['#3a2a28', '#c98d42', '#1f1c22', '#8a4a2c', '#b9b2a8']), 0.13, 6, 3);
}
export function bicycle(k: Shapes, f: Frame, tint: string) {
  const dark = '#20282e';
  for (const z of [-0.52, 0.52]) for (let i = 0; i < 9; i++) {
    const rim = (n: number): Corner => [0, 0.36 + Math.sin((n * 2 * Math.PI) / 9) * 0.34, z + Math.cos((n * 2 * Math.PI) / 9) * 0.34];
    k.beam(f, rim(i), rim(i + 1), 0.045, dark);
  }
  const joints: Record<string, Corner> = { seat: [0, 0.92, 0.2], crank: [0, 0.36, 0.05], head: [0, 0.88, -0.36], rear: [0, 0.36, 0.52], front: [0, 0.36, -0.52] };
  for (const [a, b] of [['seat', 'crank'], ['crank', 'head'], ['head', 'seat'], ['rear', 'seat'], ['rear', 'crank'], ['head', 'front']]) k.beam(f, joints[a], joints[b], 0.06, tint);
  k.box(f, 0, 0.94, 0.22, 0.13, 0.07, 0.27, dark);
  k.beam(f, [-0.25, 1, -0.38], [0.25, 1, -0.38], 0.05, dark);
}

export function plant(k: Kit, along: number, x: number, kind: TreeKind, h: number, up?: number) {
  const f = up === undefined ? stand(k, along, x) : beside(k, along, x, 0, up);
  tree(k.face, f.base.clone(), kind, h, Math.max(16, Math.abs(x)), k.random());
}

/** The sides, deck and rim of a hull along z, bow towards -z. */
export function hull(k: Shapes, f: Frame, o: { length: number; width: number; h: number; tint: string; deck?: string; rim?: string; belt?: string; doubleEnded?: boolean }) {
  const { length, width, h, tint, deck = '#a97b52', rim = '#efe3cb', belt, doubleEnded } = o;
  const stern: Corner[] = doubleEnded ? [[0.5, 0.05, 0.22], [0.42, 0.55, 0.08], [0.25, 1, 0]] : [[0.5, 0.66, 0.1], [0.4, 0.86, 0.04], [0.2, 1, 0]];
  const ribs = [...stern, [-0.12, 1, 0], [-0.32, 0.74, 0.1], [-0.43, 0.38, 0.22], [-0.5, 0.03, 0.34]].map(([z, w, lift]) => ({ z: z * length, w: (w * width) / 2, top: h * (1 + lift) }));
  for (let i = 1; i < ribs.length; i++) {
    const [a, b] = [ribs[i - 1], ribs[i]];
    for (const v of [-1, 1]) {
      const strake = (from: number, to: number, out: number, color: string) =>
        k.poly(f, color, [[v * a.w * out, a.top * from, a.z], [v * b.w * out, b.top * from, b.z], [v * b.w * out, b.top * to, b.z], [v * a.w * out, a.top * to, a.z]], v < 0 ? 1 : 0.9);
      k.poly(f, tint, [[v * a.w, a.top, a.z], [v * b.w, b.top, b.z], [v * b.w * 0.72, -0.5, b.z * 0.93], [v * a.w * 0.72, -0.5, a.z * 0.93]], v < 0 ? 1 : 0.86);
      strake(1.1, 0.93, 1.05, rim);
      if (belt) strake(0.3, 0.12, 0.93, belt);
    }
    k.poly(f, deck, [[-a.w, a.top * 0.86, a.z], [a.w, a.top * 0.86, a.z], [b.w, b.top * 0.86, b.z], [-b.w, b.top * 0.86, b.z]], i % 2 ? 1 : 0.94);
  }
  const last = ribs[0];
  k.poly(f, tint, [[-last.w, last.top, last.z], [last.w, last.top, last.z], [last.w * 0.72, -0.5, last.z * 0.93], [-last.w * 0.72, -0.5, last.z * 0.93]], 0.8);
}
/** Two cabin-high walls with a ribbon of windows, on a boat. */
export function deckhouse(k: Shapes, f: Frame, o: { z: number; y: number; w: number; h: number; length: number; wall: string; roof: string; glass?: string; lit?: boolean; bays?: number }) {
  const { z, y, w, h, length, wall, roof, glass = '#33505f', lit, bays = Math.max(2, Math.round(length / 1.3)) } = o;
  k.box(f, 0, y, z, w, h, length, wall);
  k.box(f, 0, y + h, z, w + 0.35, 0.16, length + 0.5, roof);
  const draw = () => {
    for (const side of [-1, 1]) {
      const wallAt: Wall = (u, up, out = 0) => f(side * (w / 2 + out), up, z + u);
      for (let i = 0; i < bays; i++) panel(k, wallAt, ((i + 0.5) / bays - 0.5) * length * 0.94, y + h * 0.38, (length / bays) * 0.66, h * 0.4, glass);
    }
    for (const end of [-1, 1]) for (const u of [-0.24, 0.24]) panel(k, (across, up, out = 0) => f(across, up, z + end * (length / 2 + out)), u * w, y + h * 0.38, w * 0.38, h * 0.4, glass);
  };
  if (lit) k.glow(draw);
  else draw();
}
/** Bobs and rolls a moored boat. */
export function moored(k: Kit, f: Place, build: (shapes: Shapes, frame: Frame) => void, phase = 0) {
  k.moving(f, build, (object, seconds) => {
    object.position.y = 0.12 * Math.sin(seconds * 1.25 + phase);
    object.rotation.z = 0.018 * Math.sin(seconds * 0.9 + phase);
  });
}
/** 0 while the rider is far off, 1 once they are near. */
export const cue = (gap: number) => {
  const t = Math.min(1, Math.max(0, (110 - gap) / 85));
  return t * t * (3 - 2 * t);
};
/** A quay wall across the water, with a strip of pavement behind it. */
export function farQuay(k: Kit, o: { from: number; to: number; x: number; depth: number; up: number; tint: string; top: string }) {
  const { from, to, x, depth, up, tint, top } = o, side = Math.sign(x);
  for (let d = from; d < to; d += 5) {
    const next = Math.min(d + 5, to);
    const [a, b, c, e] = [k.along(d, x, up), k.along(next, x, up), k.along(next, x, up - 6), k.along(d, x, up - 6)];
    k.quad(tint, a, b, c, e, 0.92 + 0.12 * k.random());
    k.quad(top, a, b, k.along(next, x + side * depth, up), k.along(d, x + side * depth, up));
  }
}
/** Water height above the road there. */
export const waterRise = (k: Kit, along: number, x = 20) => k.afloat(along, x).base.y - k.along(along, x, 0).y;
