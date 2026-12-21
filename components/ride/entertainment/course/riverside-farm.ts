import type { Frame, Kit, Shapes } from './kit';
import { person } from './props';
import { barrel, disc, wheel } from './riverside-buildings';
import { awning, facing, link, pick, plant, shift, stripes, TEAM, TINT } from './riverside-parts';

export function hayRoll(k: Shapes, f: Frame, x: number, y: number, z: number, r = 1.4) {
  k.pillar(facing(f, x, y + r, z - 1.2), 0, 0, 0, r, 2.4, TINT.straw, r, 12);
  for (const [s, tint] of [[0.8, '#c99a3c'], [0.55, TINT.straw], [0.28, '#c99a3c']] as const) disc(k, f, x, y + r, z + 1.12 + (1 - s) * 0.1, r * s, tint);
  for (const v of [-0.55, 0.55]) k.pillar(facing(f, x, y + r, z + v), 0, 0, 0, r * 1.02, 0.09, TINT.milk, r * 1.02, 12, false);
}
export function hayStack(k: Kit, along: number, x: number, extra = 4) {
  const f = k.ground(along, x);
  for (const [px, y] of [[-1.5, 0], [1.5, 0], [0, 2.4]]) hayRoll(k, f, px, y - 0.1, 0);
  for (let i = 0; i < extra; i++) hayRoll(k, k.ground(along + 8 + i * 9, x + Math.sign(x) * ((i % 2) * 9 + k.random() * 4), k.random() - 0.5), 0, -0.1, 0);
}
export function tractor(k: Shapes, f: Frame, tint: string = TINT.red) {
  k.box(f, 0, 0.9, -1, 1.1, 0.95, 2.3, tint);
  k.box(f, 0, 1.05, -2.18, 0.9, 0.7, 0.1, TINT.dark);
  k.box(f, 0, 0.8, 0.9, 1.3, 0.8, 1.7, tint);
  for (const x of [-1, 1]) {
    wheel(k, f, x, 1.15, 0.9, 1.2);
    wheel(k, f, x * 0.85, 0.65, -1.6, 0.68, undefined, undefined, 0.3);
    k.box(f, x, 2.3, 0.9, 0.55, 0.12, 1.6, tint);
    for (const z of [0.2, 1.6]) k.beam(f, [x * 0.65, 1.5, z], [x * 0.65, 3.1, z], 0.1, TINT.dark);
  }
  k.box(f, 0, 3.1, 0.9, 1.7, 0.14, 1.9, TINT.milk);
  k.pillar(f, 0.3, 1.8, -1.5, 0.08, 1.2, TINT.dark, 0.08, 6);
  person(k, shift(f, 0, 0.9, 0.9), 0, 0, { top: TINT.blue, scale: 0.85 });
}
export function trailer(k: Shapes, f: Frame, load: 'hay' | 'flowers' | 'fruit') {
  k.box(f, 0, 0.9, 0, 2.4, 0.3, 4.6, TINT.wood);
  for (const x of [-1.15, 1.15]) { k.box(f, x, 1.2, 0, 0.1, 0.6, 4.6, TINT.plank); wheel(k, f, x, 0.65, 0.8, 0.65, undefined, undefined, 0.25); }
  k.beam(f, [0, 1, -2.2], [0, 0.9, -3.6], 0.14, TINT.dark);
  if (load === 'hay') for (const [z, y] of [[-1.2, 1.2], [1.3, 1.2], [0, 3.1]]) hayRoll(k, f, 0, y, z, 1.05);
  else for (let i = 0; i < 40; i++) k.ball(f, -0.85 + (i % 4) * 0.56, 1.45 + (i % 3) * 0.12, -2 + Math.floor(i / 4) * 0.45, 0.32, load === 'fruit' ? [TINT.red, TINT.orange, TINT.lime][i % 3] : TEAM[(i % 4) + (i % 3)], 0.3, 5, 3);
}
/** A combine harvester working up and down the wheat. */
export function combine(k: Kit, along: number, x: number) {
  const f = k.ground(along, x), drive = (seconds: number) => Math.sin(seconds * 0.25) * 6;
  k.moving(f, (s, o) => {
    s.box(o, 0, 1.2, 0.8, 3, 2.2, 5.6, TINT.leaf);
    s.box(o, 0, 3.4, 1.6, 2.6, 0.7, 3.6, '#357036');
    s.box(o, 0, 2.6, -2.3, 2.2, 2, 1.7, TINT.glass);
    s.box(o, 0, 4.6, -2.3, 2.5, 0.2, 2, TINT.brass);
    s.box(o, 0, 1.7, 3.62, 2.6, 1, 0.1, TINT.brass);
    for (const u of [-1, 1]) { wheel(s, o, u * 1.65, 1.3, -1.4, 1.35, undefined, undefined, 0.6); wheel(s, o, u * 1.4, 0.8, 2.6, 0.8); s.box(o, u * 1.52, 2.2, 1, 0.08, 0.35, 5, TINT.brass); }
    s.beam(o, [1.4, 3.8, 0.8], [4.6, 5.3, 0.8], 0.5, TINT.brass);
    s.box(o, 0, 0.3, -4.4, 6.2, 0.35, 1.2, TINT.brass);
    for (const u of [-3.1, 3.1]) s.beam(o, [u, 0.5, -3.9], [u, 1.3, -5], 0.2, TINT.red);
    s.beam(o, [0, 1.6, -3], [0, 0.6, -4.2], 0.9, TINT.leaf);
  }, (object, seconds) => { object.position.z = drive(seconds); });
  const front = k.ground(along, x, 0, 1.3);
  k.moving(front, (s, o) => {
    for (let i = 0; i < 6; i++) {
      const y = Math.cos((i * Math.PI) / 3) * 0.95, z = Math.sin((i * Math.PI) / 3) * 0.95;
      s.beam(o, [-3, y, z], [3, y, z], 0.16, i % 2 ? TINT.red : TINT.milk);
      for (const u of [-3, 0, 3]) s.beam(o, [u, 0, 0], [u, y, z], 0.09, TINT.red);
    }
  }, (object, seconds) => { object.position.z = drive(seconds) - 5; object.rotation.x = seconds * -2; });
}
export function silo(k: Shapes, f: Frame, x: number, z: number, r = 2.6, h = 11) {
  k.pillar(f, x, -2, z, r, h + 2, '#cfd9dc', r, 12);
  for (let y = 1; y < h; y += 1.8) k.pillar(f, x, y, z, r * 1.02, 0.16, '#93a7b1', r * 1.02, 12, false);
  k.pillar(f, x, h, z, r * 1.08, 2, '#a9bcc4', 0.4, 12);
  for (let y = 0.5; y < h; y += 0.6) k.beam(f, [x - 0.3, y, z + r + 0.12], [x + 0.3, y, z + r + 0.12], 0.07, TINT.dark);
}
export function scarecrow(k: Shapes, f: Frame) {
  k.beam(f, [0, -0.3, 0], [0, 2.7, 0], 0.14, TINT.wood);
  k.beam(f, [-1.2, 2, 0], [1.2, 2, 0], 0.12, TINT.wood);
  k.box(f, 0, 1.2, 0, 0.7, 1, 0.35, TINT.blue);
  for (const u of [-1, 1]) { k.box(f, u * 0.65, 1.85, 0, 0.7, 0.32, 0.3, TINT.blue); k.poly(f, TINT.straw, [[u, 2.15, 0], [u, 1.85, 0], [u * 1.45, 1.75, 0.05], [u * 1.45, 2.2, 0]]); }
  k.ball(f, 0, 2.55, 0, 0.3, TINT.straw, 0.32, 7, 4);
  k.pillar(f, 0, 2.72, 0, 0.62, 0.06, '#b98a3c', 0.62, 9);
  k.pillar(f, 0, 2.76, 0, 0.32, 0.4, '#b98a3c', 0.24, 8);
}
export function sunflowers(k: Kit, from: number, to: number, side: number, near = 8, far = 26, count = 170) {
  stripes(k, { from, to, side, near: near + 2, far: 42, tints: ['#f5c52e', '#ffd95a'], width: 3.2, tall: 1.1, heads: 5 });
  for (let i = 0; i < count; i++) {
    const x = near + (far - near) * (k.random() ** 1.6), f = k.ground(from + k.random() * (to - from), side * x, (k.random() - 0.5) * 0.7);
    const h = 1.3 + k.random() * 0.8 + Math.max(0, x - 10) * 0.05, r = 0.34 + k.random() * 0.18;
    k.beam(f, [0, -0.2, 0], [0, h, 0], 0.07, '#4f8f3c');
    for (const u of [-1, 1]) k.poly(f, TINT.leaf, [[0, h * 0.5, 0], [u * 0.45, h * 0.72, 0.1], [u * 0.55, h * 0.5, 0.2]]);
    const petal = (n: number, radius: number): [number, number, number] => [Math.cos((n * Math.PI) / 4) * radius, h + Math.sin((n * Math.PI) / 4) * radius, 0.08 + Math.cos(n) * 0.03];
    for (let n = 0; n < 8; n++) k.poly(f, n % 2 ? '#ffc51f' : '#ffd94a', [[0, h, 0.06], petal(n - 0.62, r * 0.72), petal(n, r * 1.25), petal(n + 0.62, r * 0.72)]);
    k.poly(f, '#6b3f22', [0, 1, 2, 3, 4, 5].map((n) => [Math.cos((n * Math.PI) / 3) * r * 0.48, h + Math.sin((n * Math.PI) / 3) * r * 0.48, 0.14] as [number, number, number]));
  }
}
export function vines(k: Kit, from: number, to: number, side: number, near = 10, far = 40) {
  for (let x = near; x < far; x += 3.6) {
    let before: ReturnType<Kit['ground']> | null = null;
    for (let d = from; d <= to; d += 3) {
      const f = k.ground(d, side * x);
      if (before) {
        const [a, b, c, e] = [before(-0.45, 0.35, 0), before(0.45, 0.35, 0), f(0.45, 0.35, 0), f(-0.45, 0.35, 0)];
        const [m, n] = [before(0, 1.55, 0), f(0, 1.5 + k.random() * 0.25, 0)];
        k.quad(k.random() < 0.5 ? '#4f8c3e' : '#5b9a45', a, m, n, e, 1);
        k.quad('#3d7237', b, m, n, c, 0.92);
        if (x < 22) for (let i = 0; i < 3; i++) k.ball(f, -0.42, 0.65 + k.random() * 0.4, k.random() * 3, 0.15, i ? '#6a3f8f' : TINT.lilac, 0.24, 5, 3);
      }
      if ((d - from) % 6 === 0) k.beam(f, [0, -0.2, 0], [0, 1.9, 0], 0.11, TINT.plank);
      before = f;
    }
  }
}
export function tubs(k: Kit, along: number, x: number, count = 6, fruit: string = '#6a3f8f') {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + i * 2.4, x + Math.sign(x) * (i % 2) * 0.8);
    k.pillar(f, 0, -0.1, 0, 0.55, 0.8, TINT.plank, 0.7, 9);
    k.pillar(f, 0, 0.35, 0, 0.66, 0.1, TINT.dark, 0.67, 9);
    for (let n = 0; n < 9; n++) k.ball(f, Math.cos(n) * 0.38 * (n % 3) * 0.5, 0.78 + (n % 2) * 0.12, Math.sin(n) * 0.38, 0.22, fruit, 0.2, 5, 3);
  }
}
export function barrels(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  for (const [px, y] of [[-1.6, 0], [0, 0], [1.6, 0], [-0.8, 1.35], [0.8, 1.35], [0, 2.7]]) barrel(k, f, px, y, 0, 0.8, 2.1);
}
export function orchard(k: Kit, from: number, to: number, side: number) {
  for (let d = from; d <= to; d += 6) for (let x = 12; x < 32; x += 5.5) {
    const f = k.ground(d + k.random(), side * (x + k.random()));
    const [r, near] = [1.7 + k.random() * 0.5, x < 20];
    k.beam(f, [0, -0.3, 0], [0.1, 2, 0], 0.32, '#6b4937', 0.22);
    k.ball(f, 0.1, 3, 0, r, pick(k, ['#5a9a45', '#6cab4a', '#4d8c44']), r * 0.85, 8, 5);
    k.ball(f, -0.7, 2.6, 0.7, r * 0.6, '#79b553', r * 0.55, 7, 4);
    for (let i = 0; i < (near ? 12 : 5); i++) {
      const a = k.random() * 6.3, e = k.random() * 1.6 - 0.8;
      k.ball(f, 0.1 + Math.cos(a) * Math.cos(e) * r, 3 + Math.sin(e) * r * 0.85, Math.sin(a) * Math.cos(e) * r, 0.17, i % 4 ? TINT.red : TINT.brass, 0.17, 5, 3);
    }
  }
}
export function ladder(k: Shapes, f: Frame, x: number, z: number, h = 3.4) {
  for (const v of [-0.3, 0.3]) k.beam(f, [x, 0, z + v], [x + 1, h, z + v * 0.6], 0.09, TINT.plank);
  for (let y = 0.4; y < h; y += 0.45) k.beam(f, [x + y / h, y, z - 0.28], [x + y / h, y, z + 0.28], 0.07, TINT.plank);
}
export function cart(k: Shapes, f: Frame, tint: string, goods: readonly string[]) {
  k.box(f, 0, 0.75, 0, 1.5, 0.7, 2.8, tint);
  k.box(f, 0, 1.42, 0, 1.6, 0.1, 2.9, TINT.milk);
  for (const x of [-0.85, 0.85]) for (let i = 0; i < 8; i++) {
    const p = (n: number): [number, number, number] => [x, 0.75 + Math.sin((n * Math.PI) / 4) * 0.75, 0.4 + Math.cos((n * Math.PI) / 4) * 0.75];
    k.beam(f, p(i), p(i + 1), 0.1, TINT.wood);
    if (i % 2) k.beam(f, [x, 0.75, 0.4], p(i), 0.07, TINT.wood);
  }
  for (const x of [-0.5, 0.5]) k.beam(f, [x, 1, -1.4], [x, 0.8, -2.8], 0.1, TINT.wood);
  for (let i = 0; i < 27; i++) k.ball(f, -0.55 + (i % 3) * 0.55, 1.68 + (i % 2) * 0.16, -1.2 + Math.floor(i / 3) * 0.3, 0.25, goods[i % goods.length], 0.25, 5, 3);
  awning(k, shift(f, 0, 0.3, 0), 1.6, 3, 2.5, tint);
}
export function allotments(k: Kit, along: number, x: number) {
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
    const f = k.ground(along - 13 + i * 8, x + Math.sign(x) * row * 5), kind = (row + i) % 4;
    k.box(f, 0, -0.5, 0, 3.4, 0.85, 6, TINT.plank);
    k.box(f, 0, 0.1, 0, 3, 0.3, 5.6, '#6a4a38');
    for (let n = 0; n < 15; n++) {
      const [px, pz] = [-1 + (n % 3), -2.3 + Math.floor(n / 3) * 1.15];
      if (kind === 0) k.ball(f, px, 0.6, pz, 0.42, n % 2 ? '#8cc152' : '#a4d267', 0.34, 7, 4);
      else if (kind === 1) { k.pillar(f, px, 0.35, pz, 0.16, 0.2, TINT.orange, 0.13, 6); for (const u of [-1, 1]) k.poly(f, TINT.leaf, [[px, 0.5, pz], [px + u * 0.3, 1.1, pz + 0.1], [px, 0.95, pz]]); }
      else if (kind === 2) k.ball(f, px, 0.62, pz, 0.5, n % 3 ? TINT.orange : TINT.leaf, 0.36, 7, 4);
      else { k.beam(f, [px, 0.3, pz], [px, 1.9, pz], 0.06, TINT.wood); k.ball(f, px, 1.05, pz, 0.3, TINT.leaf, 0.7, 6, 4); k.ball(f, px - 0.25, 1.1, pz + 0.2, 0.15, TINT.red, 0.15, 5, 3); }
    }
  }
}
/** A wall of loose stones that follows the ground. */
export function wall(k: Kit, from: number, to: number, x: number, h = 1, tint: string = TINT.stone) {
  for (let d = from; d < to; d += 3) {
    const [a, b] = [k.ground(d, x), k.ground(d + 3, x)];
    link(k, a(0, h / 2 - 0.1, 0), b(0, h / 2 - 0.1, 0), h, tint);
    link(k, a(0, h + 0.05, 0), b(0, h + 0.05, 0), 0.4, TINT.milk);
  }
}
export function avenue(k: Kit, from: number, to: number, near = 10.5) {
  for (let d = from; d <= to; d += 9) for (const side of [-1, 1]) plant(k, d, side * near, 'poplar', 13 + k.random() * 4);
}
