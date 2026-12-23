import type { Vector3 } from 'three';
import type { Frame, Kit, Shapes } from './kit';
import { crag, diamond, disc, hue, hull, pine, settle, shifted, triple, wheel, world, type Place } from './lakeside-parts';
import { house, person } from './props';

const { sin, cos, PI } = Math;

type SailLook = { scale?: number; main?: string; jib?: string; hullTint?: string };
/** A sailing boat with its sails broadside to the road, rocking on the water. */
export function sail(k: Kit, o: SailLook & { x: number; along?: number }) {
  const { x, along = 0, scale: s = 1, main = hue.scarlet, jib = main, hullTint = hue.navy } = o;
  const phase = Math.abs(x + along);
  k.moving(k.afloat(along, x, 0.35), (b, f0) => {
    const f: Frame = (u, y, v) => f0(u * s, y * s, v * s);
    hull(b, f, { length: 7, beam: 2.2, side: 0.75, tint: hullTint, band: main });
    b.box(f, -0.4, 0.55, 0, 2.2, 0.6, 1.3, hue.cream);
    b.box(f, -0.4, 0.75, 0.67, 1.4, 0.22, 0.05, hue.navy);
    b.pillar(f, 0.7, 0.5, 0, 0.1, 10, hue.plank, 0.05, 6, false);
    b.beam(f, [0.7, 1.7, 0], [-3.2, 1.6, 0.25], 0.1, hue.plank);
    // The cloth bellies away from the wind in three bands.
    const leech = (t: number, v: number): [number, number, number] => [0.6 - 3.7 * (1 - t), 1.85 + 8.2 * t, v * (1 - t)];
    const luff = (t: number): [number, number, number] => [0.62, 1.85 + 8.2 * t, 0];
    const bands = [0, 0.3, 0.6, 0.82, 1];
    for (let i = 0; i < 4; i++) b.quad([hue.cream, '#fff6df', main, main][i], f(...luff(bands[i])), f(...leech(bands[i], 0.5)), f(...leech(bands[i + 1], 0.5)), f(...luff(bands[i + 1])));
    b.poly(f, jib, [[3.4, 1.1, 0], [0.9, 1.6, 0.6], [0.78, 8.6, 0]]);
    b.poly(f, hue.gold, [[0.7, 10.5, 0], [0.7, 10.1, 0], [-0.7, 10.35, 0.15]]);
    person(b, f, -1.7, 0.2, { top: hue.gold, y: 0.35, scale: 0.9 });
  }, (boat, t) => {
    boat.rotation.x = 0.045 * sin(1.4 * t + phase);
    boat.rotation.z = 0.03 * sin(0.9 * t + phase);
    boat.position.y = 0.12 * sin(1.1 * t + phase);
  });
  wake(k, k.afloat(along, x), 4 * s, 1.6 * s);
}

/** Thin curls of foam around something on the water. */
export function wake(k: Shapes, f: Frame, length: number, width: number) {
  for (const v of [-1, 1]) for (let i = 0; i < 2; i++) k.poly(f, '#cfe6dc', [[length * 0.6 - i, 0.08, v * width * 0.5], [-length * 0.7 - i * 1.6, 0.08, v * (width + i * 0.9)], [-length * 0.5 - i * 1.6, 0.08, v * (width * 0.85 + i * 0.9)]]);
}

export function buoys(k: Kit, x: number, count = 5) {
  for (let i = 0; i < count; i++) {
    const f = k.afloat((i - count / 2) * 5, x + (i % 2) * 1.5);
    k.ball(f, 0, 0.25, 0, 0.5, i % 2 ? hue.scarlet : hue.ochre, 0.5, 8, 5);
    k.box(f, 0, 0.7, 0, 0.12, 0.5, 0.12, hue.cream);
  }
}

/** The lighthouse, or a stone beacon on the headland. */
export function lighthouse(k: Kit, f: Place, o: { h?: number; body?: string; belt?: string; islet?: number } = {}) {
  const { h = 18, body = '#fff0d2', belt = hue.red, islet = 8 } = o;
  if (islet) {
    k.pillar(f, 0, -6, 0, islet * 1.2, 7, hue.slate, islet, 7);
    k.pillar(f, 0.5, 0.8, 0, islet * 0.85, 1.3, '#94796c', islet * 0.55, 7);
    for (let i = 0; i < 5; i++) crag(k, f, islet * 0.8 * cos(i * 1.4), islet * 0.8 * sin(i * 1.4), 1.8, 1.5);
    house(k, shifted(f, -islet * 0.38, 1.6, islet * 0.3), { w: 3.4, depth: 4.2, h: 2.6, wall: hue.red });
  }
  const y = islet ? 1.8 : -1, radius = (t: number) => (3 - 1.25 * t) * (h / 18);
  const bands = [body, body, belt, body, belt, body];
  bands.forEach((tint, i) => k.pillar(f, 0, y + (i * h) / 6, 0, radius(i / 6), h / 6, tint, radius((i + 1) / 6), 12));
  for (let i = 0; i < 3; i++) k.glow(() => k.box(f, (i - 1) * 0.3, y + h * (0.22 + i * 0.24), radius(0.2 + i * 0.24) + 0.02, 0.6, 1, 0.15, hue.light));
  k.box(f, 0, y, radius(0) - 0.05, 1.3, 2.3, 0.25, hue.navy);
  const top = y + h;
  k.pillar(f, 0, top - 0.7, 0, radius(1), 0.7, hue.navy, radius(1) * 1.55, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6, b = a + PI / 6, r = radius(1) * 1.5;
    k.beam(f, [r * cos(a), top, r * sin(a)], [r * cos(a), top + 0.95, r * sin(a)], 0.07, hue.cream);
    k.beam(f, [r * cos(a), top + 0.95, r * sin(a)], [r * cos(b), top + 0.95, r * sin(b)], 0.07, hue.cream);
  }
  k.glow(() => k.pillar(f, 0, top, 0, radius(1) * 0.68, 2.6, '#ffdf87', radius(1) * 0.68, 8));
  for (let i = 0; i < 8; i++) k.beam(f, [radius(1) * 0.72 * cos(i * PI / 4), top, radius(1) * 0.72 * sin(i * PI / 4)], [radius(1) * 0.72 * cos(i * PI / 4), top + 2.6, radius(1) * 0.72 * sin(i * PI / 4)], 0.1, hue.navy);
  k.pillar(f, 0, top + 2.6, 0, radius(1) * 1.05, 1.8, belt, 0.1, 10);
  k.ball(f, 0, top + 4.5, 0, 0.25, hue.gold, 0.25, 6, 4);
  k.moving(shifted(f, 0, top + 1.3, 0), (s, p) => s.glow(() => {
    for (const v of [-1, 1]) s.box(p, 0, -0.85, v * radius(1) * 0.75, 0.9, 1.7, 0.1, '#fffbe2');
  }), (lamp, t) => { lamp.rotation.y = 0.85 * t; });
}

/** A hot-air balloon that drifts. `up` is the height of its basket above the road. */
export function balloon(k: Kit, o: { x: number; up: number; along?: number; scale?: number; a?: string; b?: string; mark?: string }) {
  const { x, up, along = 0, scale: s = 1, a = hue.scarlet, b = hue.cream, mark = hue.gold } = o;
  const f = k.ground(along, x, 0, up - k.rise(along, x));
  const heights = [0, 2, 5, 9, 13, 16, 18, 19], radii = [1.6, 3, 5.6, 7, 7.2, 6, 3.7, 0], sides = 16;
  k.moving(f, (m, p0) => {
    const p: Frame = (u, y, v) => p0(u * s, y * s, v * s);
    const point = (i: number, r: number) => p(radii[r] * cos((i * 2 * PI) / sides), 5.7 + heights[r], radii[r] * sin((i * 2 * PI) / sides));
    for (let r = 0; r < 7; r++) for (let i = 0; i < sides; i++) {
      const tint = r === 3 ? ((i >> 1) % 2 ? mark : hue.cream) : (i >> 1) % 2 ? b : a;
      m.quad(tint, point(i, r), point(i + 1, r), point(i + 1, r + 1), point(i, r + 1), 0.86 + r * 0.02 - 0.08 * cos((i * 2 * PI) / sides));
    }
    for (const u of [-1, 1]) for (const v of [-1, 1]) m.beam(p, [u * 1.1, 1.6, v * 0.9], [u * 1.2, 5.8, v * 1], 0.07, hue.bark);
    m.box(p, 0, 0, 0, 2.5, 1.7, 2, '#a8703f');
    m.box(p, 0, 1.6, 0, 2.7, 0.2, 2.2, hue.bark);
    m.box(p, 0, 0.7, 0, 2.54, 0.2, 2.04, '#c98f52');
    person(m, p, -0.4, -0.3, { top: hue.scarlet, y: 0.6, cheer: true });
    person(m, p, 0.4, 0.4, { top: hue.gold, y: 0.6 });
    m.glow(() => m.pillar(p, 0, 3.4, 0, 0.35, 1.6, hue.light, 0, 6));
  }, (object, t) => {
    object.position.y = 3 * sin(0.23 * t + x);
    object.position.x = 5 * sin(0.12 * t + x);
  });
}

/** One stretch of the stone viaduct: parapets, coping and arches under it. */
export function viaductSpan(k: Kit, from: number, to: number) {
  const p = (d: number, side: number, up: number) => k.along(d, side, up);
  for (const side of [-1, 1]) {
    for (let d = from; d < to; d += 2) {
      for (const x of [3.65, 4.25]) k.quad((d / 2) % 2 ? hue.stone : '#99857c', p(d, side * x, -1.1), p(d + 2, side * x, -1.1), p(d + 2, side * x, 0.66), p(d, side * x, 0.66));
      k.quad('#e2cfae', p(d, side * 3.58, 0.66), p(d + 2, side * 3.58, 0.66), p(d + 2, side * 4.35, 0.66), p(d, side * 4.35, 0.66));
      k.quad('#cbb596', p(d, side * 3.58, 0.5), p(d + 2, side * 3.58, 0.5), p(d + 2, side * 3.58, 0.66), p(d, side * 3.58, 0.66));
    }
    for (let d = from; d < to; d += 16) {
      const mid = d + 8;
      for (let i = 0; i < 8; i++) {
        const arch = (n: number): [number, number] => [mid - 6 * cos((n * PI) / 8), -7.1 + 6 * sin((n * PI) / 8)];
        const [a, ya] = arch(i), [b, yb] = arch(i + 1);
        k.quad(i % 2 ? '#a08d82' : hue.stone, p(a, side * 4.3, ya), p(b, side * 4.3, yb), p(b, side * 4.3, -1), p(a, side * 4.3, -1));
      }
      k.quad(hue.stone, p(d - 2, side * 4.35, -11), p(d + 2, side * 4.35, -11), p(d + 2, side * 4.35, -1), p(d - 2, side * 4.35, -1));
      k.box(shifted(k.road(d), side * 3.95, 0.66, 0), 0, 0, 0, 0.75, 0.4, 0.75, '#e2cfae');
      // Lamps stand on the outside of the bend, as the camera swings over the inside.
      const outside = k.road(d + 8).yaw < k.road(d - 8).yaw ? -1 : 1;
      if (side !== outside) continue;
      const base = p(d, side * 4.1, 0.66), top = p(d, side * 4.1, 4.6), hook = p(d, side * 3.72, 4.75);
      k.beam(world, triple(base), triple(top), 0.12, hue.navy, 0.09);
      k.beam(world, triple(top), triple(hook), 0.09, hue.navy);
      const lamp: Frame = (x, y, z) => hook.clone().add(world(x, y, z));
      k.glow(() => k.pillar(lamp, 0, -0.62, 0, 0.13, 0.42, hue.light, 0.2, 6));
      k.pillar(lamp, 0, -0.2, 0, 0.3, 0.3, hue.navy, 0.05, 6);
    }
  }
}

/** Square stone towers with copper roofs on both sides. */
export function causewayTowers(k: Kit, along: number) {
  for (const side of [-1, 1]) {
    const f = k.road(along), x = side * 11;
    k.box(f, x, -9, 0, 6, 8.6, 6, hue.slate);
    k.box(f, x, -0.6, 0, 4.6, 0.8, 4.6, '#99857c');
    k.box(f, x, 0, 0, 2.6, 7, 2.6, hue.stone);
    for (const y of [0.2, 3.4, 6.7]) k.box(f, x, y, 0, 2.9, 0.35, 2.9, '#c9b397');
    k.glow(() => { for (const y of [1.5, 4.5]) k.box(f, x, y, 1.33, 0.45, 1.5, 0.08, hue.light); });
    k.pillar(f, x, 7.05, 0, 2.3, 3.4, '#4f8f80', 0, 4);
    k.ball(f, x, 10.6, 0, 0.25, hue.gold, 0.3, 6, 4);
  }
}

/** A hanging plank bridge high over the road, tied to both walls of the gorge. */
export function hangingBridge(k: Kit, along: number) {
  const at = (t: number) => {
    const reach = 23, x = reach * t, left = k.ground(along, -reach).base.y, right = k.ground(along, reach).base.y;
    const end = Math.max(13.5, t < 0 ? left : right), p = k.road(along)(x, 12 + (end - 12) * t * t, 0);
    return p;
  };
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const a = at(-1 + (2 * i) / steps), b = at(-1 + (2 * (i + 1)) / steps);
    const wide = (p: Vector3, z: number, y: number): [number, number, number] => [p.x, p.y + y, p.z + z];
    k.quad(i % 2 ? hue.plank : '#8f5636', world(...wide(a, -0.7, 0)), world(...wide(b, -0.7, 0)), world(...wide(b, 0.7, 0)), world(...wide(a, 0.7, 0)));
    for (const z of [-0.7, 0.7]) {
      k.beam(world, wide(a, z, 1.2), wide(b, z, 1.2), 0.1, hue.navy);
      k.beam(world, wide(a, z, 0), wide(b, z, 0), 0.14, hue.bark);
      k.beam(world, wide(a, z, 0), wide(a, z, 1.2), 0.06, hue.wood);
    }
  }
  const middle = at(-0.08), f = shifted(k.road(along), 0, 0, 0);
  person(k, (x, y, z) => middle.clone().add(f(z, y, x)).sub(f.base), 0, 0, { top: hue.scarlet, cheer: true });
}

/** Two gondolas on their own ropes, high above the road. */
export function cableCars(k: Kit) {
  const f = k.road(0), ropeAt = (x: number) => 22 + x / 8;
  for (const side of [-1, 1]) {
    const x = side * 24, top = ropeAt(x) + 0.6;
    const foot = Math.min(k.ground(0, x).base.y - f.base.y, 0) - 3;
    for (const z of [-3.6, 3.6]) {
      k.beam(f, [x - 1.8, foot, z * 1.25], [x, top, z], 0.8, hue.navy, 0.45);
      k.beam(f, [x + 1.8, foot, z * 1.25], [x, top, z], 0.8, hue.navy, 0.45);
    }
    k.beam(f, [x, top, -4.4], [x, top, 4.4], 0.7, hue.cream);
    k.beam(f, [x, top - 5, -3.9], [x, top - 5, 3.9], 0.35, hue.cream);
    for (const z of [-2.8, 2.8]) wheel(k, f, x, top - 0.5, z, 0.55, 0.3, hue.gold, hue.navy, 'z');
  }
  for (const z of [-2.8, 2.8]) for (const y of [0, 0.35]) k.beam(f, [-46, ropeAt(-46) + y, z], [46, ropeAt(46) + y, z], 0.09, hue.navy);
  [hue.scarlet, hue.gold].forEach((tint, i) => k.moving(shifted(f, 0, 0, i ? 2.8 : -2.8), (s, p) => gondola(s, p, tint), (car, t) => {
    const x = (i ? -1 : 1) * 34 * sin(0.17 * t);
    car.position.set(x, ropeAt(x) - 6.4, 0);
    car.rotation.z = 0.03 * sin(t * 0.9 + i);
  }));
}

/** A cabin with its floor at y 0 and the rope at 6.4. */
export function gondola(k: Shapes, f: Frame, tint: string) {
  k.box(f, 0, 0, 0, 3.8, 0.35, 3.3, hue.navy);
  k.box(f, 0, 0.35, 0, 4.4, 1.05, 3.8, tint);
  k.box(f, 0, 1.4, 0, 4.2, 1.5, 3.6, '#2c4a5c');
  k.box(f, 0, 2.85, 0, 4.4, 0.55, 3.8, tint);
  k.box(f, 0, 3.4, 0, 3.6, 0.35, 3, hue.cream);
  for (const x of [-2.15, -0.72, 0.72, 2.15]) for (const z of [-1.85, 1.85]) k.box(f, x, 1.4, z, 0.16, 1.5, 0.1, hue.cream);
  for (const x of [-2.15, 2.15]) for (const z of [-0.6, 0.6]) k.box(f, x, 1.4, z, 0.1, 1.5, 0.14, hue.cream);
  diamond(k, f, 0, 0.42, 1.94, 1.5, 0.92, tint);
  for (const x of [-1.4, 0, 1.4]) k.ball(f, x, 1.95, 1.2, 0.24, '#e0a37e', 0.28, 6, 4);
  k.beam(f, [0, 3.7, 0], [0, 6.4, 0], 0.22, hue.navy);
  for (const x of [-0.7, 0.7]) wheel(k, f, x, 6.5, 0, 0.3, 0.25, hue.gold, hue.navy, 'z');
  k.beam(f, [-0.9, 6.3, 0], [0.9, 6.3, 0], 0.2, hue.navy);
}

/** The timber gate at the top of the climb. */
export function summitGate(k: Kit) {
  const f = k.road(0);
  for (const x of [-6, 6]) {
    k.box(f, x, -1.5, 0, 0.65, 12, 0.65, hue.wood);
    k.box(f, x, 2, 0, 0.78, 4, 0.78, hue.red);
    for (const y of [1.9, 6]) k.box(f, x, y, 0, 0.86, 0.25, 0.86, hue.gold);
    k.box(f, x, -1.5, 0, 1.3, 2.1, 1.3, hue.stone);
  }
  k.box(f, 0, 8, 0, 13.4, 2.2, 0.55, hue.wood);
  for (const y of [7.85, 10.2]) k.box(f, 0, y, 0, 14, 0.25, 0.75, hue.cream);
  k.poly(f, hue.wood, [[-7.2, 10.45, 0], [7.2, 10.45, 0], [0, 13.4, 0]]);
  for (const v of [-1, 1]) {
    k.quad(hue.navy, f(v * 7.8, 10.3, -1), f(v * 7.8, 10.3, 1), f(0, 13.6, 1), f(0, 13.6, -1));
    for (let i = 0; i < 6; i++) {
      const x = v * (3.6 + i * 0.5), y = 8.2;
      k.poly(f, i % 2 ? hue.cream : hue.scarlet, [[v * 3.4, y, 0.3], [x, 10.1, 0.3], [x + v * 0.5, 10.1, 0.3]]);
    }
  }
  // Mountains in gold under the gable.
  k.poly(f, hue.gold, [[-2.6, 10.5, 0.06], [2.6, 10.5, 0.06], [0, 12.8, 0.06]]);
  k.poly(f, hue.snow, [[-0.8, 12.1, 0.1], [0.8, 12.1, 0.1], [0, 12.8, 0.1]]);
  k.poly(f, hue.ochre, [[1.2, 10.5, 0.08], [4.2, 10.5, 0.08], [2.7, 11.7, 0.08]]);
  k.poly(f, hue.ochre, [[-4.2, 10.5, 0.08], [-1.2, 10.5, 0.08], [-2.7, 11.7, 0.08]]);
  k.sign(f, 0, 9.1, 0.34, 6.5, 1.75, 'Summit');
}

export function lodge(k: Kit, f: Place) {
  k.box(f, 0, -5, 0, 12.4, 6, 12.4, hue.stone);
  k.box(f, 0, 1, 0, 12, 2.9, 12, hue.wood);
  k.box(f, 0, 3.9, 0, 11.4, 5, 11.4, '#8f5233');
  k.roof(f, 0, 8.9, 0, 14, 4.6, 14.5, hue.snow, '#8f5233', 'x');
  k.roof(f, 0, 8.6, 0, 14.2, 4.6, 14.7, hue.bark, '#8f5233', 'x');
  k.poly(f, '#8f5233', [[-5.7, 8.9, 5.75], [5.7, 8.9, 5.75], [5.7, 9, 5.75], [-5.7, 9, 5.75]]);
  for (const [y, reach] of [[3.7, 14.2], [6.4, 13.6]] as const) {
    k.box(f, 0, y, 0, reach, 0.22, reach, hue.plank);
    for (const v of [-1, 1]) {
      k.beam(f, [-reach / 2, y + 1, v * reach / 2], [reach / 2, y + 1, v * reach / 2], 0.14, hue.cream);
      k.beam(f, [v * reach / 2, y + 1, -reach / 2], [v * reach / 2, y + 1, reach / 2], 0.14, hue.cream);
    }
    for (let i = 0; i <= 10; i++) {
      const p = -reach / 2 + (i * reach) / 10;
      k.beam(f, [p, y, reach / 2], [p, y + 1, reach / 2], 0.1, hue.plank);
      k.beam(f, [-reach / 2, y, p], [-reach / 2, y + 1, p], 0.1, hue.plank);
    }
  }
  for (const [y, half] of [[1.6, 6.05], [4.4, 5.75], [7, 5.75]] as const) for (let i = -2; i <= 2; i++) {
    k.box(f, i * 2.2, y - 0.1, half, 1.3, 1.5, 0.06, hue.cream);
    k.box(f, -half, y - 0.1, i * 2.2, 0.06, 1.5, 1.3, hue.cream);
    for (const s of [-1, 1]) k.box(f, i * 2.2 + s * 0.8, y - 0.1, half + 0.02, 0.32, 1.5, 0.06, hue.scarlet);
    k.glow(() => { k.box(f, i * 2.2, y, half + 0.04, 1, 1.3, 0.06, hue.light); k.box(f, -half - 0.04, y, i * 2.2, 0.06, 1.3, 1, hue.light); });
  }
  for (const v of [-1, 1]) k.beam(f, [-6, 1.2, v * 6], [-7, 3.7, v * 6.8], 0.24, hue.bark);
  k.box(f, 2.5, 10.5, -2, 1.3, 4, 1.3, hue.stone);
}

/** A still mountain pool with dark stones around it. */
export function tarn(k: Kit, x: number) {
  const f = k.road(0), level = -1.8, rim = 18;
  const edge = (i: number, r: number): [number, number, number] => {
    const a = (i * 2 * PI) / rim, wobble = 1 + 0.08 * sin(a * 3) + 0.05 * sin(a * 5 + 1);
    return [x + 10 * r * wobble * cos(a), level, 14.5 * r * wobble * sin(a)];
  };
  for (let i = 0; i < rim; i++) {
    k.face(i % 3 ? '#32787f' : '#3a868b', 1, f(x, level, 0), f(...edge(i, 0.62)), f(...edge(i + 1, 0.62)));
    k.quad(i % 2 ? '#2b6b74' : '#317680', f(...edge(i, 0.62)), f(...edge(i + 1, 0.62)), f(...edge(i + 1, 1.12)), f(...edge(i, 1.12)));
    const [sx, , sz] = edge(i, 1.04), size = 0.7 + ((i * 7) % 5) * 0.28;
    k.pillar(f, sx, level - 2.6, sz, size * 1.5, 2.6 + size, [hue.slate, hue.stone, '#8a7f86'][i % 3], size * 0.8, 6);
  }
  for (let i = 0; i < 6; i++) k.poly(f, i % 2 ? '#ffe2b0' : '#8fc0be', [[x - 5 + i * 1.7, level + 0.04, -7 + i * 2.7], [x - 1 + i * 1.5, level + 0.04, -6.8 + i * 2.7], [x - 2 + i * 1.7, level + 0.04, -6.5 + i * 2.7]]);
}

/** One stretch of the snow gallery. The right is walled, the left is open between timber posts. */
export function gallerySpan(k: Kit, from: number, to: number, ends: { near?: boolean; far?: boolean } = {}) {
  const p = (d: number, side: number, up: number) => k.along(d, side, up);
  for (let d = from; d < to; d += 2) {
    for (let i = 0; i < 5; i++) k.quad(i % 2 ? '#8b5236' : '#a0643f', p(d, -10 + i * 4, 9), p(d + 2, -10 + i * 4, 9), p(d + 2, -6 + i * 4, 9), p(d, -6 + i * 4, 9), 0.9 + ((d / 2) & 1) * 0.08);
    k.quad(hue.bark, p(d, -10, 8.8), p(d + 2, -10, 8.8), p(d + 2, -10, 10.25), p(d, -10, 10.25));
    k.quad(hue.snow, p(d, -10.1, 10.25), p(d + 2, -10.1, 10.25), p(d + 2, -4, 10.7), p(d, -4, 10.7));
    k.quad('#e6e4e2', p(d, -4, 10.7), p(d + 2, -4, 10.7), p(d + 2, 5, 11.4), p(d, 5, 11.4));
    const bank = (n: number) => k.ground(n, 16)(0, 0.3, 0), high = (n: number) => k.ground(n, 21)(0, 0.4, 0);
    k.quad('#d6e2e7', p(d, 5, 11.4), p(d + 2, 5, 11.4), bank(d + 2), bank(d));
    k.quad(hue.stone, bank(d), bank(d + 2), high(d + 2), high(d));
    for (let row = 0; row < 5; row++) k.quad([hue.wood, '#8b5236', '#6b3c30'][(row + d / 2 + 60) % 3], p(d, 9.5, -0.6 + row * 1.94), p(d + 2, 9.5, -0.6 + row * 1.94), p(d + 2, 9.5, 1.34 + row * 1.94), p(d, 9.5, 1.34 + row * 1.94));
  }
  for (let d = from; d < to; d += 5) {
    k.beam(world, triple(p(d, -9.6, -2)), triple(p(d, -9.6, 9)), 0.55, hue.plank);
    k.beam(world, triple(p(d, 9.3, -1)), triple(p(d, 9.3, 9)), 0.4, hue.bark);
    k.beam(world, triple(p(d, -9.8, 8.62)), triple(p(d, 9.6, 8.62)), 0.6, hue.bark);
    for (const v of [-1, 1]) k.beam(world, triple(p(d, -9.6, 7.8)), triple(p(d + v * 1.2, -9.6, 8.9)), 0.2, hue.wood);
    if ((d - from) % 10 === 0) k.glow(() => k.quad(hue.light, p(d + 2, -0.16, 8.9), p(d + 4.4, -0.16, 8.9), p(d + 4.4, 0.16, 8.9), p(d + 2, 0.16, 8.9)));
  }
  for (const d of [...(ends.near ? [from] : []), ...(ends.far ? [to] : [])]) {
    const f = k.road(d);
    for (let i = 0; i < 12; i++) k.box(f, -8.8 + i * 1.6, 8, ends.near ? 0.35 : -0.35, 1.6, 0.6, 0.3, i % 2 ? hue.cream : hue.red);
    k.box(f, 0, 8.6, ends.near ? 0.3 : -0.3, 20, 1.9, 0.5, hue.wood);
    for (let i = 0; i < 6; i++) k.box(f, -8.3 + i * 3.3, 10.4, 0, 3.5, 0.8 + (i % 3) * 0.35, 1.3, i % 2 ? hue.snow : '#e6e4e2');
    crag(k, k.ground(d - 1, -12.6), 0, 0, 3, 4);
    crag(k, k.ground(d, 13.5), 0, 0, 5, 6);
  }
}

/** An eagle gliding in wide circles above the drop. */
export function eagle(k: Kit, x: number, up: number, radius = 11) {
  k.moving(k.ground(0, x, 0, up - k.rise(0, x)), (s, f0) => {
    const f: Frame = (u, y, v) => f0(u + radius, y - v * 0, v);
    s.beam(f, [0, 0, 1], [0, 0.05, -1], 0.5, '#5a3c30', 0.42);
    s.beam(f, [0, 0.05, -1], [0, 0.1, -1.6], 0.4, hue.snow, 0.3);
    s.beam(f, [0, 0.08, -1.6], [0, -0.05, -1.95], 0.2, hue.gold, 0.05);
    s.poly(f, hue.snow, [[-0.2, 0, 1], [0.2, 0, 1], [0.55, 0, 1.9], [-0.55, 0, 1.9]]);
    for (const v of [-1, 1]) {
      s.poly(f, '#6b4636', [[v * 0.2, 0.1, -0.7], [v * 0.2, 0.1, 0.6], [v * 1.6, 0.4, 0.5], [v * 1.6, 0.4, -0.8]]);
      s.poly(f, '#43302d', [[v * 1.6, 0.4, 0.5], [v * 1.6, 0.4, -0.8], [v * 2.5, 0.35, -0.3], [v * 2.3, 0.3, 0.5]]);
      for (let i = 0; i < 4; i++) s.poly(f, '#2f2528', [[v * 2.3, 0.33, -0.3 + i * 0.22], [v * 2.3, 0.33, -0.12 + i * 0.22], [v * (3 - i * 0.12), 0.5, -0.05 + i * 0.3]]);
    }
  }, (bird, t) => { bird.rotation.y = 0.32 * t; bird.position.y = sin(t * 0.5) * 0.8; });
}

/** The great cowbell in its frame. */
export function cowbell(k: Kit, f: Place) {
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.beam(f, [x * 3.2, -0.8, z * 1.6], [x * 1.6, 6.6, z * 0.3], 0.34, hue.wood);
  k.beam(f, [-2.6, 6.5, 0], [2.6, 6.5, 0], 0.5, hue.plank);
  k.roof(f, 0, 6.9, 0, 5.6, 1, 2.6, hue.navy, hue.wood, 'x');
  k.moving(shifted(f, 0, 6.3, 0), (s, p) => {
    s.box(p, 0, -1.15, 0, 0.9, 1.2, 0.3, hue.scarlet);
    s.pillar(p, 0, -4.4, 0, 2, 3.1, hue.gold, 1.2, 10);
    s.pillar(p, 0, -4.7, 0, 2.15, 0.4, hue.ochre, 2, 10, false);
    s.pillar(p, 0, -3.1, 0, 1.72, 0.3, hue.ochre, 1.64, 10, false);
    diamond(s, p, 0, -3.1, 1.75, 1.3, 1.3, hue.gold, hue.red);
    s.beam(p, [0, -2, 0], [0, -4.9, 0], 0.2, hue.navy);
    s.ball(p, 0, -5, 0, 0.42, hue.navy, 0.42, 7, 4);
  }, (bell, t) => { bell.rotation.z = 0.2 * sin(3.2 * t); });
}

export function dragonShip(k: Kit, x: number) {
  k.moving(k.afloat(0, x, -0.35), (s, f0) => {
    const f: Frame = (u, y, v) => f0(-u, y, v);
    hull(s, f, { length: 22, beam: 5.6, side: 1.5, draught: 1, sheer: 2.2, tint: hue.wood, trim: hue.gold, deck: '#8b5a3c', sharp: true, band: hue.plank });
    for (const [end, tall] of [[1, 1], [-1, 0.75]] as const) {
      const path: Array<[number, number]> = [[10.3, 3.2], [11.7, 4.6], [12.1, 6.2], [11.6, 7.6 * tall + 0.4]];
      for (let i = 1; i < path.length; i++) s.beam(f, [end * path[i - 1][0], path[i - 1][1], 0], [end * path[i][0], path[i][1], 0], 1 - i * 0.12, i % 2 ? hue.wood : hue.plank, 0.88 - i * 0.12);
      if (end < 0) { s.beam(f, [-11.6, 6, 0], [-10.4, 6.6, 0], 0.5, hue.gold, 0.1); continue; }
      s.beam(f, [11.4, 7.7, 0], [13.4, 7.4, 0], 0.95, hue.plank, 0.5);
      s.beam(f, [11.8, 7.2, 0], [13.1, 6.8, 0], 0.4, hue.wood, 0.25);
      s.beam(f, [12.9, 7.05, 0], [14.2, 6.8, 0], 0.16, hue.scarlet, 0.05);
      for (const v of [-0.3, 0.3]) {
        s.beam(f, [11.7, 8, v], [10.6, 9.2, v * 2], 0.26, hue.gold, 0.04);
        s.glow(() => s.box(f, 12.2, 7.75, v * 1.65, 0.28, 0.24, 0.1, hue.light));
      }
      for (let i = 0; i < 4; i++) s.poly(f, hue.red, [[11.2 + i * 0.2, 4.6 + i * 0.9, 0], [10.9 + i * 0.2, 5.4 + i * 0.9, 0], [10.3 + i * 0.3, 5.3 + i * 0.9, 0]]);
    }
    for (const v of [-1, 1]) for (let i = 0; i < 9; i++) {
      const sx = -7 + i * 1.75, z = v * (2.95 - 0.017 * sx * sx), y = 1.5 + 0.008 * sx * sx;
      disc(s, f, sx, y, z, 0.78, hue.gold, 12);
      disc(s, f, sx, y, z + v * 0.05, 0.66, [hue.red, hue.petrol, hue.cream][i % 3], 12);
      disc(s, f, sx, y, z + v * 0.1, 0.2, hue.gold, 6);
      if (i % 2) s.beam(f, [sx, 1.1, v * 2.6], [sx - 1.6, -0.4, v * 6.4], 0.14, hue.plank, 0.3);
    }
    for (let i = 0; i < 6; i++) person(s, f, -6 + i * 2.2, i % 2 ? 0.8 : -0.8, { top: [hue.red, hue.gold, hue.petrol][i % 3], y: 1, cheer: i % 3 === 0 });
    s.pillar(f, 0, 0.8, 0, 0.28, 16.2, hue.plank, 0.16, 8);
    s.beam(f, [-6.6, 15, 0.3], [6.6, 15, 0.3], 0.3, hue.bark);
    const cloth = (column: number, row: number) => f(-6 + column * 1.333, 15 - row * 3.4, 0.4 + 1.5 * sin((row / 3) * PI * 0.8) + 0.35 * sin(column * 0.7));
    for (let c = 0; c < 9; c++) for (let r = 0; r < 3; r++) s.quad(c % 2 ? hue.cream : hue.red, cloth(c, r), cloth(c + 1, r), cloth(c + 1, r + 1), cloth(c, r + 1), 1 - r * 0.04);
    s.poly(f, hue.gold, [[0, 13.4, 1.9], [2.3, 10.4, 2.35], [0, 7.4, 2.25], [-2.3, 10.4, 2.35]]);
    s.poly(f, hue.petrol, [[0, 12.2, 2.35], [1.2, 10.4, 2.5], [0, 8.6, 2.45], [-1.2, 10.4, 2.5]]);
    for (const end of [-1, 1]) s.beam(f, [0, 16.6, 0], [end * 10, 3, 0], 0.07, hue.cream);
    s.poly(f, hue.scarlet, [[0, 17.6, 0], [0, 16.6, 0], [-3.2, 17.4, 0.3], [-2.2, 17.1, 0.2]]);
  }, (ship, t) => { ship.rotation.x = 0.03 * sin(0.8 * t); ship.rotation.z = 0.014 * sin(0.6 * t); ship.position.y = 0.16 * sin(t); });
  wake(k, k.afloat(0, x, -0.35), 12, 4);
}

/** The last ferry, broadside and full of light. */
export function ferry(k: Kit, x: number, scale = 1.5) {
  k.moving(k.afloat(0, x, 0.5), (s, f0) => {
    const f: Frame = (u, y, v) => f0(-u * scale, y * scale, v * scale);
    hull(s, f, { length: 17, beam: 5.4, side: 1.9, sheer: 0.6, tint: hue.navy, band: hue.scarlet, draught: 1 });
    s.box(f, -1.2, 1.7, 0, 11, 2.1, 4.2, '#fff3d6');
    s.box(f, -1.2, 3.8, 0, 11.8, 0.2, 4.8, hue.scarlet);
    s.box(f, 0, 4, 0, 7.4, 1.8, 3.4, '#fff3d6');
    s.box(f, 0, 5.8, 0, 8, 0.2, 4, hue.navy);
    s.box(f, 3, 6, 0, 2, 1.4, 2.6, '#fff3d6');
    s.glow(() => {
      for (const v of [-1, 1]) {
        for (let i = 0; i < 7; i++) s.box(f, -5.6 + i * 1.5, 2.4, v * 2.12, 1, 0.9, 0.06, hue.light);
        for (let i = 0; i < 5; i++) s.box(f, -2.8 + i * 1.4, 4.5, v * 1.73, 0.9, 0.8, 0.06, hue.light);
      }
      s.box(f, 4.02, 6.4, 0, 0.06, 0.7, 2.2, hue.light);
    });
    s.pillar(f, -1.6, 6, 0, 0.95, 2.6, hue.red, 0.85, 10);
    s.pillar(f, -1.6, 8.3, 0, 0.92, 0.6, hue.navy, 0.9, 10);
    for (const v of [-0.94, 0.94]) s.poly(f, hue.cream, [[-1.6, 6.5, v], [-1, 7.3, v], [-1.6, 8.1, v], [-2.2, 7.3, v]]);
    s.pillar(f, 5.6, 2, 0, 0.1, 6.4, hue.cream, 0.05, 6);
    for (let i = 0; i < 12; i++) s.poly(f, i % 2 ? hue.gold : hue.scarlet, [[5.6 - i * 0.6, 8.2 - i * 0.12, 0], [5.1 - i * 0.6, 8.1 - i * 0.12, 0], [5.35 - i * 0.6, 7.6 - i * 0.12, 0]]);
    for (let i = 0; i < 6; i++) person(s, f, -6 + i * 2.3, 2.2, { top: [hue.scarlet, hue.gold, hue.petrol][i % 3], y: 3.9 * (i < 2 ? 0.95 : 1), scale: 0.8, cheer: true });
  }, (ship, t) => { ship.position.y = 0.18 * sin(t); ship.rotation.x = 0.02 * sin(0.8 * t); ship.position.x = 4 * sin(t * 0.09); });
  wake(k, k.afloat(0, x, 0.5), 12, 4.6);
}

/** A windmill with turning sails that face the rider. */
export function windmill(k: Kit, f: Place) {
  k.pillar(f, 0, -3, 0, 4.4, 4, hue.stone, 4.2, 8);
  k.pillar(f, 0, 1, 0, 3.9, 9.6, '#fff0d2', 2.6, 8);
  k.pillar(f, 0, 4, 0, 4.9, 0.3, hue.plank, 4.9, 8);
  for (const [y, r] of [[2.2, 3.72], [6.4, 3.16]] as const) k.glow(() => k.box(f, 0, y, r - 0.1, 0.9, 1.3, 0.2, hue.light));
  k.pillar(f, 0, 10.6, 0, 2.95, 0.5, hue.wood, 2.95, 8);
  k.pillar(f, 0, 11.1, 0, 2.85, 2.6, hue.red, 0.4, 8);
  k.beam(f, [0, 11.4, 1], [0, 11.4, 3.9], 0.5, hue.bark);
  k.moving(shifted(f, 0, 11.4, 4), (s, p) => {
    s.ball(p, 0, 0, 0.1, 0.5, hue.gold, 0.5, 7, 4);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2, arm = (r: number, across: number): [number, number, number] => [r * cos(a) - across * sin(a), r * sin(a) + across * cos(a), 0.05];
      s.beam(p, [0, 0, 0], arm(7.2, 0), 0.25, hue.wood, 0.14);
      s.poly(p, i % 2 ? hue.cream : hue.scarlet, [arm(1.5, 0.1), arm(7.1, 0.1), arm(7.1, 1.6), arm(1.5, 1.25)]);
      for (let j = 0; j < 5; j++) { const r = 1.9 + j * 1.2; const [x1, y1] = arm(r, 0), [x2, y2] = arm(r, 1.5); s.beam(p, [x1, y1, 0.1], [x2, y2, 0.1], 0.09, hue.wood); }
    }
  }, (sails, t) => { sails.rotation.z = -0.48 * t; });
}

/** The sawmill with its great disc. */
export function sawmill(k: Kit, f: Place) {
  for (const z of [-5, 0, 5]) for (const x of [-4.8, 4.8]) k.box(f, x, -2, z, 0.4, 7.6, 0.4, hue.wood);
  k.box(f, 2.5, -2, 0, 5, 7.4, 10.4, hue.red);
  k.box(f, 0, -2, 0, 10.4, 2.2, 10.8, hue.stone);
  k.roof(f, 0, 5.5, 0, 11.4, 3.4, 12, hue.slate, hue.red, 'z');
  k.box(f, -1.5, 0.2, 1, 3.4, 1.1, 9, hue.plank);
  k.beam(f, [-1.7, 1.75, 6.4], [-1.7, 1.75, 0.5], 0.9, hue.bark);
  k.box(f, -1.7, 1.35, 6.42, 0.8, 0.8, 0.05, '#dd9855');
  k.glow(() => { for (const x of [1.4, 3.6]) k.box(f, x, 2.4, 5.23, 1, 1.2, 0.06, hue.light); });
  k.moving(shifted(f, -3.5, 2.2, 5.5), (s, p) => {
    for (let i = 0; i < 18; i++) {
      const [a, b] = [(i * PI) / 9, ((i + 1) * PI) / 9];
      s.poly(p, i % 2 ? '#cbd3d6' : '#b3bec4', [[0, 0, 0], [1.25 * cos(a), 1.25 * sin(a), 0], [1.25 * cos(b), 1.25 * sin(b), 0]]);
      s.poly(p, '#e6ebea', [[1.25 * cos(a), 1.25 * sin(a), 0], [1.5 * cos(b), 1.5 * sin(b), 0], [1.25 * cos(b), 1.25 * sin(b), 0]]);
    }
    s.ball(p, 0, 0, 0, 0.25, hue.navy, 0.25, 6, 4);
  }, (saw, t) => { saw.rotation.z = -1.8 * t; });
}

/** A tractor facing the approaching rider, with a loaded trailer behind it. */
export function tractor(k: Kit, f: Place, load: (f: Frame) => void) {
  k.box(f, 0, 0.8, 1.2, 1.1, 1.1, 2.6, hue.scarlet);
  k.box(f, 0, 0.9, 2.53, 0.8, 0.8, 0.08, hue.cream);
  for (const x of [-0.24, 0, 0.24]) k.box(f, x, 0.95, 2.58, 0.08, 0.7, 0.05, hue.navy);
  k.glow(() => { for (const x of [-0.7, 0.7]) k.box(f, x, 1.4, 2.3, 0.26, 0.26, 0.2, hue.light); });
  k.box(f, 0, 0.9, -0.9, 1.6, 0.9, 1.8, hue.scarlet);
  for (const x of [-0.8, 0.8]) for (const z of [-1.6, 0]) k.beam(f, [x, 1.6, z], [x, 3.1, z], 0.1, hue.navy);
  k.box(f, 0, 3.05, -0.8, 2, 0.16, 2.2, hue.cream);
  k.pillar(f, 0.3, 1.9, 1.8, 0.09, 1.6, hue.navy, 0.09, 6);
  for (const x of [-1.15, 1.15]) { wheel(k, f, x, 1.3, -1, 1.35, 0.5, '#2b2a33', hue.gold); wheel(k, f, x * 0.85, 0.7, 1.7, 0.7, 0.35, '#2b2a33', hue.gold); }
  person(k, f, 0, -0.8, { top: hue.ochre, y: 0.9, scale: 0.9, cheer: true });
  k.box(f, 0, 0.9, -5.6, 2.8, 0.25, 6, hue.plank);
  k.beam(f, [0, 0.9, -1.8], [0, 1, -3], 0.2, hue.navy);
  for (const x of [-1.3, 1.3]) for (const z of [-4.2, -7]) wheel(k, f, x, 0.6, z, 0.6, 0.3, '#2b2a33', hue.red);
  load(shifted(f, 0, 1.15, -5.6));
}

export function longhouse(k: Kit, f: Place) {
  k.box(f, 0, -2.5, 0, 8.4, 3, 13.4, hue.stone);
  k.box(f, 0, 0.5, 0, 7.6, 2.2, 13, hue.wood);
  k.roof(f, 0, 2.6, 0, 9.4, 5, 14, hue.bark, hue.wood, 'z');
  for (const z of [-7.2, 7.2]) for (const v of [-1, 1]) {
    k.beam(f, [v * 4.4, 2.6, z], [-v * 0.9, 8.9, z], 0.32, hue.plank);
    k.beam(f, [-v * 0.9, 8.9, z], [-v * 1.9, 9.4, z], 0.28, hue.gold, 0.08);
  }
  k.box(f, 0, 0.5, 6.55, 1.8, 2.7, 0.1, '#3a2a2c');
  k.box(f, -3.85, 0.5, 0, 0.1, 2.1, 1.8, '#3a2a2c');
  for (let i = 0; i < 6; i++) {
    const side = shifted(f, -3.9, 1.8, -5 + i * 2), turned: Frame = (x, y, z) => side(-z, y, x);
    if (i === 2 || i === 3) continue;
    disc(k, turned, 0, 0, 0.04, 0.75, hue.gold, 12);
    disc(k, turned, 0, 0, 0.09, 0.6, i % 2 ? hue.red : hue.petrol, 12);
  }
  for (const x of [-2.3, 2.3]) {
    disc(k, f, x, 2.4, 6.56, 0.8, hue.gold, 12);
    disc(k, f, x, 2.4, 6.6, 0.65, x < 0 ? hue.red : hue.petrol, 12);
    disc(k, f, x, 2.4, 6.64, 0.2, hue.gold, 6);
  }
  k.glow(() => k.box(f, 0, 4.4, 6.6, 0.9, 1, 0.1, hue.light));
}

/** A dark timber chapel with stacked roofs and dragon heads on the ridges. */
export function forestChapel(k: Shapes, f: Frame) {
  k.box(f, 0, -2.5, 0, 7.4, 3, 9, hue.stone);
  k.box(f, 0, 0.5, 0, 6.6, 2.4, 8.2, '#5d3a30');
  k.roof(f, 0, 2.7, 0, 8.4, 2.8, 9.4, '#3b3038', '#5d3a30', 'z');
  k.box(f, 0, 3.6, 0, 4, 2.6, 5.4, hue.wood);
  k.roof(f, 0, 6, 0, 5.2, 2.6, 6.4, '#3b3038', hue.wood, 'z');
  k.box(f, 0, 7.6, 0, 2, 2, 2, '#5d3a30');
  const turned: Frame = (x, y, z) => f((x + z) * 0.707, y, (z - x) * 0.707);
  k.pillar(turned, 0, 9.5, 0, 1.9, 3.6, '#3b3038', 0, 4);
  k.beam(f, [0, 12.8, 0], [0, 14, 0], 0.12, hue.gold);
  k.beam(f, [-0.35, 13.6, 0], [0.35, 13.6, 0], 0.12, hue.gold);
  for (const [y, z] of [[5.5, 4.9], [8.6, 3.4]] as const) for (const v of [-1, 1]) {
    k.beam(f, [0, y - 0.1, v * z], [0, y + 1, v * (z + 0.8)], 0.3, hue.plank, 0.22);
    k.beam(f, [0, y + 1, v * (z + 0.8)], [0, y + 0.9, v * (z + 1.5)], 0.24, hue.gold, 0.06);
  }
  k.box(f, 0, 0.5, 4.13, 1.6, 2.4, 0.1, hue.gold);
  k.box(f, 0, 0.5, 4.18, 1.3, 2.2, 0.1, '#2e2226');
  k.glow(() => { k.box(f, 0, 3.9, 4.65, 0.7, 0.8, 0.08, hue.light); for (const z of [-2.4, 0, 2.4]) k.box(f, -3.33, 1.4, z, 0.08, 1, 0.6, hue.light); });
}

export function standingStones(k: Kit, x: number) {
  [4, 6, 3].forEach((h, i) => {
    const f = k.ground((i - 1) * 4, x + Math.sign(x) * (i % 2) * 1.5, 0.2 - i * 0.2);
    k.box(f, 0, -1, 0, 1.9, h * 0.75 + 1, 0.8, i % 2 ? hue.stone : '#8d7c80');
    k.poly(f, '#a5938a', [[-0.95, h * 0.75, 0.4], [0.95, h * 0.75, 0.4], [0.6, h, 0.4], [-0.3, h * 1.05, 0.4]]);
    k.poly(f, hue.stone, [[-0.95, h * 0.75, -0.4], [0.95, h * 0.75, -0.4], [0.6, h, -0.4], [-0.3, h * 1.05, -0.4]]);
    k.poly(f, hue.cream, [[0, h * 0.42, 0.43], [0.5, h * 0.55, 0.43], [0, h * 0.68, 0.43], [-0.5, h * 0.55, 0.43]]);
    for (let j = 0; j < 9; j++) {
      const at = (n: number): [number, number, number] => [(0.1 + n * 0.065) * cos(n * 0.9), h * 0.24 + (0.1 + n * 0.065) * sin(n * 0.9), 0.45];
      k.beam(f, at(j), at(j + 1), 0.09, i === 1 ? hue.scarlet : hue.cream);
    }
  });
}

/** A sauna on a raft. */
export function sauna(k: Kit, x: number) {
  const f = k.afloat(0, x);
  k.box(f, 0, 0.15, 0, 9, 0.6, 9, hue.plank);
  for (const v of [-3.5, 0, 3.5]) k.box(f, v, -0.4, 0, 1.3, 0.7, 8.6, hue.bark);
  k.box(f, 0.6, 0.75, 0, 5.4, 3, 6, hue.red);
  k.roof(f, 0.6, 3.75, 0, 6.2, 1.9, 7, '#7a8a3f', hue.red, 'z');
  k.glow(() => { k.box(f, -0.6, 1.8, 3.04, 1.1, 1.1, 0.06, hue.light); k.box(f, -2.14, 1.6, 1.4, 0.06, 1.2, 1.5, hue.light); k.box(f, -2.14, 1.6, -1.4, 0.06, 1.2, 1.5, hue.light); });
  k.box(f, 1.6, 0.75, 3.04, 1.1, 2.1, 0.06, hue.cream);
  k.pillar(f, 2, 4, -1.5, 0.25, 2.4, hue.navy, 0.25, 7);
  k.pillar((u, y, v) => f(3 + u, 2.6 + v, 3.1 + y), 0, 0, 0, 0.5, 0.15, hue.cream, 0.5, 10);
  k.pillar((u, y, v) => f(3 + u, 2.6 + v, 3.12 + y), 0, 0, 0, 0.25, 0.16, hue.scarlet, 0.25, 8);
  for (let i = 0; i < 3; i++) person(k, f, -3.6, -2.5 + i * 1.7, { top: '#e0a37e', legs: i % 2 ? hue.scarlet : hue.gold, y: 0.75, cheer: i !== 1 });
  // Steam drifting from the chimney.
  k.moving(shifted(f, 2, 6.6, -1.5), (s, p) => { for (let i = 0; i < 4; i++) s.ball(p, i * 0.45, i * 0.9, 0, 0.35 + i * 0.18, '#f3e3d8', 0.3 + i * 0.14, 6, 4); }, (steam, t) => { const share = (t * 0.3) % 1; steam.position.y = share * 0.9; steam.position.x = share * 0.45; steam.scale.setScalar(0.85 + share * 0.3); });
}

/** Trees beside a windsock on the bare mountain. */
export function windsock(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.beam(f, [0, -0.5, 0], [0, 7, 0], 0.16, hue.cream);
  k.moving(shifted(f, 0, 6.8, 0), (s, p) => { for (let i = 0; i < 5; i++) s.beam(p, [0.1 + i * 0.8, -i * i * 0.03, 0], [0.9 + i * 0.8, -((i + 1) ** 2) * 0.03, 0], 0.9 - i * 0.12, i % 2 ? hue.cream : hue.scarlet, 0.8 - i * 0.12); }, (sock, t) => { sock.rotation.z = 0.12 * sin(3 * t) - 0.08; sock.rotation.y = 0.2 * sin(1.3 * t); });
  // Each pine takes its own height from the slope. Local x points away from the road, z back down it.
  for (let i = 0; i < 3; i++) pine(k, f, 3 + i * 1.6, -3 + i * 2.4, 3.5 + i, { y: settle(k, f, along + 3 - i * 2.4, x + Math.sign(x) * (3 + i * 1.6)), snow: true });
}

