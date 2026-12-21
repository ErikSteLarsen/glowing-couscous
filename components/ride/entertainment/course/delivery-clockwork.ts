import { letter, pip } from './delivery-pip';
import { BRASS, CREAM, INK, chain, cue, eyes, fringe, hoop, plate, room, swing, type Spot } from './delivery-toolbox';
import type { Frame, Shapes } from './kit';
import type { Sight } from './land';

const COPPER = '#cf7641', PATINA = '#398e80', NAVY = '#33406f', RED = '#d8453a', ROSEWOOD = '#793c42', GOLD = '#ffd06a', HONEY = '#ffae35';
const { sin, cos, PI } = Math;

/** A toothed wheel that faces the rider. */
function cog(k: Shapes, f: Frame, [x, y, z]: Spot, radius: number, tint: string, face: string, depth = 1.4) {
  const teeth = Math.round(radius * 1.3 + 5), inner = radius * 0.84;
  plate(k, f, [x, y, z], inner, depth, tint, teeth * 2);
  for (let i = 0; i < teeth; i++) {
    const a = (i * 2 * PI) / teeth, half = 0.9 / teeth;
    const at = (turn: number, r: number, side: number): Spot => [x + r * cos(a + turn), y + r * sin(a + turn), z + (side * depth) / 2];
    for (const side of [-1, 1]) k.poly(f, tint, [at(-half * 2, inner * 0.97, side), at(half * 2, inner * 0.97, side), at(half * 1.3, radius, side), at(-half * 1.3, radius, side)]);
    k.poly(f, tint, [at(-half * 1.3, radius, -1), at(half * 1.3, radius, -1), at(half * 1.3, radius, 1), at(-half * 1.3, radius, 1)], 1.1);
    for (const s of [-1, 1]) k.poly(f, tint, [at(s * half * 2, inner * 0.97, -1), at(s * half * 1.3, radius, -1), at(s * half * 1.3, radius, 1), at(s * half * 2, inner * 0.97, 1)], 0.75);
  }
  const front = z + depth / 2;
  plate(k, f, [x, y, front], radius * 0.68, 0.16, face, 18);
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3;
    plate(k, f, [x + radius * 0.42 * cos(a), y + radius * 0.42 * sin(a), front + 0.06], radius * 0.13, 0.12, '#59435a', 9);
  }
  plate(k, f, [x, y, front + 0.25], radius * 0.2, 0.5, BRASS, 10);
  plate(k, f, [x, y, front + 0.5], radius * 0.09, 0.3, INK, 8);
}

const clockSights: Sight[] = [
  {
    name: 'Alarm clock', at: 7260, clear: room(21, 8),
    build(k) {
      const f = k.ground(0, 20, -0.2);
      for (const x of [-1, 1]) { k.beam(f, [x * 2.6, 3.6, 0], [x * 4.6, -0.3, 0.6], 1.1, BRASS, 0.6); k.ball(f, x * 4.7, 0.2, 0.6, 0.7, RED); }
      plate(k, f, [0, 7.4, 0], 5.6, 3.4, BRASS, 20);
      plate(k, f, [0, 7.4, 1.75], 5, 0.3, '#e08f35', 20);
      plate(k, f, [0, 7.4, 1.9], 4.6, 0.2, CREAM, 20);
      for (let i = 0; i < 12; i++) { const a = (i * PI) / 6, r = i % 3 ? 3.7 : 3.3; k.beam(f, [r * cos(a), 7.4 + r * sin(a), 2.05], [4.2 * cos(a), 7.4 + 4.2 * sin(a), 2.05], i % 3 ? 0.22 : 0.42, INK); }
      eyes(k, f, [0, 8.7, 2.1], 1.5, 0.72, '#ffffff');
      hoop(k, f, [0, 6.6, 2.1], 1.9, 0.38, RED, 0.55, 0.95, 8);
      k.beam(f, [0, 7.4, 2.2], [-2.6, 6.6, 2.2], 0.36, INK, 0.15);
      k.moving(k.ground(0, 20, -0.2, 13), (s, g) => {
        for (const x of [-1, 1]) {
          s.ball(g, x * 3, 0.2, 0, 2.2, RED, 1.7, 10, 6);
          s.pillar(g, x * 3, -1.3, 0, 2.3, 0.4, GOLD, 2.3, 12);
          s.ball(g, x * 3, 2, 0, 0.4, GOLD);
        }
        s.beam(g, [0, -1, 0], [0, 2.2, 0], 0.35, INK);
      }, (o, t, gap) => { const loud = cue(gap, 90, 60); o.position.y = 0.16 * loud * swing(t, 0.17); });
      k.moving(k.ground(0, 20, -0.2, 13.2), (s, g) => { s.beam(g, [0, 0, 0.3], [0, 2.6, 0.3], 0.3, INK); s.ball(g, 0, 2.8, 0.3, 0.8, GOLD, 0.6, 7, 4); }, (o, t, gap) => { o.rotation.z = 0.44 * cue(gap, 90, 60) * swing(t, 0.34); });
    },
  },
  {
    name: 'Three cogwheels', at: 7370, clear: [[-26, 24, -40, -10]],
    build(k) {
      const back = k.ground(0, -25);
      for (const x of [-13, 0, 13]) for (const z of [-3]) { k.beam(back, [x - 3, -3, z], [x, 9, z], 1, NAVY); k.beam(back, [x + 3, -3, z], [x, 9, z], 1, NAVY); }
      k.beam(back, [-14, 9, -3], [14, 9, -3], 1.1, BRASS);
      // Neighbours turn against each other, slower the bigger they are.
      for (const [x, y, r, tint, face, period] of [[-11, 8.5, 5.6, PATINA, '#8fd6b9', 9], [1.5, 13.4, 8.4, COPPER, GOLD, -13.5], [13.2, 8.4, 5.6, '#e0a13a', '#fff0b8', 9]] as const)
        k.moving(k.ground(0, -25, 0, y), (s, g) => cog(s, g, [0, 0, 0], r, tint, face, 1.8), (o, t) => { o.position.x = x; o.rotation.z = (t * 2 * PI) / period; });
    },
  },
  {
    name: 'Hourglass', at: 7480, clear: room(19, 6),
    build(k) {
      const f = k.ground(0, 18.5);
      for (const y of [-0.6, 13.4]) { k.pillar(f, 0, y, 0, 5.2, 1.2, ROSEWOOD, 5.2, 12); k.pillar(f, 0, y + (y < 0 ? 1.2 : -0.5), 0, 4.6, 0.5, BRASS, 4.6, 12); }
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2 + PI / 4, [x, z] = [4.4 * cos(a), 4.4 * sin(a)];
        k.beam(f, [x, 0.6, z], [x, 13.4, z], 0.6, ROSEWOOD);
        for (const y of [3.4, 7, 10.6]) k.ball(f, x, y, z, 0.5, BRASS, 0.4, 6, 3);
      }
      // Glass is drawn as thin ribs, so the sand inside stays visible.
      for (let i = 0; i < 10; i++) {
        const a = (i * PI) / 5;
        chain(k, f, [[3.6, 0.8], [3.7, 3], [2.4, 5.4], [0.5, 7], [2.4, 8.6], [3.7, 11], [3.6, 13.2]].map(([r, y]): Spot => [r * cos(a), y, r * sin(a)]), 0.12, '#d9f5f0');
      }
      k.glow(() => k.pillar(f, 0, 1.4, 0, 0.16, 6, '#fff0b0', 0.16, 5));
      const full = (t: number) => 0.5 + 0.45 * swing(t, 18);
      k.moving(k.ground(0, 18.5, 0, 7.2), (s, g) => { s.pillar(g, 0, 0, 0, 0.25, 4.6, HONEY, 3.3, 12); s.pillar(g, 0, 4.6, 0, 3.3, 0.1, '#ffd98a', 3.3, 12); }, (o, t) => { const size = 0.35 + 0.65 * full(t); o.scale.set(size, size, size); });
      k.moving(k.ground(0, 18.5, 0, 1.1), (s, g) => s.pillar(g, 0, 0, 0, 3.4, 4.4, HONEY, 0.25, 12), (o, t) => { o.scale.y = 0.3 + 0.7 * (1 - full(t)); });
    },
  },
  {
    name: 'Pendulum towers', at: 7590, clear: [[-9, 9, -26, -9], [-9, 9, 9, 26]],
    build(k) {
      for (const [n, x] of [-17, 17].entries()) {
        const f = k.ground(0, x);
        for (const u of [-1, 1]) for (const z of [-1, 1]) k.beam(f, [u * 5, -2, z * 3], [u * 3.2, 18, z * 1.8], 0.9, NAVY, 0.7);
        for (const y of [6, 12]) for (const z of [-2.2, 2.2]) k.beam(f, [-4, y, z], [4, y, z], 0.4, BRASS);
        k.box(f, 0, 17, 0, 8, 6.4, 5, n ? PATINA : ROSEWOOD);
        k.box(f, 0, 16.6, 0, 8.8, 0.7, 5.8, BRASS);
        k.roof(f, 0, 23.4, 0, 9, 4, 6, RED, CREAM, 'z');
        plate(k, f, [0, 20.2, 2.6], 2.8, 0.3, BRASS, 16);
        k.glow(() => plate(k, f, [0, 20.2, 2.75], 2.4, 0.2, '#fff6d4', 16));
        k.moving(k.ground(0, x, 0, 20.2), (s, g) => { for (const u of [-0.9, 0.9]) s.ball(g, u, 0.2, 3, 0.52, INK, 0.8, 7, 4); hoop(s, g, [0, -0.4, 3], 1.1, 0.24, INK, 0.6, 0.9, 5); }, (o, t) => { o.position.x = 0.45 * swing(t, 5, n / 2); });
        k.moving(k.ground(0, x, 0, 16.5), (s, g) => {
          s.beam(g, [0, 0, 0], [0, -10.5, 0], 0.5, BRASS);
          plate(s, g, [0, -11.4, 0], 2.3, 1.1, '#ffc04d', 16);
          plate(s, g, [0, -11.4, 0.6], 1.5, 0.2, '#fff0b8', 14);
        }, (o, t) => { o.rotation.z = 0.24 * swing(t, 4, n / 2); });
      }
    },
  },
  {
    name: 'Cuckoo house', at: 7700, clear: room(-21, 9),
    build(k) {
      const f = k.ground(0, -21, 0.25, -2);
      k.box(f, 0, -2, 0, 10.5, 12.5, 8, '#a8623f');
      for (let y = 0.8; y < 10; y += 1.7) k.box(f, 0, y, 0, 10.7, 0.2, 8.2, '#7d432f');
      k.roof(f, 0, 10.5, 0, 14, 7.5, 11, RED, '#c67a4c', 'z');
      for (const x of [-1, 1]) for (let i = 0; i < 5; i++) k.ball(f, x * (1.2 + i * 1.45), 17 - i * 1.55, 5.7, 0.65, CREAM, 0.65, 6, 3);
      plate(k, f, [0, 4.6, 4.1], 2.8, 0.5, BRASS, 16);
      plate(k, f, [0, 4.6, 4.4], 2.4, 0.2, CREAM, 16);
      k.beam(f, [0, 4.6, 4.6], [0, 6.6, 4.6], 0.3, INK);
      k.beam(f, [0, 4.6, 4.6], [1.3, 4, 4.6], 0.36, INK);
      k.box(f, 0, 8.2, 4.05, 4.4, 5, 0.2, '#3b2530');
      for (const x of [-4, 4]) { k.beam(f, [x * 0.5, -0.5, 4.3], [x * 0.5, 1.4, 4.3], 0.16, BRASS); k.pillar(f, x * 0.5, -0.3, 4.6, 0.5, 1.6, '#4b7a48', 0.3, 7); }
      for (const x of [-1, 1])
        k.moving(k.ground(0, -21, 0.25, 6.2), (s, g) => { s.box(g, -x * 1.1, 0, 0, 2.2, 5, 0.3, PATINA); s.box(g, -x * 1.1, 0.7, 0.18, 1.3, 1.5, 0.12, '#8fd6b9'); s.box(g, -x * 1.1, 2.9, 0.18, 1.3, 1.5, 0.12, '#8fd6b9'); }, (o, t, gap) => { o.position.set(x * 2.2, 0, 4.3); o.rotation.y = x * 2.2 * cue(gap, 90, 68); });
      k.moving(k.ground(0, -21, 0.25, 7), (s, g) => {
        chain(s, g, Array.from({ length: 11 }, (_, i): Spot => [i % 2 ? 0.7 : -0.7, 0.6 + (i % 4 < 2 ? 0.6 : -0.4), -8 + i * 0.8]), 0.3, '#c9d3ea');
        s.box(g, 0, -0.3, 0.3, 4.4, 0.4, 2.6, BRASS);
        pip(s, g, { scale: 0.95 });
      }, (o, t, gap) => { const out = cue(gap, 74, 44); o.position.z = 0.4 + 6.4 * out; o.position.y = 0.4 * out * swing(t, 0.8); });
    },
  },
  {
    name: 'Music box', at: 7810, clear: room(21, 9),
    build(k) {
      const f = k.ground(0, 21, -0.2);
      k.box(f, 0, -1.5, 0, 13, 5.2, 9.5, ROSEWOOD);
      for (const y of [-0.2, 3.4]) k.box(f, 0, y, 0, 13.5, 0.5, 10, BRASS);
      for (const x of [-4, 0, 4]) { plate(k, f, [x, 1.7, 4.85], 1, 0.2, GOLD, 8); plate(k, f, [x, 1.7, 5], 0.5, 0.2, RED, 6); }
      const lid = (x: number, up: number, z = 0): Spot => [x, 3.9 + up, -4.6 - up * 0.3 + z];
      k.poly(f, '#93505a', [lid(-6.6, 0), lid(6.6, 0), lid(6.6, 9.4), lid(-6.6, 9.4)]);
      k.poly(f, '#ffe3c4', [lid(-5.8, 0.8, 0.15), lid(5.8, 0.8, 0.15), lid(5.8, 8.6, 0.15), lid(-5.8, 8.6, 0.15)]);
      chain(k, f, [lid(-6.6, 0), lid(-6.6, 9.4), lid(6.6, 9.4), lid(6.6, 0)], 0.5, BRASS);
      for (const [x, y] of [[-3.5, 6], [0, 7], [3.5, 5.6]]) { k.ball(f, x, 3.9 + y, -4 - y * 0.3, 0.55, RED, 0.45, 6, 3); k.beam(f, [x + 0.45, 3.9 + y, -4 - y * 0.3], [x + 0.45, 5.7 + y, -4.4 - y * 0.3], 0.16, INK); }
      k.moving(k.ground(0, 21, -0.2, 3.9), (s, g) => {
        s.pillar(g, 0, 0, 0, 4.2, 0.5, CREAM, 4.2, 16);
        for (let i = 0; i < 3; i++) {
          const a = (i * 2 * PI) / 3, [x, z] = [2.5 * cos(a), 2.5 * sin(a)], tint = ['#ff7f93', '#6fd5c4', '#ffc04d'][i];
          s.beam(g, [x, 0.5, z], [x, 3, z], 0.3, '#c9d3ea');
          s.pillar(g, x, 2.2, z, 1.75, 1.1, tint, 0.45, 9);
          s.pillar(g, x, 3.2, z, 0.45, 1.3, tint, 0.6, 7);
          s.ball(g, x, 5.2, z, 0.72, '#dbe4f5', 0.72, 8, 5);
          s.ball(g, x, 6, z, 0.36, BRASS);
          for (const side of [-1, 1]) chain(s, g, [[x + side * 0.5, 4.2, z], [x + side * 1.3, 5.2, z], [x + side * 0.4, 6.8, z]], 0.24, '#dbe4f5');
          for (const side of [-1, 1]) s.ball(g, x + side * 0.28, 5.3, z + 0.6, 0.15, INK, 0.2, 5, 3);
        }
      }, (o, t) => { o.rotation.y = t * 0.9; });
      k.moving(k.ground(0, 21, -0.2, 1.8), (s, g) => { s.beam(g, [-6.6, 0, 1], [-8.2, 0, 1], 0.4, BRASS); s.beam(g, [-8.2, 0, 1], [-8.2, 1.7, 1], 0.4, BRASS); s.ball(g, -8.2, 2, 1, 0.55, RED); }, (o, t) => { o.rotation.x = t * 1.8; });
    },
  },
  {
    name: 'Rubber stamp', at: 7920, clear: room(-17, 7),
    build(k) {
      const f = k.ground(0, -17.5, 0.2);
      for (const [i, tint] of ['#3d7fd6', '#66b8f0', '#4a92e0'].entries()) {
        k.box((x, y, z) => f(x * cos(i * 0.2 - 0.2) + z * sin(i * 0.2 - 0.2), y, z * cos(i * 0.2 - 0.2) - x * sin(i * 0.2 - 0.2)), 0, -0.4 + i * 0.75, 0, 9, 0.7, 6.4, tint);
      }
      // The envelope on top leans towards the rider so its seal can be seen.
      letter(k, f, -3.6, 1.7, 3.6, 1.5);
      k.moving(k.ground(0, -17.5, 0.2, 2.2), (s, g) => {
        s.box(g, 1.2, 0, -0.6, 5.6, 0.6, 4, '#ff395d');
        s.box(g, 1.2, 0.6, -0.6, 6, 1.4, 4.4, ROSEWOOD);
        s.pillar(g, 1.2, 2, -0.6, 1, 0.8, BRASS, 0.8, 10);
        s.pillar(g, 1.2, 2.8, -0.6, 0.7, 2.8, BRASS, 1, 10);
        s.ball(g, 1.2, 7.2, -0.6, 2.1, '#3f9c5a', 2, 10, 6);
        s.ball(g, 0.6, 8, 0.4, 0.7, '#8fdc92', 0.5, 6, 3);
      }, (o, t) => { const beat = Math.max(0, swing(t, 2.6)); o.position.y = 3.6 * Math.sqrt(beat); });
    },
  },
  {
    name: 'Paper rollers', at: 8040, clear: [[-14, 14, -25, -9], [-14, 14, 9, 25]],
    build(k) {
      // A sheet of paper runs over the road from roller to roller, and is folded into an envelope at the end.
      for (const x of [-15, 15]) for (const along of [-9, 9]) {
        const f = k.ground(along, x);
        k.pillar(f, 0, -2, 0, 3, 3.4, NAVY, 2.6, 10);
        k.pillar(f, 0, 1.2, 0, 1.7, 11, '#aab3c9', 1.7, 12);
        for (let i = 0; i < 5; i++) k.pillar(f, 0, 2 + i * 2.1, 0, 1.78, 0.7, i % 2 ? RED : '#5b6b98', 1.78, 12, false);
        k.pillar(f, 0, 12.2, 0, 2.2, 0.8, BRASS, 2.2, 12);
        k.moving(k.ground(along, x, 0, 13), (s, g) => cog(s, g, [0, 1.3, 0], 2.7, COPPER, GOLD, 1.2), (o, t) => { o.position.y = 0; o.rotation.y = t; });
      }
      const paper = (along: number, side: number, up: number) => k.along(along, side, up);
      for (let i = 0; i < 12; i++) {
        const [a, b] = [i, i + 1].map((n) => -13 + (n * 26) / 12), sag = (n: number) => 14.2 + 0.5 * cos(n * 0.7);
        k.quad(i % 2 ? CREAM : '#ffe3b0', paper(9, a, sag(a)), paper(9, b, sag(b)), paper(-9, b, sag(b)), paper(-9, a, sag(a)));
      }
      const front = k.road(-9.2);
      k.poly(front, '#79daff', [[-13, 14.6, 0], [13, 14.6, 0], [13, 20.6, 0], [-13, 20.6, 0]]);
      k.poly(front, '#a5e8ff', [[-13, 20.6, 0.1], [13, 20.6, 0.1], [0, 16, 0.4]]);
      for (const x of [-1, 1]) { k.beam(front, [x * 13, 20.6, 0.3], [0, 16, 0.6], 0.35, '#3655cb'); k.ball(front, x * 0.85, 17, 0.7, 1.15, '#ff395d', 1.1, 9, 5); }
      k.poly(front, '#ff395d', [[-1.95, 16.7, 1.5], [1.95, 16.7, 1.5], [0, 14.3, 1.5]]);
    },
  },
];

export const borrowedTime: Sight[] = [
  ...clockSights,
  ...fringe('Pistons and wheels', 7212, 8090, 31, clockSights, (k, side, n) => {
    const f = k.ground(0, side * (14 + k.random() * 11), k.random() - 0.5);
    const r = 2.2 + k.random() * 1.9, tint = [COPPER, PATINA, '#e0a13a'][n % 3];
    if (n % 3 !== 1) cog(k, f, [0, r * (n % 2 ? 0.35 : 0.8), 0], r, tint, [GOLD, '#8fd6b9', CREAM][n % 3], 0.9);
    for (const [i, h] of [3 + k.random() * 3, 2 + k.random() * 2].entries()) {
      const x = 2.6 + i * 2 + r * 0.3, z = i * 1.4 - 0.5;
      k.pillar(f, x, -1.5, z, 0.85, h + 1.5, i ? COPPER : PATINA, 0.85, 8);
      k.pillar(f, x, h * 0.45, z, 1, 0.4, BRASS, 1, 8);
      k.pillar(f, x, h, z, 1.15, 0.5, BRASS, 1.15, 8);
      k.pillar(f, x, h + 0.5, z, 0.45, 1.5, '#dfe5ef', 0.45, 7);
      k.ball(f, x, h + 2.2, z, 0.7, i ? RED : GOLD, 0.55, 7, 4);
    }
  }),
];
