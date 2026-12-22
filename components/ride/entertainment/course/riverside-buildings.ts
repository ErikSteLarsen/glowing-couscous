import type { Frame, Kit, Shapes } from './kit';
import { house, person } from './props';
import { awning, facing, flag, pick, shift, TEAM, TINT, type Place } from './riverside-parts';

export function townHouse(k: Shapes, f: Frame, wall: string, o: { roof?: string; h?: number; z?: number; w?: number; ridge?: 'x' | 'z'; shutters?: string } = {}) {
  const { roof = TINT.brick, h = 5.6, z = 0, w = 7, ridge = 'z', shutters = TINT.blue } = o;
  house(k, f, { z, w, depth: 7, h, wall, roof, ridge, lit: false, trim: TINT.milk });
  for (const y of h > 5 ? [1.3, 4] : [1.3]) for (const v of [-1, 1]) {
    const at = z + v * 7 * 0.31;
    for (const u of [-1, 1]) k.box(f, -w / 2 - 0.08, y, at + u * 0.78, 0.09, 1.3, 0.36, shutters);
    k.box(f, -w / 2 - 0.3, y - 0.3, at, 0.45, 0.28, 1.3, TINT.wood);
    for (let i = 0; i < 4; i++) k.ball(f, -w / 2 - 0.32, y + 0.05, at - 0.5 + i * 0.33, 0.2, [TINT.red, TINT.pink, TINT.brass][i % 3], 0.18, 5, 3);
  }
}
/** A disc that looks towards the approaching rider: clocks, windows and wheels. */
export function disc(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, tint: string, thick = 0.12, sides = 12) {
  k.pillar(facing(f, x, y, z), 0, 0, 0, r, thick, tint, r, sides);
}
export function clock(k: Shapes, f: Frame, x: number, y: number, z: number, r: number) {
  disc(k, f, x, y, z, r, TINT.brass);
  disc(k, f, x, y, z + 0.06, r * 0.86, '#fffdf2');
  k.beam(f, [x, y, z + 0.24], [x + r * 0.35, y + r * 0.42, z + 0.24], 0.13, TINT.dark);
  k.beam(f, [x, y, z + 0.24], [x - r * 0.1, y + r * 0.72, z + 0.24], 0.1, TINT.dark);
}
export function spire(k: Shapes, f: Frame, x: number, z: number, wide: number, h: number, wall: string, roof: string, tip = wide * 1.7) {
  k.box(f, x, -3, z, wide + 0.5, 4, wide + 0.5, TINT.stone);
  k.box(f, x, 0.5, z, wide, h, wide, wall);
  for (const y of [h * 0.55, h * 0.92]) k.box(f, x, y, z, wide + 0.35, 0.28, wide + 0.35, TINT.milk);
  clock(k, f, x, h * 0.76, z + wide / 2 + 0.05, wide * 0.32);
  k.box(f, x, h + 0.5, z, wide + 0.7, 0.35, wide + 0.7, TINT.milk);
  const p = (u: number, v: number) => [x + (u * (wide + 0.8)) / 2, h + 0.85, z + (v * (wide + 0.8)) / 2] as const;
  for (const [a, b] of [[p(-1, -1), p(1, -1)], [p(1, -1), p(1, 1)], [p(1, 1), p(-1, 1)], [p(-1, 1), p(-1, -1)]]) k.poly(f, roof, [a, b, [x, h + tip, z]], a === p(1, 1) ? 1 : 0.94);
  k.ball(f, x, h + tip + 0.15, z, 0.3, TINT.brass, 0.4, 6, 4);
  for (let y = 2.4; y < h * 0.5; y += 2.6) {
    k.box(f, x, y, z + wide / 2 + 0.03, wide * 0.26, 1.4, 0.08, TINT.dark);
    k.box(f, x - wide / 2 - 0.03, y, z, 0.08, 1.4, wide * 0.26, TINT.dark);
  }
}
export function barn(k: Shapes, f: Frame, tint: string = TINT.red, roof = '#3d4a58', w = 10, depth = 12) {
  k.box(f, 0, -3, 0, w + 0.3, 3.4, depth + 0.3, TINT.stone);
  k.box(f, 0, 0.4, 0, w, 4.8, depth, tint);
  // A roof with a steep lower and a flat upper slope, like an old Dutch barn.
  for (const v of [-1, 1]) {
    const edge = (x: number, y: number) => [[x, y, -depth / 2 - 0.5], [x, y, depth / 2 + 0.5]] as const;
    const [a, b, c] = [edge((v * (w + 0.8)) / 2, 4.9), edge(v * w * 0.32, 7.6), edge(0, 8.9)];
    k.poly(f, roof, [a[0], a[1], b[1], b[0]], v < 0 ? 1.08 : 0.9);
    k.poly(f, roof, [b[0], b[1], c[1], c[0]], v < 0 ? 1.25 : 1.05);
    const z = (v * depth) / 2;
    k.poly(f, tint, [[-w / 2, 5.2, z], [w / 2, 5.2, z], [w * 0.32, 7.6, z], [0, 8.8, z], [-w * 0.32, 7.6, z]]);
    for (const u of [-1, 1]) k.box(f, (u * w) / 2, 0.4, z, 0.35, 4.8, 0.35, TINT.milk);
  }
  const doors = (g: Frame) => {
    k.box(g, 0, 0.4, 0, 4, 3.8, 0.12, '#b3303a');
    for (const x of [-2, 0, 2]) k.box(g, x, 0.4, 0.1, 0.2, 3.9, 0.1, TINT.milk);
    for (const y of [0.4, 4.1]) k.box(g, 0, y, 0.1, 4.2, 0.2, 0.1, TINT.milk);
    for (const u of [-1, 1]) { k.beam(g, [u * 1.9, 0.5, 0.12], [u * 0.1, 4, 0.12], 0.15, TINT.milk); k.beam(g, [u * 0.1, 0.5, 0.12], [u * 1.9, 4, 0.12], 0.15, TINT.milk); }
    k.box(g, 0, 5.5, 0.02, 1.4, 1.4, 0.14, TINT.milk);
    k.box(g, 0, 5.65, 0.1, 1.1, 1.1, 0.12, TINT.dark);
  };
  doors(shift(f, 0, 0, depth / 2 + 0.05));
  for (let i = 0; i < 3; i++) { k.box(f, -w / 2 - 0.05, 1.9, -3.6 + i * 3.6, 0.1, 1.4, 1.5, TINT.milk); k.box(f, -w / 2 - 0.1, 2.05, -3.6 + i * 3.6, 0.1, 1.1, 1.2, TINT.glass); }
  k.box(f, 0, 8.6, 0, 1.6, 1.4, 1.6, TINT.milk);
  k.roof(f, 0, 10, 0, 2, 1, 2, roof, TINT.milk);
  k.beam(f, [0, 11, 0], [0, 12, 0], 0.07, TINT.dark);
  k.poly(f, TINT.brass, [[0, 11.8, 0.7], [0, 12.2, -0.2], [0, 11.6, -0.6], [0, 11.5, 0.1]]);
}

/** A tower mill whose sails turn. `size` 1 stands 19 m tall. */
export function windmill(k: Kit, along: number, x: number, o: { size?: number; wall?: string; canvas?: string; speed?: number; shutters?: string } = {}) {
  const { size = 1, wall = TINT.milk, canvas = TINT.milk, speed = 0.23, shutters = TINT.red } = o;
  const f = k.ground(along, x, x < 0 ? 0.35 : -0.35), g = shift(f, 0, 0, 0, 0, size);
  k.pillar(g, 0, -3, 0, 5.1, 3.6, '#5f4a45', 4.9, 8);
  k.pillar(g, 0, 0.5, 0, 4.6, 8, wall, 3.5, 8);
  k.pillar(g, 0, 8.5, 0, 3.5, 6.5, wall, 2.6, 8);
  for (const y of [0.6, 8.3, 14.6]) { const r = y < 1 ? 4.68 : y < 9 ? 3.62 : 2.75; k.pillar(g, 0, y, 0, r, 0.45, shutters, r, 8); }
  k.pillar(g, 0, 5, 0, 5.3, 0.25, TINT.wood, 5.3, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, b = a + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    k.beam(g, [c * 4.1, 3, s * 4.1], [c * 5.1, 5, s * 5.1], 0.2, TINT.wood);
    k.beam(g, [c * 5.2, 5.1, s * 5.2], [c * 5.2, 6.1, s * 5.2], 0.13, TINT.milk);
    k.beam(g, [c * 5.2, 6.05, s * 5.2], [Math.cos(b) * 5.2, 6.05, Math.sin(b) * 5.2], 0.13, TINT.milk);
  }
  for (const [y, r] of [[2, 4.42], [7, 3.72], [10.6, 3.2], [13, 2.92]]) for (const turn of [0, 1]) {
    const w = shift(g, 0, 0, 0, turn ? Math.PI / 2 : 0);
    k.box(w, 0, y, r * 0.96, 0.95, 1.5, 0.3, TINT.dark);
    for (const u of [-1, 1]) k.box(w, u * 0.78, y, r * 0.96, 0.5, 1.6, 0.24, shutters);
  }
  k.box(g, 1.9, 0.5, 4.1, 1.7, 2.7, 0.5, TINT.milk);
  k.box(g, 1.9, 0.5, 4.3, 1.2, 2.4, 0.3, TINT.blue);
  k.pillar(g, 0, 15, 0, 3.3, 2.1, '#3f4d5e', 2.7, 8);
  k.pillar(g, 0, 17.1, 0, 2.7, 1.9, '#4a5b6d', 0.4, 8);
  k.ball(g, 0, 19.2, 0, 0.35, TINT.brass, 0.5, 6, 4);
  k.beam(g, [0, 15.9, 0], [0, 15.9, 5.8], 0.6, TINT.wood);
  const hub = Object.assign(((u: number, y: number, z: number) => f(u, y, z)) as Frame, { base: g(0, 15.9, 5.9), yaw: f.yaw, side: f.side }) as Place;
  k.moving(hub, (s, o2) => {
    const p = shift(o2, 0, 0, 0, 0, size);
    s.ball(p, 0, 0, 0.1, 0.85, TINT.brass, 0.85, 8, 5);
    for (let i = 0; i < 4; i++) {
      const c = Math.cos((i * Math.PI) / 2), n = Math.sin((i * Math.PI) / 2);
      const q = (r: number, wide: number, z = 0): [number, number, number] => [c * r - n * wide, n * r + c * wide, z];
      s.beam(p, q(0, 0), q(11.8, 0), 0.4, TINT.wood, 0.2);
      s.poly(p, canvas, [q(2.8, 0.15, 0.1), q(10.2, 0.15, 0.1), q(10.2, 2.1, -0.25), q(2.8, 1.6, -0.25)]);
      s.poly(p, shutters, [q(10.2, 0.15, 0.1), q(11.5, 0.15, 0.1), q(11.5, 2.1, -0.25), q(10.2, 2.1, -0.25)]);
      for (let r = 3; r < 11.6; r += 1.7) s.beam(p, q(r, -0.4, 0.14), q(r, 2.05, -0.14), 0.1, TINT.wood);
      s.beam(p, q(2.8, 2, -0.2), q(11.5, 2.1, -0.2), 0.1, TINT.wood);
    }
  }, (object, seconds) => { object.rotation.z = seconds * speed + 0.35; });
}

export function chateau(k: Kit, along: number, x: number) {
  const f = k.ground(along, x), wall = '#fff1d2', roof = '#38566b';
  k.box(f, 0, -6, 0, 12, 6.6, 18, TINT.stone);
  k.box(f, 0, 0.5, 0, 9, 9, 14, wall);
  k.roof(f, 0, 9.5, 0, 9.6, 4.6, 14.6, roof, wall, 'z');
  for (const v of [-1, 1]) {
    k.pillar(f, -4.6, -5, v * 7.2, 3, 16, wall, 2.8, 10);
    k.pillar(f, -4.6, 10.4, v * 7.2, 3.1, 0.6, TINT.milk, 3.1, 10);
    k.pillar(f, -4.6, 11, v * 7.2, 3.5, 6.6, roof, 0.1, 10);
    flag(k, f, -4.6, 17.4, v * 7.2, 2.6, v < 0 ? TINT.blue : TINT.red, 1.3);
    for (const y of [2, 5.4, 8]) { k.box(f, -7.5, y, v * 7.2, 0.3, 1.6, 0.8, TINT.dark); k.box(f, -4.6, y, v * 7.2 + 2.9, 0.8, 1.6, 0.3, TINT.dark); }
  }
  for (const y of [1.6, 5.6]) for (let i = 0; i < 3; i++) {
    k.box(f, -4.55, y, -3 + i * 3, 0.12, 2.3, 1.3, TINT.milk);
    k.box(f, -4.62, y + 0.15, -3 + i * 3, 0.12, 2, 1, TINT.glass);
    for (const u of [-1, 1]) k.box(f, -4.62, y, -3 + i * 3 + u * 0.92, 0.12, 2.3, 0.5, TINT.blue);
    k.box(f, -2 + i * 2, y, 7.05, 1.1, 2.1, 0.1, TINT.glass);
  }
  for (let i = 0; i < 3; i++) k.box(f, -3.4, 10.6, -3.6 + i * 3.6, 1.6, 1.6, 1.4, TINT.milk);
  k.pillar(f, 1, 9, 0, 1.8, 7.5, wall, 1.7, 8);
  k.pillar(f, 1, 16.5, 0, 2.3, 5, roof, 0.1, 8);
  k.ball(f, 1, 21.6, 0, 0.3, TINT.brass, 0.6, 6, 4);
}
export function chapel(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.box(f, 0, -4, 0, 8.6, 4.5, 12.6, TINT.stone);
  k.box(f, 0, 0.5, 0, 8, 5.6, 12, TINT.milk);
  k.roof(f, 0, 6.1, 0, 8.6, 4.2, 12.6, TINT.brick, TINT.milk, 'z');
  for (let i = 0; i < 3; i++) { k.box(f, -4.03, 1.6, -3.7 + i * 3.7, 0.12, 2.6, 1.1, TINT.blue); k.ball(f, -4.03, 4.2, -3.7 + i * 3.7, 0.55, TINT.blue, 0.6, 6, 4); }
  const t = shift(f, -1.6, 0, 7.6);
  k.box(t, 0, -4, 0, 4.4, 4.5, 4.4, TINT.stone);
  k.box(t, 0, 0.5, 0, 4, 9.5, 4, '#fff8e6');
  clock(k, t, 0, 8, 2.05, 1.1);
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.box(t, u * 1.75, 10, v * 1.75, 0.5, 3, 0.5, TINT.milk);
  k.box(t, 0, 13, 0, 4.6, 0.4, 4.6, TINT.milk);
  for (let i = 0; i < 4; i++) { const g = shift(t, 0, 0, 0, (i * Math.PI) / 2); k.poly(g, '#4c9c83', [[-2.4, 13.4, 2.4], [2.4, 13.4, 2.4], [0, 20.5, 0]], i % 2 ? 0.9 : 1.05); }
  k.ball(t, 0, 20.7, 0, 0.3, TINT.brass, 0.5, 6, 4);
  k.box(t, 0, 0.5, 2.03, 1.6, 2.9, 0.12, TINT.wood);
  k.moving(k.ground(along + 7.6, x + Math.sign(x) * -1.6, 0, 12.8), (s, o) => { s.pillar(o, 0, -1.9, 0, 1, 1.5, TINT.brass, 0.45, 8); s.ball(o, 0, -2, 0, 0.25, TINT.dark, 0.25, 5, 3); }, (object, seconds) => { object.rotation.z = Math.sin(seconds * 2.4) * 0.5; });
}
/** A mill house beside deep water, with a big wheel that faces the rider. */
export function waterMill(k: Kit, along: number, x: number) {
  const f = k.ground(along, x), side = Math.sign(x), water = k.afloat(along, x).base.y - f.base.y;
  k.box(f, 0, water - 3, 0, 9.8, 1.4 - water + 2, 11.8, TINT.stone);
  k.box(f, 0, 0.4, 0, 9, 7.4, 11, TINT.milk);
  k.roof(f, 0, 7.8, 0, 9.8, 4.4, 11.8, TINT.brick, TINT.milk, 'z');
  for (const v of [-1, 1]) for (const x0 of [-4.5, 0, 4.5]) k.box(f, x0, 0.4, v * 5.52, 0.3, 7.4, 0.15, TINT.wood);
  for (const y of [4, 7.6]) { k.box(f, 0, y, 5.55, 9.2, 0.3, 0.15, TINT.wood); k.box(f, -4.55, y, 0, 0.15, 0.3, 11.2, TINT.wood); }
  for (const u of [-1, 1]) { k.beam(f, [u * 4.3, 0.6, 5.58], [u * 0.3, 4, 5.58], 0.24, TINT.wood); k.box(f, u * 2.2, 4.9, 5.56, 1.5, 1.6, 0.14, TINT.glass); k.box(f, -4.57, 1.5, u * 3, 0.14, 1.6, 1.4, TINT.glass); }
  k.moving(k.ground(along - 8, x + side * 2, 0, 0.6), (s, o) => {
    const r = 6.2, n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n, b = a + (2 * Math.PI) / n, p = (t: number, radius: number, z: number): [number, number, number] => [Math.cos(t) * radius, Math.sin(t) * radius, z];
      for (const z of [-0.9, 0.9]) { s.beam(o, p(a, r, z), p(b, r, z), 0.4, TINT.wood); if (i % 2 === 0) s.beam(o, [0, 0, z], p(a, r, z), 0.25, TINT.plank); }
      s.poly(o, i % 2 ? TINT.plank : '#9d6a44', [p(a, r - 0.5, -0.9), p(a, r - 0.5, 0.9), p(a, r + 0.6, 0.9), p(a, r + 0.6, -0.9)]);
    }
    s.pillar(facing(o, 0, 0, -1.2), 0, 0, 0, 0.7, 2.4, TINT.brass, 0.7, 8);
  }, (object, seconds) => { object.rotation.z = seconds * 0.38; });
}
export function marketHall(k: Kit, along: number, x: number) {
  for (const [z, wall, shutters] of [[-11, '#ffe3a0', TINT.blue], [0, TINT.milk, TINT.red], [11, '#ef9779', TINT.leaf]] as const) townHouse(k, k.ground(along - z, x), wall, { shutters, h: z ? 5.6 : 7 });
  spire(k, k.ground(along - 5.5, x + Math.sign(x) * 5), 0, 0, 4, 15, TINT.milk, TINT.slate);
}
export function glasshouse(k: Kit, along: number, x: number) {
  const f = k.ground(along, x), w = 8, d = 13;
  k.box(f, 0, -2, 0, w + 0.3, 2.7, d + 0.3, TINT.brick);
  k.box(f, 0, 0.7, 0, w - 0.1, 2.5, d - 0.1, '#a9d6cf');
  k.roof(f, 0, 3.2, 0, w, 2.6, d, '#bfe3dc', '#a9d6cf', 'z');
  for (let i = 0; i <= 6; i++) {
    const z = -d / 2 + (i * d) / 6;
    for (const u of [-1, 1]) { k.beam(f, [(u * w) / 2, 0.6, z], [(u * w) / 2, 3.2, z], 0.16, TINT.milk); k.beam(f, [(u * (w + 0.5)) / 2, 3.1, z], [0, 5.95, z], 0.16, TINT.milk); }
  }
  k.beam(f, [0, 5.95, -7], [0, 5.95, 7], 0.22, TINT.milk);
  for (let i = 0; i < 7; i++) k.ball(f, w / 2 - 1 - i, 1.2, d / 2 + 0.02, 0.6, i % 2 ? TINT.leaf : '#5d9d4c', 0.9, 6, 4);
  for (let i = 0; i < 12; i++) k.ball(f, -w / 2 - 0.9 - (i % 2) * 0.5, 0.6 + (i % 3) * 0.45, -5.5 + i, 0.2, TINT.red, 0.2, 5, 3);
  for (let i = 0; i < 6; i++) { k.beam(f, [-w / 2 - 1.1, 0, -5.3 + i * 2], [-w / 2 - 1.1, 2, -5.3 + i * 2], 0.07, TINT.wood); k.ball(f, -w / 2 - 1.1, 0.8, -5.3 + i * 2, 0.4, TINT.leaf, 0.8, 6, 4); }
  for (const z of [-3, 4]) k.pillar(f, -w / 2 - 2.3, -0.2, z, 0.5, 1.2, TINT.brass, 0.5, 8);
}
export function tent(k: Kit, along: number, x: number, r = 10, tint: string = TINT.red) {
  const f = k.ground(along, x), n = 16;
  const p = (i: number, radius: number, y: number): [number, number, number] => [Math.cos((i * 2 * Math.PI) / n) * radius, y, Math.sin((i * 2 * Math.PI) / n) * radius];
  for (let i = 0; i < n; i++) {
    const color = i % 2 ? TINT.milk : tint;
    k.poly(f, color, [p(i, r, -2), p(i + 1, r, -2), p(i + 1, r, r * 0.4), p(i, r, r * 0.4)], 0.95);
    k.poly(f, color, [p(i, r * 1.07, r * 0.4), p(i + 1, r * 1.07, r * 0.4), p(i + 1, r * 0.4, r * 0.82), p(i, r * 0.4, r * 0.82)]);
    k.poly(f, color, [p(i, r * 0.4, r * 0.82), p(i + 1, r * 0.4, r * 0.82), p(i, 0.05, r * 1.25)], 1.05);
    k.poly(f, i % 2 ? tint : TINT.brass, [p(i, r * 1.07, r * 0.4), p(i + 1, r * 1.07, r * 0.4), p(i + 0.5, r * 1.09, r * 0.31)]);
    if (i % 2) k.beam(f, p(i, r * 1.05, r * 0.4), p(i, r * 1.35, -0.2), 0.05, TINT.dark);
  }
  const door = shift(f, 0, 0, 0, 0.6);
  k.poly(door, TINT.dark, [[-1.9, -0.2, r * 0.995], [1.9, -0.2, r * 0.995], [0, r * 0.38, r * 0.995]]);
  flag(k, f, 0, r * 1.22, 0, 3, TINT.blue, 1.5);
}
/** Benches in steps with people, under an awning. */
export function grandstand(k: Kit, along: number, x: number, seats = 11) {
  const f = k.ground(along, x), depth = seats * 1.1;
  for (let row = 0; row < 4; row++) {
    k.box(f, row * 1.25, -2, 0, 1.25, 2.7 + row * 0.75, depth, row % 2 ? TINT.plank : TINT.wood);
    k.box(f, row * 1.25 - 0.62, row * 0.75 + 0.35, 0, 0.06, 0.35, depth, row % 2 ? TINT.milk : TINT.blue);
    for (let i = 0; i < seats; i++) if (k.random() < 0.86) person(k, f, row * 1.25 + 0.1, -depth / 2 + 0.6 + i * 1.08, { y: 0.7 + row * 0.75, top: pick(k, TEAM), skin: pick(k, ['#e0a37e', '#f1c7a4', '#8d5a3f']), cheer: k.random() < 0.55, scale: 0.85 });
  }
  awning(k, shift(f, 2, 2.6, 0), 6.4, depth + 1, 4, TINT.blue);
  for (const v of [-1, 1]) flag(k, f, 1, 7.2, (v * depth) / 2, 3, v < 0 ? TINT.red : TINT.brass, 1.2);
}
export function platform(k: Shapes, f: Frame, w: number, depth: number, y: number, tint: string = TINT.plank) {
  k.box(f, 0, y - 0.25, 0, w, 0.25, depth, tint);
  for (let z = -depth / 2; z <= depth / 2; z += 3) for (const u of [-1, 1]) k.box(f, (u * w) / 2.1, y - 7, z, 0.3, 7, 0.3, TINT.wood);
  for (let z = -depth / 2 + 0.5; z < depth / 2; z += 1) k.box(f, 0, y, z, w, 0.03, 0.08, TINT.wood);
}
/** A barrel lying on its side, its end towards the rider. */
export function barrel(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, length: number, tint: string = TINT.plank, hoop: string = TINT.dark) {
  const b = facing(f, x, y + r, z - length / 2);
  k.pillar(b, 0, 0, 0, r * 0.84, length / 2, tint, r, 10);
  k.pillar(b, 0, length / 2, 0, r, length / 2, tint, r * 0.84, 10);
  for (const t of [0.12, 0.5, 0.88]) k.pillar(b, 0, t * length - 0.06, 0, r * (t === 0.5 ? 1.03 : 0.93), 0.13, hoop, r * (t === 0.5 ? 1.03 : 0.93), 10);
}
export function wheel(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, tyre = '#2b2f36', hub: string = TINT.brass, wide = 0.4) {
  for (const way of [-1, 1]) {
    const half: Frame = (u, up, v) => f(x + way * up, y + u, z + v);
    k.pillar(half, 0, 0, 0, r, wide / 2, tyre, r, 12);
    k.pillar(half, 0, 0, 0, r * 0.55, wide / 2 + 0.05, hub, r * 0.55, 8);
  }
}
