import type { Frame, Kit, Shapes } from './kit';
import { pip } from './delivery-pip';
import { CREAM, INK, body, cluster, cue, disc, eye, limb, pivot, posed, type Spot } from './delivery-land-and-sea-tools';

const { sin, cos, PI, abs } = Math;

/** A long-necked giant balancing a stack of pancakes. Its head is towards the road. */
export function sauropod(k: Kit, x: number) {
  const f = k.ground(0, x), jade = '#38a077', pale = '#bfe5a0';
  const side = posed(f, [1, 0, 0], { yaw: -1.15 });
  body(k, side, [[-13, 1, 0.2, 0.2], [-9.5, 2.4, 0.8, 0.8], [-6, 4.6, 2, 2.2], [-2, 6, 3.6, 3.7], [2.4, 6.2, 3.5, 3.6], [5.4, 7, 2.2, 2.4], [6.8, 8.2, 1.3, 1.5]], jade, pale);
  for (const u of [-1, 1]) for (const w of [-2.8, 3]) {
    k.pillar(side, u * 2.2, -1.2, w, 1.35, 6, u > 0 ? jade : '#2d8866', 1.6, 8);
    for (const t of [-0.6, 0, 0.6]) k.ball(side, u * 2.2 + t, 0.2, w + 1.2, 0.35, CREAM, 0.35, 6, 3);
  }
  for (let i = 0; i < 8; i++) {
    const w = -8.5 + i * 1.9, y = [3.4, 5.4, 7.2, 8.7, 9.7, 9.9, 9.7, 9.4][i];
    k.poly(side, i % 2 ? '#ffb829' : '#ffd54d', [[0, y - 0.7, w - 0.9], [0, y + 1.5, w - 0.3], [0, y - 0.7, w + 0.9]]);
  }
  for (const [u, y, w] of [[3.3, 7.4, 0], [3.2, 6, 2], [2.8, 7.8, 3], [3.1, 6.4, -2]] as const) k.ball(side, u, y, w, 0.6, '#5cc292', 0.6, 7, 4);
  k.moving(pivot(f, -4.5, 7.8, 2.6), (s, p) => {
    const q = posed(p, [0, 0, 0], { yaw: -0.8 });
    limb(s, q, [[0, -0.8, -1], [0, 3.2, 1], [0, 7, 1.6], [0, 10, 1.4]], 3, 1.6, jade);
    limb(s, q, [[0, -0.8, -0.4], [0, 3, 1.7], [0, 6.8, 2.2], [0, 9.6, 2]], 1.7, 0.9, pale);
    s.ball(q, 0, 10.6, 2, 1.7, jade, 1.4, 10, 6);
    s.ball(q, 0, 10.2, 3.6, 1.3, '#5cc292', 1, 9, 5);
    for (const u of [-1, 1]) {
      eye(s, q, u * 1.05, 11.3, 2.8, 0.5);
      s.ball(q, u * 0.45, 10.7, 4.7, 0.16, INK, 0.16, 5, 3);
    }
    for (let i = 0; i < 5; i++) s.pillar(p, -1.2 + 0.2 * sin(i * 2), 12 + i * 0.62, 1.2 + 0.2 * cos(i * 3), 2.2, 0.56, i % 2 ? '#e2a04f' : '#f3c47c', 2.3, 12);
    s.pillar(p, -1.2, 15.05, 1.2, 1.9, 0.16, '#8a4a22', 1.7, 9);
    s.box(p, -1.2, 15.2, 1.2, 1, 0.6, 1, '#ffe98a');
  }, (object, t) => {
    object.rotation.z = 0.1 * sin(t * 1.1);
    object.rotation.x = 0.06 * sin(t * 0.8);
  });
}

export function crocodile(k: Kit, x: number) {
  const f = k.afloat(0, x), skin = '#7ea332', pale = '#e2dc8a';
  const log = posed(f, [2, 0.4, 0], { yaw: -1.25 });
  body(k, log, [[-13, 0.3, 0.2, 0.3], [-8, 0.2, 1.1, 0.9], [-3, 0.4, 2.2, 1.5], [1, 0.4, 2.1, 1.5], [3, 0.4, 1.8, 1.2]], skin, pale, 10);
  for (let i = 0; i < 9; i++) k.pillar(log, 0, 0.8 + 1.1 * sin(((i + 1) * PI) / 11), -9 + i * 1.3, 0.55, 1, '#56762a', 0.05, 4);
  k.box(log, 0, -0.7, 6, 3.2, 0.9, 7.2, pale);
  k.box(log, 0, 0.18, 6, 2.6, 0.06, 6.8, '#e8707c');
  const teeth = (s: Shapes, p: Frame, y: number, h: number, z0: number) => {
    for (let i = 0; i < 6; i++) for (const u of [-1.35, 1.35]) s.pillar(p, u, y, z0 + i * 1.1, 0.26, h, '#ffffff', 0.02, 4, false);
  };
  teeth(k, log, 0.2, 0.8, 3.4);
  // A brave little bird cleans its teeth.
  const bird = posed(log, [0, 0.9, 7], { yaw: 0.6 });
  k.ball(bird, 0, 0.2, 0, 0.85, '#ff80b3', 0.75, 9, 5);
  k.ball(bird, 0, 1.1, 0.4, 0.55, '#ff9cc6', 0.55, 8, 5);
  k.pillar(posed(bird, [0, 1.05, 0.85], { pitch: PI / 2 }), 0, 0, 0, 0.2, 0.7, '#ffb829', 0.02, 4);
  for (const u of [-0.3, 0.3]) k.ball(bird, u, 1.3, 0.8, 0.13, INK, 0.13, 5, 3);
  k.moving(pivot(f, -0.4, 1.3, 0.9), (s, p) => {
    const q = posed(p, [0, 0, 0], { yaw: -1.25, pitch: -0.5 });
    s.box(q, 0, 0, 3.4, 3.1, 1, 7.2, skin);
    s.box(q, 0, 0.95, 6.3, 2.1, 0.5, 1.2, '#94b944');
    s.box(q, 0, -0.06, 3.4, 2.6, 0.06, 6.8, '#e8707c');
    for (let i = 0; i < 6; i++) for (const u of [-1.35, 1.35]) s.pillar(q, u, -0.8, 1 + i * 1.1, 0.02, 0.8, '#ffffff', 0.26, 4, false);
    for (const u of [-0.95, 0.95]) {
      s.ball(q, u, 1.2, 0.2, 0.85, skin, 0.9, 8, 5);
      eye(s, q, u, 1.5, 0.7, 0.55);
    }
  }, (object, t) => {
    object.rotation.z = -0.1 + 0.13 * sin(t * 1.3);
  });
}

function egg(s: Shapes, p: Frame, r: number, spots: string, sliced = false) {
  if (sliced) {
    s.pillar(p, 0, 0, 0, r * 0.62, r * 0.9, CREAM, r, 12, false);
    s.pillar(p, 0, r * 0.9, 0, r, r * 0.5, CREAM, r * 0.98, 12, false);
    for (let i = 0; i < 12; i++) {
      const at = (j: number, y: number): Spot => [r * 0.98 * cos((j * PI) / 6), y, r * 0.98 * sin((j * PI) / 6)];
      s.poly(p, CREAM, [at(i, r * 1.4), at(i + 1, r * 1.4), at(i + 0.5, r * 1.75)]);
    }
  } else s.ball(p, 0, r * 1.25, 0, r, CREAM, r * 1.35, 12, 8);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.15 + 0.5, y = sliced ? r * (0.75 + 0.35 * (i % 2)) : r * (0.8 + 0.25 * (i % 4));
    s.ball(p, 0.9 * r * cos(a), y, 0.9 * r * sin(a), r * 0.2, spots, r * 0.2, 6, 4);
  }
}
export function nest(k: Kit, x: number) {
  const f = k.ground(0, x);
  k.pillar(f, 0, -1.5, 0, 5.4, 2.6, '#a8742c', 5.8, 14);
  for (let i = 0; i < 44; i++) {
    const a = i * 0.61, r = 5.2 + 0.7 * sin(i * 2.3), y = 0.3 + (i % 4) * 0.45;
    const b = a + 0.5 + 0.15 * sin(i), tint = ['#e0ad4b', '#c98d34', '#f3cf74'][i % 3];
    k.beam(f, [r * cos(a), y, r * sin(a)], [r * cos(b), y + 0.6 * sin(i * 1.7), r * sin(b)], 0.42, tint, 0.3);
  }
  egg(k, posed(f, [2.6, 1, -1], { roll: -0.18 }), 1.75, '#e8825a');
  egg(k, posed(f, [0, 1, -2.7], { roll: 0.06 }), 1.8, '#4fb3a5');
  egg(k, pivot(f, -1.7, 1, 1.4), 2.2, '#9769bd', true);
  const peek = (t: number, gap: number) => Math.max(cue(gap), 0.35 + 0.25 * sin(t * 1.2));
  k.moving(pivot(f, -1.7, 1, 1.4), (s, p) => pip(s, p, { x: 1, y: 0, z: 0.2, scale: 0.72, cap: false, carrying: false }), (object, t, gap) => {
    object.position.y = -0.4 + 2.5 * peek(t, gap);
  });
  k.moving(pivot(f, -1.7, 1, 1.4), (s, p) => {
    s.pillar(p, -0.5, 3.1, 0.2, 1.7, 0.8, CREAM, 1.3, 12, false);
    s.pillar(p, -0.5, 3.9, 0.2, 1.3, 0.8, CREAM, 0.2, 12);
    for (const [u, w] of [[-1.1, 1.2], [0.3, 1.4], [-1.9, 0.2]] as const) s.ball(p, u, 3.75, w, 0.32, '#9769bd', 0.32, 6, 3);
  }, (object, t, gap) => {
    object.position.y = 2.8 * peek(t, gap) - 0.5;
    object.rotation.z = 0.08 * sin(t * 1.7);
  });
}

/** Three pterosaurs circle over the road in formation. */
export function pterosaurs(k: Kit) {
  const clay = '#d65f44';
  for (const [i, height] of [14, 18.5, 16].entries())
    k.moving(pivot(k.road(0), 0, height, 0), (s, p) => {
      body(s, p, [[-3.2, 0, 0.1, 0.1], [-1.5, 0, 0.7, 0.6], [1, 0, 0.9, 0.8], [2.4, 0.3, 0.4, 0.4]], clay, '#ffd0a0', 8);
      s.ball(p, 0, 0.8, 3, 0.8, clay, 0.7, 8, 5);
      s.pillar(posed(p, [0, 0.7, 3.5], { pitch: PI / 2 }), 0, 0, 0, 0.5, 2.8, '#ffb829', 0.05, 5);
      s.poly(p, '#ffb829', [[0, 1.3, 2.9], [0, 2.2, 0.8], [0, 1, 2.2]]);
      for (const u of [-1, 1]) {
        s.ball(p, u * 0.6, 1.05, 3.3, 0.24, CREAM, 0.24, 6, 4);
        s.ball(p, u * 0.72, 1.05, 3.4, 0.14, INK, 0.14, 5, 3);
        s.poly(p, '#ef8257', [[u * 0.7, 0.2, 1.8], [u * 3.8, 1.3, 2.2], [u * 3.2, 0.9, -1], [u * 0.7, 0, -1.4]]);
        s.poly(p, '#c94f3a', [[u * 3.8, 1.3, 2.2], [u * 7.4, 0.5, -1.6], [u * 4.8, 0.7, -0.9], [u * 3.2, 0.9, -1]]);
        limb(s, p, [[u * 0.7, 0.2, 1.8], [u * 3.8, 1.35, 2.25], [u * 7.4, 0.5, -1.6]], 0.45, 0.15, '#8f3a34');
        s.poly(p, clay, [[0, 0, -2.4], [u * 1.3, 0, -4.6], [0, 0, -3.8]]);
      }
    }, (object, t) => {
      const way = t * 0.32 + i * 2.1, reach = 19 + i * 3;
      object.position.set(reach * sin(way), 1.2 * sin(t * 0.9 + i), reach * cos(way));
      // Turned along the circle, leaning into it.
      object.rotation.set(0, way + PI / 2, (i % 2 ? -0.35 : -0.22) + 0.12 * sin(t * 1.4 + i), 'YXZ');
    });
}

export function toastStegosaur(k: Kit, x: number) {
  const f = k.ground(0, x), teal = '#368f89', pale = '#a6e0c0';
  const yaw = -1.2, side = posed(f, [0, 0, 0], { yaw });
  body(k, side, [[-13, 3.6, 0.2, 0.2], [-9, 4, 0.9, 0.9], [-5, 4.8, 2.4, 2.4], [0, 5.4, 3.5, 3.7], [4, 4.6, 2.6, 2.8], [6.4, 3.6, 1.3, 1.4], [7.4, 3.4, 1.3, 1.2], [9.6, 3, 0.9, 0.8], [10.4, 2.9, 0.2, 0.3]], teal, pale);
  for (const u of [-1, 1]) {
    for (const w of [-3.4, 3]) {
      k.pillar(side, u * 2.1, -1.4, w, 1.2, 5.4, u > 0 ? teal : '#2a7571', 1.5, 8);
      for (const t of [-0.5, 0.5]) k.ball(side, u * 2.1 + t, 0.1, w + 1.1, 0.35, CREAM, 0.35, 6, 3);
    }
    eye(k, side, u * 1.05, 4.2, 8.2, 0.42);
    for (const w of [-11.6, -10.2]) k.beam(side, [0, 3.8, w], [u * 1.5, 5.6, w - 0.6], 0.4, CREAM, 0.05);
  }
  k.moving(f, (s, p) => {
    const q = posed(p, [0, 0, 0], { yaw });
    for (let i = 0; i < 6; i++) {
      const w = -6.4 + i * 2.35, y = [5.4, 6.8, 7.8, 8, 7, 5.6][i], size = [0.75, 1, 1.2, 1.2, 1, 0.75][i];
      // Slices of toast, turned flat to the rider's view of the animal's side.
      const toast = (inset: number, u: number, tint: string) => {
        const a = (1.25 - inset) * size, h = (3 - inset) * size;
        s.poly(q, tint, [[u, y + inset - 1, w - a], [u, y + inset - 1, w + a], [u, y + h * 0.62, w + a], [u, y + h * 0.72, w + a * 1.18], [u, y + h * 0.95, w + a * 0.8], [u, y + h, w], [u, y + h * 0.95, w - a * 0.8], [u, y + h * 0.72, w - a * 1.18], [u, y + h * 0.62, w - a]]);
      };
      for (const u of [-0.24, 0.24]) {
        toast(0, u, '#c4742c');
        toast(0.24, u * 1.15, '#f6b75e');
        s.box(q, u * 1.5, y + 1.1 * size, w, 0.16, 0.8 * size, 0.8 * size, '#fff08a');
      }
    }
  }, (object, t, gap) => {
    object.position.y = 0.2 * abs(sin(t * 1.4)) + 2 * cue(gap, 70, 40) * (0.75 + 0.25 * cos(t * 2.2));
  });
}

export function babyAndOrange(k: Kit, x: number) {
  const run = (t: number) => 4 * sin(t * 0.8);
  const f = k.ground(0, x), violet = '#9769bd';
  k.moving(f, (s, p) => {
    const q = posed(p, [0, 0, 0], { yaw: -0.45 });
    s.ball(q, 0, 2.6, 0, 1.7, violet, 1.9, 11, 7);
    s.ball(q, 0, 2.4, 0.5, 1.4, CREAM, 1.6, 10, 6);
    s.ball(q, 0, 5.3, 0.5, 1.75, violet, 1.6, 11, 7);
    s.ball(q, 0, 4.85, 1.7, 1.1, '#b48ad4', 0.8, 9, 5);
    limb(s, q, [[0, 1.8, -1.2], [0, 1.1, -2.6], [0, 1.4, -4]], 1.4, 0.2, violet);
    for (const u of [-1, 1]) {
      eye(s, q, u * 0.85, 5.9, 1.6, 0.52);
      s.beam(q, [u * 1.4, 3.2, 0.7], [u * 1.8, 3.4, 2], 0.45, violet, 0.3);
      s.beam(q, [u * 0.8, 1.6, 0], [u * 0.8, 0.2, 0.2], 0.9, '#7d54a3');
      s.box(q, u * 0.8, 0, 0.7, 1.1, 0.4, 1.7, '#7d54a3');
    }
    for (let i = 0; i < 4; i++) s.pillar(q, 0, 6.5 - i * 1.1, -0.9 - i * 0.15, 0.35, 0.9, '#ffb829', 0.03, 4);
  }, (object, t) => {
    object.position.set(0.3 * sin(t * 6), 0.35 * abs(sin(t * 5)), run(t - 0.5) - 1);
    object.rotation.z = 0.12 * sin(t * 5);
  });
  k.moving(pivot(f, -1.6, 1.25, 3.4), (s, p) => {
    s.ball(p, 0, 0, 0, 1.25, '#ff9a2e', 1.25, 10, 7);
    s.pillar(p, 0, 1.1, 0, 0.18, 0.4, '#5a7a2c', 0.12, 5);
    s.poly(p, '#5ba852', [[0, 1.3, 0], [0.9, 1.7, 0.2], [0.5, 1.2, 0.3]]);
    s.ball(p, 0.6, 0.4, 0.85, 0.3, '#ffc478', 0.3, 6, 3);
  }, (object, t) => {
    object.position.z = run(t);
    object.rotation.x = run(t) / 1.25;
  });
}

export function snappingFlower(k: Kit, x: number) {
  const f = k.ground(0, x);
  limb(k, f, [[1.5, -1, -1], [2.4, 4, -1], [0.6, 8, -0.6], [-0.6, 10, 0]], 1.5, 1, '#4f9a45');
  for (const [u, w, turn] of [[-3.4, 1.6, 0.2], [5.4, 1, 0.1], [2, 3.6, 0]] as const) {
    k.poly(f, '#5ba852', [[1.6, 0, 0], [u * 0.6 - 0.6, 1.8, w], [u, 1.2 + turn, w * 1.3], [u * 0.6 + 0.8, 1.4, w * 0.4]]);
    k.poly(f, '#86c95c', [[1.6, 0.05, 0], [u * 0.6 - 0.6, 1.86, w], [u, 1.25 + turn, w * 1.3]]);
  }
  const mouth = pivot(f, -0.6, 10.4, -1.4);
  // The doughnut that keeps getting away with it.
  const ring = posed(mouth, [0, 0.9, 4.6], { pitch: 0.25 });
  for (let i = 0; i < 12; i++) {
    const at = (j: number, y = 0): Spot => [1.75 * cos((j * PI) / 6), 1.75 * sin((j * PI) / 6), y];
    k.beam(ring, at(i), at(i + 1.05), 1.45, '#e8a860');
    k.beam(ring, at(i, 0.35), at(i + 1.05, 0.35), 1.2, '#ff8fc0');
    k.box(ring, at(i + 0.5)[0], at(i + 0.5)[1], 1, 0.4, 0.14, 0.14, ['#ffffff', '#4cc3ff', '#ffd54d'][i % 3]);
  }
  for (const up of [-1, 1])
    k.moving(mouth, (s, p) => {
      const at = (r: number, i: number, h: number): Spot => [r * sin(-1.5 + (i * 3) / 9), up * h, 0.4 + r * cos(-1.5 + (i * 3) / 9)];
      for (let i = 0; i < 9; i++) {
        s.poly(p, '#d24056', [at(0.4, i, 0.9), at(4, i, 2.1), at(4, i + 1, 2.1), at(0.4, i + 1, 0.9)], 0.85);
        s.poly(p, i % 2 ? '#d24056' : '#e2566a', [at(4, i, 2.1), at(6.4, i, 0.6), at(6.4, i + 1, 0.6), at(4, i + 1, 2.1)]);
        s.beam(p, at(6.4, i, 0.6), at(6.4, i + 1, 0.6), 0.45, '#6fbf4a');
        s.poly(p, '#ffffff', [at(6.3, i + 0.1, 0.6), at(6.3, i + 0.9, 0.6), at(6, i + 0.5, -1.1)]);
      }
      if (up > 0) for (const u of [-1.5, 1.5]) eye(s, p, u, 3, 3.3, 0.85);
    }, (object, t) => {
      const bite = Math.max(0, sin(t * 1.7)) ** 6;
      object.rotation.x = -up * (0.62 - 0.44 * bite);
    });
}

export function umbrellaFerns(k: Kit) {
  for (const [i, [along, x, h]] of ([[-10, 17, 15], [0, -17, 13], [12, 19, 19]] as const).entries()) {
    const f = k.ground(along, x);
    for (let j = 0; j < 7; j++) k.pillar(f, 0, (j * h) / 7 - 1, 0, 1.15 - j * 0.06, h / 7, j % 2 ? '#b9773e' : '#ffe0a0', 1.09 - j * 0.06, 9, false);
    k.glow(() => {
      k.pillar(f, 0, h - 2.4, 0, 0.8, 1.6, '#ffb070', 3.6, 12, false);
      for (let j = 0; j < 12; j++) k.beam(f, [cos((j * PI) / 6), h - 2, sin((j * PI) / 6)], [4.4 * cos((j * PI) / 6), h - 0.6, 4.4 * sin((j * PI) / 6)], 0.22, '#ffd9a0');
    });
    if (i === 2) {
      disc(k, f, [0, 6, 0.6], 0.95, 0.7, '#7a4a30', 10);
      k.glow(() => disc(k, f, [0, 6, 0.75], 0.65, 0.7, '#ffe07a', 10));
    }
    k.moving(pivot(f, 0, h - 0.6, 0), (s, p) => {
      for (let j = 0; j < 9; j++) {
        const at = (r: number, y: number, da: number): Spot => [r * cos((j * 2 * PI) / 9 + da), y, r * sin((j * 2 * PI) / 9 + da)];
        const tint = j % 2 ? '#5ba852' : '#7cc75a';
        s.poly(p, tint, [[0, 0.8, 0], at(3.4, 1.5, -0.34), at(6.8, -0.9, 0), at(3.4, 1.5, 0.34)]);
        s.beam(p, [0, 0.9, 0], at(3.4, 1.65, 0), 0.24, '#d8e87a');
        s.beam(p, at(3.4, 1.65, 0), at(6.8, -0.8, 0), 0.24, '#d8e87a', 0.08);
      }
      s.ball(p, 0, 0.8, 0, 0.9, '#d8e87a', 0.7, 7, 4);
    }, (object, t, gap) => {
      object.scale.y = 2.6 - 1.7 * cue(gap, 95 - i * 10, 45 - i * 10);
      object.rotation.y = 0.08 * sin(t * 0.7 + i);
    });
  }
}

function fern(k: Kit, f: Frame, tint: string) {
  const start = k.random();
  for (let j = 0; j < 8; j++) {
    const a = start + (j * 2 * PI) / 8;
    const at = (r: number, y: number, da: number): Spot => [r * cos(a + da), y, r * sin(a + da)];
    k.poly(f, j % 2 ? '#4c9a4c' : tint, [at(0, -0.3, 0), at(2, 2.4, -0.28), at(4, 1.1, 0), at(2, 2.4, 0.28)]);
    k.beam(f, at(0, 0, 0), at(2, 2.5, 0), 0.16, '#d8e87a');
  }
}
/** Giant ferns, seed cones and what is left of breakfast, between the landmarks. */
export function undergrowth(k: Kit, x: number, scale = 1) {
  const f = cluster(k, x, scale), kind = Math.floor(k.random() * 6), turn = k.random();
  if (kind < 2) fern(k, f, '#79bd4e');
  if (kind === 0) {
    const cone = posed(f, [4, 0.5, 1], { roll: -0.8 - turn * 0.5, yaw: turn });
    for (let i = 0; i < 4; i++) k.pillar(cone, 0, i * 0.75, 0, 1.15 - i * 0.24, 0.9, i % 2 ? '#c9683a' : '#9c4a2c', 0.75 - i * 0.2, 8);
  } else if (kind === 1 || kind === 2) {
    for (const [u, w, h] of [[-2.8, 1.5, 2], [-4.1, 0.4, 1.2], [-1.2, 2.4, 0.9]] as const) {
      k.pillar(f, u, -0.4, w, 0.34, h + 0.4, CREAM, 0.26, 6, false);
      k.ball(f, u, h, w, 1.1, kind === 1 ? '#f08a4b' : '#e2566a', 0.6, 8, 5);
    }
  } else if (kind === 3) {
    // A strawberry the size of a car.
    const berry = posed(f, [0, 1.7, 0], { roll: 2.5 + turn * 0.4 });
    k.pillar(berry, 0, -1.2, 0, 1.9, 1.1, '#e8394c', 1.75, 9);
    k.pillar(berry, 0, -0.1, 0, 1.75, 2.6, '#e8394c', 0.3, 9);
    for (let i = 0; i < 12; i++) k.ball(berry, 1.45 * cos(i * 1.3), -0.6 + (i % 3) * 0.75, 1.45 * sin(i * 1.3) * (1 - (i % 3) * 0.18), 0.17, '#ffe08a', 0.2, 5, 3);
    for (let i = 0; i < 6; i++) k.poly(berry, '#5ba852', [[0, -1.5, 0], [1.9 * cos(i * 1.05 - 0.3), -1.1, 1.9 * sin(i * 1.05 - 0.3)], [2.5 * cos(i * 1.05), -1.6, 2.5 * sin(i * 1.05)]]);
  } else if (kind === 4) {
    k.pillar(f, 0, -0.5, 0, 3.4, 0.85, '#fffaf0', 3, 11);
    k.pillar(f, 2.2, -0.5, 1.2, 1.8, 0.8, '#fffaf0', 1.5, 9);
    k.ball(f, 0, 0.5, 0, 1.5, '#ffc23a', 1.1, 11, 6);
    k.ball(f, -0.4, 1.3, 0.7, 0.3, '#fff3c0', 0.2, 6, 3);
  } else {
    // A honey dipper left standing in the grass.
    const dipper = posed(f, [0, 0, 0], { roll: 0.25 - turn * 0.5 });
    k.pillar(dipper, 0, -0.5, 0, 0.3, 3.2, '#b9773e', 0.3, 7, false);
    for (let i = 0; i < 4; i++) k.pillar(dipper, 0, 2.6 + i * 0.62, 0, [1, 1.35, 1.35, 0.95][i], 0.42, i % 2 ? '#e2a04f' : '#ffb829', [1.1, 1.4, 1.3, 0.7][i], 10);
    k.pillar(f, 0.4, -0.3, 0.4, 1.9, 0.5, '#ffb829', 1.7, 10);
  }
  if (kind > 2) fern(k, posed(f, [3.8, 0, -1.2], { scale: 0.7 }), '#9fd05a');
}

/** Breakfast mountains: egg-topped hills far behind the valley. */
export function eggHill(k: Kit, x: number) {
  const f = k.ground(0, x), h = 20 + k.random() * 12;
  k.pillar(f, 0, -8, 0, 22, h, '#4e8f5a', 11, 11, false);
  k.pillar(f, 0, h - 8, 0, 11, 4, '#79ad58', 7, 11);
  k.pillar(f, 0, h - 4.6, 0, 9.4, 1.6, '#fffaf0', 7.6, 11);
  k.ball(f, 0, h - 2.6, 0, 4.2, '#ffc23a', 3.2, 11, 6);
  for (const [a, y] of [[0.9, 0.55], [2.2, 0.35], [4, 0.5]] as const) k.pillar(f, 9.8 * cos(a), h - 8 - y * 9, 9.8 * sin(a), 0.6, y * 9 + 3, '#fffaf0', 2, 6, false);
}
