import type { Frame, Kit, Shapes } from './kit';
import { line, loop, pick, shift, smoothstep, TINT, travel } from './riverside-parts';

type Coat = { body: string; patch?: string; head?: string; legs?: string };
/** Any four-legged animal, facing -z. `size` is its height at the shoulder. */
export function beast(k: Shapes, f: Frame, size: number, coat: Coat, o: { graze?: boolean; horns?: boolean; mane?: string; neck?: number; tail?: string } = {}) {
  const { body, patch, head = body, legs = body } = coat, g = shift(f, 0, 0, 0, 0, size);
  for (const x of [-0.18, 0.18]) for (const z of [-0.45, 0.42]) k.beam(g, [x, 0, z], [x, 0.55, z], 0.13, legs, 0.17);
  k.ball(g, 0, 0.78, 0, 0.34, body, 0.3, 7, 4);
  k.box(g, 0, 0.52, 0, 0.5, 0.46, 1.05, body);
  k.ball(g, 0, 0.76, 0.42, 0.29, body, 0.27, 7, 4);
  k.ball(g, 0, 0.78, -0.44, 0.27, body, 0.27, 7, 4);
  if (patch) for (const [x, y, z, r] of [[-0.27, 0.8, 0.2, 0.17], [0.27, 0.75, -0.2, 0.18], [-0.24, 0.72, -0.35, 0.14], [0.2, 0.85, 0.38, 0.17]]) k.ball(g, x * 0.72, y + 0.05, z, r * 1.12, patch, r, 6, 4);
  const neck = o.neck ?? 0.25, y = o.graze ? 0.22 : 0.95 + neck, z = o.graze ? -0.95 : -0.62 - neck * 0.6;
  k.beam(g, [0, 0.85, -0.45], [0, y, z], 0.26, body, 0.18);
  k.box(g, 0, y - 0.13, z - 0.12, 0.21, 0.24, 0.42, head);
  k.box(g, 0, y - 0.13, z - 0.36, 0.17, 0.15, 0.1, '#e9a99a');
  for (const v of [-1, 1]) {
    k.beam(g, [v * 0.08, y + 0.08, z], [v * 0.2, y + 0.18, z + 0.03], 0.07, body);
    if (o.horns) k.beam(g, [v * 0.07, y + 0.1, z], [v * 0.15, y + 0.34, z + 0.1], 0.045, TINT.milk, 0.02);
  }
  if (o.mane) for (let i = 0; i < 4; i++) k.ball(g, 0, 0.98 + (y - 0.85) * i * 0.24, -0.38 + (z + 0.45) * i * 0.28, 0.12, o.mane, 0.15, 5, 3);
  k.beam(g, [0, 0.88, 0.62], [0, 0.35, 0.78], 0.06, o.tail ?? o.mane ?? body, 0.12);
}
export const COW: Coat = { body: '#fff5e4', patch: '#3b3033' };
export const BROWN_COW: Coat = { body: '#b8693b', patch: '#fff0d6' };
export const HORSE: Coat = { body: '#9a5a35', legs: '#6d3f2b' };

export function herd(k: Kit, along: number, x: number, count: number, spread: number, size = 1.35, coats: readonly Coat[] = [COW, BROWN_COW], horns = true) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + (k.random() - 0.5) * spread, x + Math.sign(x) * k.random() * spread * 0.5, k.random() * 6.3);
    beast(k, f, size * (0.85 + k.random() * 0.25), pick(k, coats), { graze: k.random() < 0.6, horns });
  }
}
export function sheep(k: Shapes, f: Frame, dark = false) {
  for (const x of [-0.18, 0.18]) for (const z of [-0.3, 0.3]) k.beam(f, [x, 0, z], [x, 0.5, z], 0.09, '#3b3033');
  k.ball(f, 0, 0.75, 0, 0.48, dark ? '#6b5a55' : '#fff8ea', 0.4, 7, 4);
  k.ball(f, 0, 0.82, 0.3, 0.38, dark ? '#74625c' : '#fffdf4', 0.34, 7, 4);
  k.ball(f, 0, 0.95, -0.52, 0.2, '#3b3033', 0.24, 6, 4);
}
/** Animals galloping beside the road when the rider comes near. */
export function gallop(k: Kit, from: number, to: number, x: number, build: (s: Shapes, o: Frame) => void, lead = 30, hop = 0.35, pace = 9) {
  const points = line(from, to, 4, (d) => k.ground(d, x).base), span = to - from;
  travel(k, points, build, (_, gap) => Math.max(0.001, Math.min(0.999, (-gap - from + lead) / span)), (object, seconds) => {
    object.position.y += Math.abs(Math.sin(seconds * pace)) * hop;
    object.rotation.x = Math.sin(seconds * pace) * 0.09;
  });
}

/** Wings raised in a V; squashing the bird up and down flaps them. */
export function bird(k: Shapes, f: Frame, span: number, tint: string, tip = tint, neck = 0) {
  const g = shift(f, 0, 0, 0, 0, span / 2);
  k.ball(g, 0, 0, 0, 0.13, tint, 0.1, 6, 4);
  k.beam(g, [0, 0, 0.42], [0, 0, -0.28], 0.14, tint, 0.1);
  if (neck) k.beam(g, [0, 0, -0.2], [0, 0.03, -0.3 - neck], 0.07, tint, 0.05);
  k.beam(g, [0, 0.03, -0.28 - neck], [0, 0, -0.48 - neck], 0.07, TINT.orange, 0.01);
  for (const v of [-1, 1]) {
    k.poly(g, tint, [[v * 0.05, 0.03, -0.18], [v * 0.55, 0.4, -0.2], [v * 0.55, 0.4, 0.1], [v * 0.05, 0.03, 0.22]]);
    k.poly(g, tip, [[v * 0.55, 0.4, -0.2], [v, 0.55, 0.12], [v * 0.55, 0.4, 0.1]]);
  }
}
/** Birds that wheel round a point in the air. */
export function gulls(k: Kit, along: number, x: number, up: number, count = 6, radius = 9, tint = '#ffffff') {
  const spots = Array.from({ length: count }, (_, i) => ({ a: (i * 6.3) / count + k.random(), r: radius * (0.5 + k.random() * 0.6), y: k.random() * 0.8, size: 1.3 + k.random() * 0.7 }));
  k.moving(k.ground(along, x, 0, up), (s, o) => {
    for (const { a, r, y, size } of spots) bird(s, shift(o, Math.cos(a) * r, y, Math.sin(a) * r, a + Math.PI), size, tint, '#8a9aa3');
  }, (object, seconds) => { object.rotation.y = seconds * 0.45; object.scale.y = 0.45 + 0.75 * Math.sin(seconds * 6); object.position.y = Math.sin(seconds * 0.5) * 1.4; });
}
/** A flock that rests on the ground and takes off over the road as the rider arrives. */
export function takeoff(k: Kit, along: number, x: number, count: number, span: number, tint: string, tip: string, neck = 0, starts = 75) {
  const f = k.ground(along, x);
  for (const wave of [0, 1]) {
    const spots = Array.from({ length: count }, () => [(k.random() - 0.5) * 12, k.random() * 1.6, (k.random() - 0.5) * 16, span * (0.8 + k.random() * 0.4)]);
    k.moving(f, (s, o) => { for (const [px, py, pz, size] of spots) bird(s, shift(o, px, py + 0.5, pz, (px + pz) * 0.05), size, tint, tip, neck); }, (object, seconds, gap) => {
      const flown = smoothstep(starts + wave * 12 - gap, 0, 90);
      object.position.set(-flown * 14, flown * 19 + Math.sin(seconds + wave) * flown, -flown * 62);
      object.scale.y = flown > 0.005 ? 0.35 + 0.95 * Math.sin(seconds * 8 + wave * 2) : 0.3;
    });
  }
}
/** Birds in a V, crossing the sky along the road. */
export function skein(k: Kit, x: number, up: number, tint = '#fff8ea', from = -60, to = 200) {
  travel(k, line(from, to, 20, (d) => k.ground(d, x, 0, up).base), (s, o) => {
    for (let i = 0; i < 9; i++) bird(s, shift(o, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.9, 0, Math.ceil(i / 2) * 2.1), 3, tint, TINT.dark, 0.4);
  }, (seconds) => loop(seconds, 26), (object, seconds) => { object.scale.y = 0.35 + 0.95 * Math.sin(seconds * 5); });
}

export function swan(k: Shapes, f: Frame, size = 1, tint = '#ffffff') {
  const g = shift(f, 0, 0, 0, 0, size);
  k.ball(g, 0, 0.25, 0, 0.42, tint, 0.36, 7, 4);
  k.ball(g, 0, 0.36, 0.38, 0.34, tint, 0.3, 7, 4);
  k.beam(g, [0, 0.4, -0.3], [0, 1, -0.55], 0.16, tint, 0.12);
  k.beam(g, [0, 1, -0.55], [0, 1.22, -0.72], 0.13, tint, 0.15);
  k.beam(g, [0, 1.2, -0.75], [0, 1.1, -1.02], 0.11, TINT.orange, 0.04);
}
export function heron(k: Shapes, f: Frame, size = 1) {
  const g = shift(f, 0, 0, 0, 0, size);
  for (const x of [-0.12, 0.12]) k.beam(g, [x, 0, x], [x, 1, 0], 0.05, '#c58a3f');
  k.ball(g, 0, 1.25, 0.1, 0.27, '#93a9b6', 0.24, 7, 4);
  k.beam(g, [0, 1.25, 0.1], [0, 1.05, 0.75], 0.24, '#5f7a8b', 0.05);
  k.beam(g, [0, 1.35, -0.1], [0, 1.75, -0.36], 0.12, '#eef3f0', 0.09);
  k.beam(g, [0, 1.75, -0.36], [0, 2.2, -0.24], 0.09, '#eef3f0');
  k.ball(g, 0, 2.25, -0.3, 0.13, '#eef3f0', 0.11, 6, 4);
  k.beam(g, [0, 2.25, -0.4], [0, 2.17, -0.92], 0.08, TINT.brass, 0.02);
}
export function hare(k: Shapes, f: Frame, size = 1, tint = '#b98a5c') {
  const g = shift(f, 0, 0, 0, 0, size);
  k.ball(g, 0, 0.32, 0.1, 0.24, tint, 0.26, 6, 4);
  k.ball(g, 0, 0.6, -0.18, 0.16, tint, 0.15, 6, 4);
  k.ball(g, 0, 0.3, 0.36, 0.09, '#fff8ea', 0.09, 5, 3);
  for (const v of [-1, 1]) k.beam(g, [v * 0.06, 0.7, -0.15], [v * 0.11, 1.08, -0.05], 0.09, tint, 0.05);
}
export function dog(k: Shapes, f: Frame, tint = '#2f2b33') {
  beast(k, f, 0.6, { body: tint, patch: '#fff5e4', head: tint, legs: '#fff5e4' }, { neck: 0.12, tail: '#fff5e4' });
}
/** A pair of swans with cygnets behind, drifting along the bank. */
export function swans(k: Kit, x: number, cygnets: number, start = 0.3) {
  travel(k, line(-40, 40, 8, (d) => k.afloat(d, x).base), (s, o) => {
    swan(s, shift(o, -0.8, 0, 0), 1.3);
    swan(s, shift(o, 1.1, 0, 0.9), 1.2);
    for (let i = 0; i < cygnets; i++) swan(s, shift(o, Math.sin(i * 2) * 0.4, 0, 3 + i * 1.3), 0.6, '#b9ada1');
  }, (seconds) => loop(seconds, 60, start), (object, seconds) => { object.position.y += Math.sin(seconds * 1.5) * 0.05; });
}
