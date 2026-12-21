import { BRASS, CREAM, INK, chain, eyes, hoop, plate, swing, type Spot } from './delivery-toolbox';
import type { Frame, Kit, Shapes } from './kit';

const { sin, cos, PI } = Math;

/**
 * A small thing to find between the landmarks, about 1 to 4 m across.
 * `f` stands on the ground with +x away from the road; `n` picks the variant.
 */
export type Trinket = (k: Kit, f: Frame, n: number) => void;

const pick = <T>(list: readonly T[], n: number) => list[n % list.length];

/** Points round a flat circle lying at height `y`. */
const ring = (x: number, y: number, z: number, r: number, sides = 10, rz = r): Spot[] =>
  Array.from({ length: sides }, (_, i) => [x + r * cos((i * 2 * PI) / sides), y, z + rz * sin((i * 2 * PI) / sides)]);

/** Desk: drawing pins, a paperclip, postage stamps or a die. */
export const deskBits: Trinket = (k, f, n) => {
  const tint = pick(['#ff6f61', '#335dc9', '#42be96', '#ffcf4d'], n);
  if (n % 4 === 0) {
    for (const [i, [x, z]] of [[0, 0], [2.2, 1.4], [-0.4, 2.6]].entries()) {
      const colour = i ? pick(['#ff6f61', '#42be96', '#335dc9'], n + i) : tint;
      k.pillar(f, x, -0.2, z, 0.12, 0.9, '#c9d3ea', 0.12, 5);
      k.pillar(f, x, 0.7, z, 0.95, 0.3, colour, 0.8, 9);
      k.pillar(f, x, 1, z, 0.45, 0.8, colour, 0.45, 9);
      k.pillar(f, x, 1.8, z, 0.85, 0.3, colour, 0.65, 9);
    }
  } else if (n % 4 === 1) {
    const clip: Spot[] = [[-0.6, 0.5, -0.4], [-0.6, 0.5, 2.2], [0.9, 0.5, 2.2], [0.9, 0.5, -1.6], [-1.3, 0.5, -1.6], [-1.3, 0.5, 2.9], [1.7, 0.5, 2.9], [1.7, 0.5, -0.4]];
    chain(k, f, clip, 0.34, tint);
    for (const [x, z] of [[-1.3, -1.6], [1.7, 2.9]]) k.box(f, x, -0.3, z, 0.34, 0.9, 0.34, '#7d8cae');
  } else if (n % 4 === 2) {
    for (const [i, [x, z]] of [[-0.8, 0], [1.9, 1.5]].entries()) {
      const y = 0.16 + i * 0.05;
      k.box(f, x, -0.2, z, 2.5, y + 0.2, 3, CREAM);
      k.box(f, x, y, z, 1.9, 0.05, 2.4, i ? '#335dc9' : '#ff6f61');
      k.poly(f, '#ffcf4d', ring(x, y + 0.08, z, 0.62, 8));
      for (let tooth = -2; tooth <= 2; tooth++) for (const side of [-1.5, 1.5]) k.box(f, x + tooth * 0.5, -0.2, z + side, 0.26, y + 0.2, 0.2, CREAM);
    }
  } else {
    k.box(f, 0, -0.1, 0, 1.9, 1.9, 1.9, CREAM);
    k.box(f, 0.1, -0.1, 0.05, 1.95, 0.25, 1.95, '#dcc79c');
    for (const [x, y] of [[-0.45, 1.25], [0, 0.85], [0.45, 0.45]]) k.ball(f, x, y, 0.97, 0.19, INK, 0.19, 6, 3);
    for (const [x, z] of [[-0.45, -0.45], [0.45, 0.45], [-0.45, 0.45], [0.45, -0.45]]) k.ball(f, x, 1.8, z, 0.19, '#ff6f61', 0.08, 6, 3);
    k.box(f, 2.6, -0.2, 1, 1.4, 1.1, 1.4, tint);
  }
};

/** Library: shells and starfish, a little turtle, or treasure that fell off a shelf. */
export const seaBits: Trinket = (k, f, n) => {
  if (n % 3 === 0) {
    const shell = pick(['#ffb6a0', '#cf9cf0', '#ffe0a8'], n);
    for (let i = 0; i < 7; i++) {
      const at = (j: number): Spot => [2 * sin(-1.3 + j * 0.37), 0.15 + 1.8 * cos(-1.3 + j * 0.37), -0.2 * (j % 2)];
      k.poly(f, i % 2 ? shell : CREAM, [[0, -0.1, 0.5], at(i), at(i + 1)]);
    }
    k.ball(f, 0, 0.45, 0.6, 0.42, '#fff7ee', 0.42, 7, 4);
    for (const [i, [x, z]] of [[2.6, 1.4], [-2.4, 2]].entries()) {
      for (let arm = 0; arm < 5; arm++) {
        const a = (arm * 2 * PI) / 5 + i;
        k.beam(f, [x, 0.3, z], [x + 1.15 * cos(a), 0.12, z + 1.15 * sin(a)], 0.55, i ? '#ffb829' : '#ff6f5c', 0.14);
      }
      k.ball(f, x, 0.45, z, 0.3, '#ffe0a8', 0.2, 6, 3);
    }
  } else if (n % 3 === 1) {
    for (const x of [-1, 1]) for (const z of [-0.9, 0.9]) k.beam(f, [x, 0.55, z], [x * 1.7, 0.1, z * 1.5], 0.55, '#8fd9a0', 0.3);
    k.ball(f, 0, 0.75, 0, 1.6, '#3f8f6a', 0.95, 9, 5);
    for (const [x, z] of [[0, 0], [-0.8, 0.6], [0.8, 0.6], [0, -0.9]]) k.ball(f, x, 1.5 - 0.15 * Math.abs(x), z, 0.45, '#66b87e', 0.25, 6, 3);
    k.ball(f, -2, 1, 0.3, 0.62, '#8fd9a0', 0.55, 8, 4);
    eyes(k, f, [-2.1, 1.25, 0.75], 0.26, 0.17);
  } else {
    k.box(f, 0, -0.2, 0, 2.3, 1.2, 1.6, '#b87850');
    k.box(f, 0, 0.45, 0, 2.4, 0.2, 1.7, BRASS);
    for (const x of [-0.8, 0.8]) k.box(f, x, -0.2, 0, 0.22, 1.22, 1.68, BRASS);
    k.poly(f, '#d29a68', [[-1.15, 1, -0.8], [1.15, 1, -0.8], [1.15, 1.9, -1.5], [-1.15, 1.9, -1.5]]);
    k.glow(() => {
      for (const [x, y, z] of [[-0.6, 1.1, 0], [0, 1.3, -0.25], [0.6, 1.1, 0.2], [0.25, 1.05, 0.5]]) k.ball(f, x, y, z, 0.42, '#ffd45c', 0.26, 7, 3);
    });
    for (const [x, z] of [[2.3, 1], [2.8, -0.2], [-2.4, 1.3]]) k.pillar(f, x, -0.1, z, 0.42, 0.3, '#f2b53f', 0.42, 8);
  }
};

/** Breakfast: a flower drift, toast, sugar cubes or a beehive. */
export const breakfastBits: Trinket = (k, f, n) => {
  if (n % 2 === 0) {
    const petals = pick(['#fffaf0', '#ff8fb0', '#ffb43a', '#b99af0'], n >> 1);
    // A loose round drift, the tallest in the middle.
    for (let i = 0; i < 18; i++) {
      const out = 0.55 * Math.sqrt(i + 0.5), x = out * 1.3 * cos(i * 2.4), z = out * sin(i * 2.4);
      const h = 0.5 - out * 0.14 + 0.2 * k.random();
      k.beam(f, [x, -0.2, z], [x, h, z], 0.1, '#4e9a48');
      k.poly(f, '#5ba852', [[x, -0.05, z], [x + 0.7 * cos(i), 0.3, z + 0.7 * sin(i)], [x + 0.2, 0.05, z + 0.25]]);
      k.pillar(f, x, h, z, 0.18, 0.12, petals, 0.42, 6);
      k.ball(f, x, h + 0.16, z, 0.15, '#e98a1f', 0.1, 5, 3);
    }
  } else if (n % 4 === 1) {
    for (const [i, x] of [-1.3, 0.1, 1.5].entries()) {
      const z = i * 0.35, lean = (i - 1) * 0.15;
      const slice = (inset: number, front: number): Spot[] => ([
        [-1.1, -0.2], [1.1, -0.2], [1.1, 1.7], [1.35, 2.2], [0.8, 2.6], [-0.8, 2.6], [-1.35, 2.2], [-1.1, 1.7],
      ] as const).map(([u, v]) => [x + u * inset + lean * v, v * inset + (1 - inset) * 1.1, z + front]);
      k.poly(f, '#b9702f', slice(1, 0));
      k.poly(f, '#ffd583', slice(0.8, 0.05));
      k.box(f, x + lean * 1.4, 1.2, z + 0.12, 0.6, 0.45, 0.08, '#fff2a0');
    }
  } else if (n % 8 === 3) {
    for (const [x, y, z] of [[0, -0.1, 0], [1.5, -0.1, 0.3], [0.7, 1.15, 0.15], [-1.7, -0.2, 1.4]] as const) {
      k.box(f, x, y, z, 1.3, 1.25, 1.3, '#fffaf0');
      k.box(f, x - 0.2, y + 1.25, z, 0.5, 0.06, 0.5, '#d9ecff');
    }
  } else {
    k.pillar(f, 0, -0.2, 0, 1.5, 0.6, '#8d5a3c', 1.5, 8);
    for (const [i, r] of [1.35, 1.55, 1.45, 1.15, 0.7].entries()) k.pillar(f, 0, 0.4 + i * 0.5, 0, r, 0.5, i % 2 ? '#e2a04f' : '#ffc04a', r * 0.85, 10);
    plate(k, f, [0, 0.95, 1.5], 0.42, 0.15, '#4a2a1f', 8);
    for (let i = 0; i < 3; i++) {
      const x = 2.2 - i * 0.9, y = 2 + i * 0.55, z = 1 - i * 0.3;
      k.ball(f, x, y, z, 0.24, '#ffd23f', 0.2, 6, 3);
      k.ball(f, x + 0.08, y, z, 0.25, INK, 0.21, 6, 2);
      k.ball(f, x, y + 0.22, z, 0.2, '#eaf6ff', 0.08, 5, 3);
    }
  }
};

/** Orchestra: a frog with a drum, a music stand, a fairy ring or a paper lantern. */
export const orchestraBits: Trinket = (k, f, n) => {
  if (n % 3 === 0) {
    k.ball(f, 0, 0.9, 0, 1.1, '#6fbf5a', 1.05, 9, 5);
    k.ball(f, 0, 0.75, 0.55, 0.75, '#cdeb9a', 0.8, 8, 4);
    eyes(k, f, [0, 2.05, 0.35], 0.5, 0.32);
    for (const x of [-1, 1]) k.beam(f, [x * 0.8, 0.5, 0.4], [x * 1.5, 0, 1.2], 0.45, '#57a04a', 0.3);
    k.pillar(f, 2.4, -0.2, 0.6, 1.05, 1.3, '#d24a62', 1.05, 10);
    k.pillar(f, 2.4, 1.1, 0.6, 1.12, 0.18, CREAM, 1.12, 10);
    for (const x of [-1, 1]) k.beam(f, [0.8 + x * 0.1, 1.2, 0.7], [2.4 + x * 0.4, 2 + x * 0.2, 0.7], 0.14, '#f0d6a8');
  } else if (n % 3 === 1) {
    k.beam(f, [0, -0.3, 0], [0, 2, 0], 0.18, '#9a86c8');
    for (const x of [-0.8, 0.8]) k.beam(f, [0, 0.5, 0], [x, -0.1, 0.3], 0.14, '#9a86c8');
    k.box(f, 0, 2, 0, 2.6, 1.7, 0.14, '#4d3a79');
    k.glow(() => {
      for (const x of [-0.65, 0.65]) k.box(f, x, 2.15, 0.1, 1.15, 1.45, 0.06, '#fff1ca');
    });
    for (const [i, [x, y]] of [[-0.9, 2.6], [-0.4, 3], [0.45, 2.45], [0.95, 2.85]].entries()) {
      k.ball(f, x, y, 0.2, 0.18, INK, 0.14, 6, 3);
      if (i % 2) k.beam(f, [x + 0.14, y, 0.2], [x + 0.14, y + 0.55, 0.2], 0.08, INK);
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * PI, x = 1.8 * cos(a), z = 1.8 * sin(a), h = 0.3 + 0.2 * (i % 3);
      const cap = pick(['#e2845c', '#cf6aa8', '#63c7b4'], n + i);
      k.pillar(f, x, -0.2, z, 0.13, h + 0.2, '#f3dfc3', 0.1, 5, false);
      k.glow(() => k.pillar(f, x, h - 0.06, z, 0.24, 0.07, '#ffd58a', 0.34, 7, false));
      k.pillar(f, x, h, z, 0.36, 0.14, cap, 0.26, 7, false);
      k.pillar(f, x, h + 0.14, z, 0.26, 0.14, cap, 0.02, 7, false);
    }
    chain(k, f, [[0, -0.3, 0], [0, 2.6, 0], [-0.7, 3.1, 0]], 0.16, '#6a5a94');
    k.glow(() => k.ball(f, -0.75, 2.45, 0, 0.55, '#ffd27a', 0.62, 8, 5));
    k.pillar(f, -0.75, 3, 0, 0.3, 0.16, '#d24a62', 0.3, 7);
  }
};

/** Kiln: fired pots, a drying rack of cups, stacked bricks, or a salamander sunning on the hot ground. */
export const kilnBits: Trinket = (k, f, n) => {
  if (n % 4 === 0) {
    for (const [i, [x, z, s]] of [[0, 0, 1.25], [2.2, 0.8, 0.85], [-1.9, 1.1, 0.7]].entries()) {
      const glaze = pick(['#2fb0a6', '#f0d6a8', '#d9694a'], n / 4 + i);
      k.pillar(f, x, -0.3, z, 0.7 * s, 0.9 * s, '#8c4138', 1.25 * s, 9);
      k.pillar(f, x, -0.3 + 0.9 * s, z, 1.25 * s, 1.1 * s, glaze, 0.7 * s, 9);
      k.pillar(f, x, -0.3 + 2 * s, z, 0.55 * s, 0.5 * s, glaze, 0.75 * s, 9);
      k.pillar(f, x, -0.3 + 2.5 * s, z, 0.78 * s, 0.14, '#4a2230', 0.78 * s, 9);
    }
  } else if (n % 4 === 1) {
    for (const x of [-2.4, 2.4]) k.beam(f, [x, -0.5, 0], [x, 2.8, 0], 0.28, '#d9a86a');
    for (const [row, y] of [1, 2.3].entries()) {
      k.box(f, 0, y, 0, 5.4, 0.2, 1.1, '#c98a4e');
      for (let i = 0; i < 4; i++) {
        const x = -1.7 + i * 1.15;
        k.pillar(f, x, y + 0.2, 0, 0.3, 0.7, pick(['#ffe3b5', '#54cedd', '#ff8c6b', '#f0d6a8'], i + row + n), 0.46, 8);
      }
    }
  } else if (n % 4 === 2) {
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++) {
      const x = -2.1 + i * 1.45 + row * 0.72;
      k.box(f, x, -0.2 + row * 0.66, 0, 1.3, 0.6, 1, (i + row) % 2 ? '#e27a4e' : '#f2a06a');
    }
    k.glow(() => {
      for (const [x, z] of [[2.8, 1.2], [3.5, 0.4]]) k.ball(f, x, 0.15, z, 0.45, '#ffb03a', 0.3, 6, 3);
    });
  } else {
    chain(k, f, [[2.8, 0.2, 0.9], [1.9, 0.35, -0.3], [0.7, 0.55, 0], [-1, 0.6, 0.1]], 0.2, '#ff8a2e', 0.95);
    for (const x of [-0.8, 0.9]) for (const z of [-1, 1]) k.beam(f, [x, 0.55, 0], [x - 0.3, 0.05, z * 1.1], 0.36, '#e8622a', 0.2);
    k.ball(f, -1.6, 0.75, 0.1, 0.72, '#ffa23a', 0.5, 8, 4);
    eyes(k, f, [-1.7, 1.2, 0.35], 0.33, 0.22);
    for (const [x, z] of [[0.4, 0.2], [1.3, -0.2], [-0.5, -0.1]]) k.ball(f, x, 0.95, z, 0.2, '#ffe36a', 0.14, 5, 3);
  }
};

/** Moon dairy: milk churns, a paling fence, a visitor, or a survey flag beside its bootprints. */
export const moonBits: Trinket = (k, f, n) => {
  if (n % 4 === 0) {
    for (const [x, z] of [[0, 0], [1.6, 0.6], [0.7, -1.1]]) {
      k.pillar(f, x, -0.2, z, 0.65, 1.8, '#dce7f3', 0.65, 10);
      k.pillar(f, x, 1.6, z, 0.65, 0.45, '#aab9d2', 0.35, 10);
      k.pillar(f, x, 2.05, z, 0.42, 0.3, '#f0475a', 0.42, 10);
      k.pillar(f, x, 0.9, z, 0.69, 0.22, '#5a7fd0', 0.69, 10, false);
    }
  } else if (n % 4 === 1) {
    for (let i = 0; i < 6; i++) {
      const z = -5 + i * 2;
      k.beam(f, [0, -0.6, z], [0, 1.35, z], 0.3, '#fffdf2');
      k.ball(f, 0, 1.45, z, 0.22, '#f0475a', 0.22, 6, 3);
    }
    for (const y of [0.55, 1.05]) k.beam(f, [0, y, -5], [0, y, 5], 0.18, '#dfe6f7');
  } else if (n % 4 === 2) {
    k.ball(f, 0, 0.9, 0, 0.8, '#7df0b4', 1.05, 9, 5);
    k.ball(f, 0, 2.25, 0, 0.9, '#97f5c6', 0.75, 9, 5);
    eyes(k, f, [0, 2.35, 0.65], 0.36, 0.27);
    for (const x of [-1, 1]) {
      k.beam(f, [x * 0.3, 2.85, 0], [x * 0.8, 3.6, 0], 0.12, '#58c993');
      k.ball(f, x * 0.8, 3.7, 0, 0.22, '#ff8069', 0.22, 6, 3);
    }
    k.beam(f, [-0.6, 1.3, 0.2], [-1.4, 0.7, 0.5], 0.28, '#7df0b4');
  } else {
    k.beam(f, [0, -0.3, 0], [0, 3.4, 0], 0.16, '#cfd8ec');
    k.poly(f, '#ff8069', [[0, 3.4, 0], [2, 2.95, 0.15], [0, 2.4, 0]]);
    for (let i = 0; i < 5; i++) k.poly(f, '#6f6c98', ring(-0.6 + (i % 2) * 0.8, 0.09, 1 + i * 1.1, 0.32, 8, 0.5));
  }
};

/** Harbour: cargo, a café table, a planter with a cat, or a neon puddle. */
export const quayBits: Trinket = (k, f, n) => {
  if (n % 4 === 0) {
    for (const [x, y, z, s, tint] of [[0, 0, 0, 1.9, '#c9823f'], [2.1, 0, 0.5, 1.5, '#21b6a8'], [0.4, 1.9, 0, 1.3, '#e8603c']] as const) {
      k.box(f, x, y - 0.1, z, s, s, s, tint);
      k.box(f, x, y + s * 0.42, z, s + 0.08, s * 0.14, s + 0.08, CREAM, 0.9);
    }
    k.pillar(f, -2, -0.2, 0.6, 0.75, 1.8, '#3f6fc4', 0.75, 10);
    for (const y of [0.25, 1.15]) k.pillar(f, -2, y, 0.6, 0.8, 0.18, BRASS, 0.8, 10, false);
  } else if (n % 4 === 1) {
    k.pillar(f, 0, -0.2, 0, 0.16, 3.4, '#cfd8ec', 0.16, 6);
    for (let i = 0; i < 8; i++) {
      const rim = (j: number): Spot => [2 * cos((j * PI) / 4), 2.9, 2 * sin((j * PI) / 4)];
      k.poly(f, i % 2 ? '#ff508a' : CREAM, [[0, 3.8, 0], rim(i), rim(i + 1)]);
    }
    k.pillar(f, 0, 1.2, 0, 1.1, 0.16, '#35d6d0', 1.1, 10);
    for (const x of [-1.7, 1.7]) {
      k.pillar(f, x, -0.2, 0, 0.45, 0.95, '#8a6bd0', 0.5, 8);
      k.box(f, x * 1.25, 0.7, 0, 0.16, 1.1, 0.9, '#8a6bd0');
    }
    k.glow(() => k.ball(f, 0.4, 1.6, 0.3, 0.24, '#ffe66b', 0.3, 6, 3));
  } else if (n % 4 === 2) {
    k.box(f, 0, -0.3, 0, 3.6, 1.1, 1.4, '#7a4aa0');
    k.box(f, 0, 0.8, 0, 3.8, 0.18, 1.6, '#35d6d0');
    for (const [i, x] of [-1.2, -0.3].entries()) k.ball(f, x, 1.35 + i * 0.15, 0, 0.6, i ? '#4fdcb4' : '#2f9f8f', 0.65, 7, 4);
    const fur = pick(['#ff9d47', '#c9c4e8', '#3b3550'], n >> 2);
    k.ball(f, 1.1, 1.55, 0, 0.6, fur, 0.65, 8, 4);
    k.ball(f, 1, 2.4, 0.15, 0.45, fur, 0.42, 8, 4);
    for (const x of [-0.28, 0.28]) k.pillar(f, 1 + x, 2.65, 0.15, 0.17, 0.4, fur, 0, 4);
    eyes(k, f, [1, 2.45, 0.52], 0.17, 0.11, '#ffe66b');
  } else {
    const [water, shine] = n % 8 === 3 ? ['#35d6e8', '#a4fff5'] : ['#e8508f', '#ffb0d0'];
    k.glow(() => {
      k.poly(f, water, ring(0, 0.07, 0, 2.6, 11, 1.7));
      k.poly(f, shine, ring(0.5, 0.09, 0.2, 1.3, 9, 0.7));
    });
    k.pillar(f, -2.8, -0.2, -1, 0.14, 3.6, '#232a5e', 0.14, 6);
    k.glow(() => k.ball(f, -2.8, 3.7, -1, 0.55, '#ffe6ad', 0.65, 8, 4));
    k.pillar(f, -2.8, 4.25, -1, 0.6, 0.35, '#ff508a', 0.1, 8);
  }
};

/** A toothed wheel lying or leaning. */
function cog(k: Shapes, f: Frame, x: number, y: number, r: number, tint: string, hub: string) {
  plate(k, f, [x, y, 0], r, 0.55, tint, 14);
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5;
    k.beam(f, [x + r * 0.9 * cos(a), y + r * 0.9 * sin(a), 0], [x + r * 1.28 * cos(a), y + r * 1.28 * sin(a), 0], r * 0.28, tint);
  }
  plate(k, f, [x, y, 0.15], r * 0.55, 0.5, hub, 12);
  plate(k, f, [x, y, 0.3], r * 0.18, 0.5, '#4a3328', 8);
}

/** Borrowed time: spare wheels, an escaped spring, or a winding key. */
export const clockBits: Trinket = (k, f, n) => {
  if (n % 3 === 0) {
    cog(k, f, 0, 1.3, 1.6, '#cf7641', '#e8b04a');
    cog(k, f, 2.6, 0.6, 0.95, '#398e80', CREAM);
  } else if (n % 3 === 1) {
    const coil: Spot[] = Array.from({ length: 33 }, (_, i) => [0.65 * cos((i * PI) / 4), 0.1 + i * 0.065, 0.65 * sin((i * PI) / 4)]);
    chain(k, f, coil, 0.13, '#e8b04a');
    k.ball(f, coil[32][0], coil[32][1] + 0.35, coil[32][2], 0.4, '#c23a4c', 0.4, 8, 4);
    cog(k, f, 2.5, 0.45, 0.65, BRASS, '#398e80');
  } else {
    k.beam(f, [0, -0.4, 0], [0, 2, 0], 0.55, BRASS);
    k.box(f, 0.45, -0.1, 0, 0.6, 0.45, 0.5, BRASS);
    for (const x of [-0.85, 0.85]) hoop(k, f, [x, 2.55, 0], 0.75, 0.42, '#e8b04a', 0, 1, 10);
    k.ball(f, 0, 2.2, 0, 0.5, '#cf7641', 0.5, 7, 4);
    k.box(f, -2.4, -0.2, 0.8, 1.6, 1.2, 1.6, '#793c42');
  }
};

/** A paper boat with a lantern, bobbing on the canal. */
export function lanternBoat(k: Kit, along: number, x: number, n: number) {
  k.moving(k.afloat(along, x), (s, f) => {
    const hull = pick(['#fff1ca', '#8affd6', '#ffb0d0'], n);
    for (const z of [-1, 1]) s.poly(f, z > 0 ? hull : '#c9c4e8', [[-3, 1.5, 0], [-1.6, -0.3, z * 0.5], [1.6, -0.3, z * 0.5], [3, 1.5, 0], [1.4, 0.8, z * 1.2], [-1.4, 0.8, z * 1.2]]);
    s.poly(f, hull, [[-1.3, 0.8, 0], [1.3, 0.8, 0], [0, 3.1, 0]]);
    s.beam(f, [1.7, 0.8, 0], [1.7, 2.6, 0], 0.14, INK);
    s.glow(() => s.ball(f, 1.7, 2.8, 0, 0.45, '#ffd27a', 0.55, 7, 4));
  }, (boat, seconds) => {
    boat.position.y = 0.25 * swing(seconds, 3.5, n * 0.3);
    boat.rotation.z = 0.07 * swing(seconds, 4.3, n * 0.2);
  });
}
