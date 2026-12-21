import type { Frame, Kit, Shapes } from './kit';
import { person } from './props';
import { wheel } from './riverside-buildings';
import { line, loop, shift, TEAM, TINT, travel } from './riverside-parts';

/** A pointed hull along z, bow towards -z, floating with its keel under the water. */
export function hull(k: Shapes, f: Frame, length: number, width: number, h: number, tint: string, deck = TINT.plank, rim = TINT.milk) {
  const ribs = [[0.5, 0.72, 0], [0.3, 1, 0], [-0.15, 1, 0], [-0.38, 0.62, 0.12], [-0.5, 0.04, 0.3]].map(([z, w, lift]) => ({ z: z * length, w: (w * width) / 2, top: h * (1 + lift) }));
  for (let i = 1; i < ribs.length; i++) {
    const [a, b] = [ribs[i - 1], ribs[i]];
    for (const v of [-1, 1]) {
      k.poly(f, tint, [[v * a.w, a.top, a.z], [v * b.w, b.top, b.z], [v * b.w * 0.75, -0.4, b.z * 0.94], [v * a.w * 0.75, -0.4, a.z * 0.94]], v < 0 ? 1 : 0.86);
      k.poly(f, rim, [[v * a.w * 1.05, a.top + h * 0.16, a.z], [v * b.w * 1.05, b.top + h * 0.16, b.z], [v * b.w * 1.03, b.top - h * 0.06, b.z], [v * a.w * 1.03, a.top - h * 0.06, a.z]]);
    }
    k.poly(f, deck, [[-a.w, a.top * 0.8, a.z], [a.w, a.top * 0.8, a.z], [b.w, b.top * 0.8, b.z], [-b.w, b.top * 0.8, b.z]], i % 2 ? 1 : 0.93);
  }
  const stern = ribs[0];
  k.poly(f, tint, [[-stern.w, stern.top, stern.z], [stern.w, stern.top, stern.z], [stern.w * 0.75, -0.4, stern.z * 0.94], [-stern.w * 0.75, -0.4, stern.z * 0.94]], 0.8);
}
export function skiff(k: Shapes, f: Frame, tint: string) {
  hull(k, f, 6, 1.7, 0.6, tint);
  for (const z of [-0.8, 0.6, 1.9]) k.box(f, 0, 0.55, z, 1.4, 0.09, 0.35, TINT.wood);
  for (const v of [-1, 1]) k.beam(f, [v * 0.5, 0.78, -1], [v * -1.6, 0.7, 1.4], 0.09, TINT.plank);
}
export function sailboat(k: Shapes, f: Frame, tint: string, hullTint = TINT.milk) {
  hull(k, f, 7, 2.1, 0.8, hullTint, TINT.plank, tint);
  k.pillar(f, 0, 0.5, -0.4, 0.08, 9.6, TINT.wood, 0.05, 5);
  const top = 9.8, bulge = 0.7;
  k.poly(f, TINT.milk, [[0, 1.6, -0.3], [bulge, 1.7, 3.2], [bulge * 0.5, 6.8, 1.05], [0, 6.8, -0.35]]);
  k.poly(f, tint, [[0, 6.8, -0.35], [bulge * 0.5, 6.8, 1.05], [0, top, -0.4]]);
  k.poly(f, tint, [[0, 1.5, -3.3], [bulge * 0.7, 1.5, -0.7], [0, 7.8, -0.45]], 0.94);
  k.beam(f, [0, 1.55, -0.4], [bulge, 1.65, 3.3], 0.1, TINT.wood);
  person(k, shift(f, -0.4, 0.4, 2), 0, 0, { top: tint, scale: 0.85 });
}
export function trawler(k: Shapes, f: Frame, tint: string) {
  hull(k, f, 11, 3.6, 1.5, tint);
  k.box(f, 0, 1.2, 2.2, 2.3, 2.4, 2.6, TINT.milk);
  k.box(f, 0, 2.5, 2.2, 2.4, 0.75, 2.7, TINT.glass);
  k.box(f, 0, 3.6, 2.2, 2.9, 0.2, 3.2, tint);
  k.pillar(f, 0, 3.8, 2.8, 0.3, 1.1, TINT.dark, 0.3, 7);
  k.pillar(f, 0, 1, -1, 0.1, 6.6, TINT.wood, 0.06, 5);
  k.beam(f, [0, 2.6, -1], [0, 5.4, 2.4], 0.1, TINT.wood);
  for (const z of [-5, 5]) k.beam(f, [0, 7.4, -1], [0, 1.6, z], 0.04, TINT.dark);
  for (let i = 0; i < 5; i++) k.poly(f, TEAM[i], [[0, 7 - i, -1.5 - i * 0.65], [0, 6.4 - i, -1.9 - i * 0.65], [0, 6 - i, -1.4 - i * 0.65]]);
  for (let i = 0; i < 4; i++) k.box(f, -0.8 + (i % 2) * 1.1, 1.2, -2.8 + Math.floor(i / 2), 0.9, 0.55, 0.8, i % 2 ? TINT.blue : TINT.orange);
  for (let i = 0; i < 4; i++) for (const v of [-1, 1]) k.ball(f, v * 1.85, 0.9, -2 + i * 1.7, 0.3, TINT.orange, 0.34, 6, 4);
}
export function barge(k: Shapes, f: Frame, tint: string, cargo: 'cabin' | 'flowers' = 'cabin') {
  hull(k, f, 15, 3.5, 1.1, TINT.dark, TINT.plank, TINT.brass);
  if (cargo === 'cabin') {
    k.box(f, 0, 1, 1, 2.7, 1.7, 9, tint);
    k.box(f, 0, 2.7, 1, 3, 0.18, 9.5, TINT.milk);
    for (let i = 0; i < 5; i++) for (const v of [-1, 1]) {
      k.box(f, v * 1.37, 1.6, -2.2 + i * 1.6, 0.05, 0.85, 1, TINT.milk);
      k.box(f, v * 1.41, 1.7, -2.2 + i * 1.6, 0.05, 0.65, 0.8, TINT.glass);
    }
    for (let i = 0; i < 4; i++) for (let n = 0; n < 4; n++) k.ball(f, -0.6 + (n % 2) * 1.2, 3.1, -2.6 + i * 2.1 + (n > 1 ? 0.6 : 0), 0.32, TEAM[(i + n) % 6], 0.3, 6, 3);
  } else for (let i = 0; i < 24; i++) k.ball(f, -1 + (i % 3), 1.3 + (i % 2) * 0.2, -4 + Math.floor(i / 3) * 1.1, 0.6, TEAM[Math.floor(i / 3) % 8], 0.55, 6, 3);
  k.pillar(f, 0.6, 2.8, 4.2, 0.18, 1, TINT.dark, 0.2, 6);
  person(k, shift(f, 0, 0.8, 6.4), 0, 0, { top: tint });
}
export function paddleSteamer(k: Shapes, f: Frame) {
  hull(k, f, 24, 6, 1.6, TINT.blue, TINT.plank, TINT.milk);
  k.box(f, 0, 1.4, 1.2, 5, 2.4, 15, TINT.milk);
  k.box(f, 0, 3.8, 1.2, 5.8, 0.2, 16.4, TINT.red);
  k.box(f, 0, 4, 1, 3.9, 2.2, 10, TINT.milk);
  k.box(f, 0, 6.2, 1, 4.8, 0.2, 11.4, TINT.red);
  k.box(f, 0, 6.4, -2, 2.5, 1.7, 2.6, TINT.milk);
  k.box(f, 0, 7, -2, 2.6, 0.8, 2.7, TINT.glass);
  k.roof(f, 0, 8.1, -2, 3, 0.7, 3, TINT.red, TINT.milk);
  for (const v of [-1, 1]) {
    for (let i = 0; i < 8; i++) k.box(f, v * 2.53, 2.2, -5 + i * 1.8, 0.06, 1, 1.1, TINT.glass);
    for (let i = 0; i < 5; i++) k.box(f, v * 1.98, 4.7, -2.8 + i * 1.9, 0.06, 0.95, 1.2, TINT.glass);
    for (let i = 0; i < 9; i++) k.pillar(f, v * 2.75, 4, -6.4 + i * 1.95, 0.05, 1, TINT.brass, 0.05, 4);
    k.beam(f, [v * 2.75, 5, -6.8], [v * 2.75, 5, 9.2], 0.08, TINT.brass);
    k.pillar(f, v * 1.2, 6.4, 1.6, 0.42, 4, TINT.dark, 0.42, 9);
    k.pillar(f, v * 1.2, 9, 1.6, 0.45, 0.7, TINT.red, 0.45, 9);
    k.pillar(f, v * 1.2, 10.3, 1.6, 0.45, 0.35, TINT.brass, 0.62, 9);
    wheel(k, f, v * 3.3, 1.6, 0.5, 2.3, TINT.red, TINT.brass, 0.9);
  }
  for (let i = 0; i < 9; i++) person(k, shift(f, -2.4, 3.95, -5 + i * 1.6), 0, 0, { top: TEAM[i % 8], cheer: i % 3 === 0, scale: 0.9 });
  for (let i = 0; i < 12; i++) k.poly(f, TEAM[i % 5], [[0, 8.8 - i * 0.45, -3 - i * 0.62], [0, 8.5 - i * 0.45, -3.6 - i * 0.62], [0, 7.9 - i * 0.45, -3.2 - i * 0.62]]);
}

/** A crew of four and a cox, rowing. The oars swing, driven by the seconds. */
function shell(k: Shapes, f: Frame, tint: string) {
  hull(k, f, 14, 0.95, 0.42, tint, TINT.plank, TINT.milk);
  for (let i = 0; i < 6; i++) {
    const z = -3.6 + i * 1.5;
    k.box(f, 0, 0.45, z, 0.4, 0.62, 0.32, i % 2 ? TINT.milk : tint);
    k.ball(f, 0, 1.28, z, 0.18, i % 3 ? '#e0a37e' : '#8d5a3f', 0.2, 6, 4);
    for (const v of [-1, 1]) k.beam(f, [0, 0.9, z], [v * 0.6, 0.72, z - 0.55], 0.12, TINT.milk);
  }
}
function oars(k: Shapes, f: Frame, tint: string) {
  for (let i = 0; i < 6; i++) for (const v of [-1, 1]) {
    const z = -4.1 + i * 1.5;
    k.beam(f, [v * 0.45, 0.72, z], [v * 3.4, 0.12, z], 0.07, TINT.milk);
    k.box(f, v * 3.6, 0.02, z, 0.75, 0.24, 0.12, tint);
  }
}
/** Rowing boats that race the rider: they keep level while the rider covers the course. */
export function race(k: Kit, from: number, to: number, lanes: readonly number[], tints: readonly string[]) {
  lanes.forEach((x, i) => {
    const points = line(from, to, 6, (d) => k.afloat(d, x).base), span = to - from;
    const where = (seconds: number, gap: number) => (-gap - from + 34 - i * 9 + Math.sin(seconds * 0.35 + i * 2) * 7) / span;
    travel(k, points, (s, o) => { shell(s, o, tints[i]); oars(s, o, tints[i]); }, (seconds, gap) => Math.max(0.001, Math.min(0.999, where(seconds, gap))),
      (object, seconds) => { object.position.z += Math.sin(seconds * 3.4) * 0.35; object.rotation.x = Math.sin(seconds * 3.4) * 0.012; object.rotation.z = Math.sin(seconds * 1.7 + i) * 0.03; });
  });
}
export function cruise(k: Kit, from: number, to: number, x: number, build: (s: Shapes, o: Frame) => void, period: number, start = 0, tilt = 0.03) {
  const points = line(from, to, 8, (d) => k.afloat(d, x).base);
  travel(k, points, build, (seconds) => loop(seconds, period, start), (object, seconds) => {
    object.position.y += Math.sin(seconds * 1.1 + start * 9) * 0.08;
    object.rotation.z = Math.sin(seconds * 0.9 + start * 7) * tilt;
  });
}
export function moored(k: Kit, along: number, x: number, build: (s: Shapes, o: Frame) => void, turn = 0) {
  const phase = k.random() * 6;
  k.moving(k.afloat(along, x, turn), build, (object, seconds) => {
    object.position.y = Math.sin(seconds * 1.2 + phase) * 0.09;
    object.rotation.z = Math.sin(seconds * 0.8 + phase) * 0.035;
  });
}
