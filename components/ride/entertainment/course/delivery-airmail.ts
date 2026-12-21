import { letter, pip } from './delivery-pip';
import { BRASS, CREAM, INK, chain, cue, eyes, fringe, hoop, plate, room, swing, type Spot } from './delivery-toolbox';
import type { Frame, Shapes } from './kit';
import type { Sight } from './land';
import { person } from './props';

const BLUE = '#3166a7', SKY = '#79daff', INDIGO = '#3655cb', CORAL = '#ff6453', VERMILION = '#e6472f', HEART = '#ff395d', WHITE = '#fffaf0', KRAFT = '#c28851', TEAL = '#2f9f9a';
const { sin, cos, PI } = Math;

function heart(k: Shapes, f: Frame, [x, y, z]: Spot, size: number) {
  const outline = Array.from({ length: 20 }, (_, i): [number, number] => {
    const a = (i * PI) / 10;
    return [16 * sin(a) ** 3, 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)].map((v) => (v * size) / 32) as [number, number];
  });
  for (const [i, a] of outline.entries()) {
    const b = outline[(i + 1) % outline.length];
    k.poly(f, HEART, [[x, y, z], [x + a[0], y + a[1], z], [x + b[0], y + b[1], z]]);
  }
}

function parcel(k: Shapes, f: Frame, y: number, w: number, h: number, tint: string, turn: number) {
  const g: Frame = (u, v, z) => f(u * cos(turn) + z * sin(turn), v, z * cos(turn) - u * sin(turn));
  k.box(g, 0, y, 0, w, h, w * 0.85, tint);
  k.box(g, 0, y - 0.02, 0, w * 0.16, h + 0.08, w * 0.85 + 0.12, CREAM);
  k.box(g, 0, y - 0.02, 0, w + 0.12, h + 0.08, w * 0.14, CREAM);
  k.box(g, w * 0.28, y + h * 0.56, w * 0.43, w * 0.24, h * 0.26, 0.08, HEART);
}

/** A goose folded from paper, flying towards the road. */
function goose(k: Shapes, f: Frame, x: number, y: number, z: number) {
  const at = (u: number, v: number, w: number): Spot => [x + u, y + v, z + w];
  k.poly(f, WHITE, [at(-2.6, 0.4, 0), at(0, -0.5, 0.7), at(2.8, 0.7, 0)]);
  k.poly(f, '#dfe5ef', [at(-2.6, 0.4, 0), at(0, -0.5, -0.7), at(2.8, 0.7, 0)]);
  k.poly(f, WHITE, [at(-2.2, 0.4, 0), at(-3.8, 1.4, 0), at(-4.3, 1.1, 0.25), at(-2.4, -0.1, 0.35)]);
  k.poly(f, '#ff9a3d', [at(-4.2, 1.35, 0), at(-5.2, 0.95, 0), at(-4.2, 0.95, 0.2)]);
  for (const side of [-1, 1]) {
    k.poly(f, side > 0 ? WHITE : '#ccd8ea', [at(-1.4, 0.4, 0), at(1.4, 0.5, 0), at(1.4, 1.9, side * 2.3)]);
    k.poly(f, BLUE, [at(-0.1, 1.1, side * 1.15), at(1.4, 1.2, side * 1.15), at(1.5, 2.1, side * 3)]);
  }
}

const airSights: Sight[] = [
  {
    name: 'Flying post office', at: 8160, clear: room(-21, 12),
    build(k) {
      const f = k.ground(0, -21, 0.2);
      k.box(f, 0, -2, 0, 12, 9, 8, BLUE);
      for (let y = 0.6; y < 7; y += 0.9) k.box(f, 0, y, 0, 12.1, 0.14, 8.1, '#4b86cc');
      k.roof(f, 0, 7, 0, 13, 4, 9.5, VERMILION, BLUE, 'z');
      k.box(f, 0, 7, 0, 4.4, 5.6, 4.4, BLUE);
      k.pillar(f, 0, 12.6, 0, 3.9, 3.6, VERMILION, 0.2, 4);
      k.ball(f, 0, 16.4, 0, 0.5, BRASS);
      for (const x of [-6, 6]) k.box(f, x, -1, 4, 0.5, 8, 0.4, CREAM);
      k.box(f, 0, 6.6, 4.1, 12.6, 0.5, 0.4, CREAM);
      k.box(f, 0, 0, 4.05, 2.8, 4.6, 0.25, CREAM);
      k.box(f, 0, 0, 4.2, 2.1, 4, 0.2, VERMILION);
      for (const x of [-4, 4]) { k.box(f, x, 2, 4.05, 2.8, 3, 0.2, CREAM); k.glow(() => k.box(f, x, 2.3, 4.2, 2.2, 2.4, 0.1, '#ffe08a')); k.box(f, x, 1.5, 4.5, 3, 0.7, 0.9, '#58a05a'); for (const u of [-0.8, 0, 0.8]) k.ball(f, x + u, 2.4, 4.7, 0.42, u ? CORAL : BRASS, 0.42, 6, 3); }
      plate(k, f, [0, 10.4, 2.3], 1.6, 0.3, CREAM, 14);
      k.beam(f, [0, 10.4, 2.55], [0, 11.5, 2.55], 0.2, INK);
      k.beam(f, [0, 10.4, 2.55], [0.8, 10.2, 2.55], 0.24, INK);
      for (const side of [-1, 1])
        k.moving(k.ground(0, -21, 0.2, 5.6), (s, g) => {
          for (let i = 0; i < 5; i++) s.poly(g, i % 2 ? '#dfe9f7' : WHITE, [[0, 1.6 - i * 0.7, 0.05 * i], [side * (9.6 - i * 1.1), 5.4 - i * 1.6, 0.3 + 0.1 * i], [side * (9 - i * 1.3), 3.6 - i * 1.5, 0.3 + 0.1 * i], [0, -0.2 - i * 0.6, 0.05 * i]]);
        }, (o, t) => { o.position.set(side * 5.8, 0, 2.6); o.rotation.z = side * (0.12 + 0.3 * swing(t, 2.8)); });
    },
  },
  {
    name: 'Parcel tower', at: 8270, clear: room(18, 6),
    build(k) {
      const f = k.ground(0, 17.5);
      for (const [y, w, h, tint, turn] of [[-0.6, 7.4, 3.4, KRAFT, 0.15], [2.8, 6.2, 2.6, '#ffb68c', -0.2], [5.4, 5.4, 2.4, SKY, 0.3], [7.8, 4.6, 2, KRAFT, -0.1]] as const) parcel(k, f, y, w, h, tint, turn);
      k.moving(k.ground(0, 17.5, 0, 9.8), (s, g) => {
        parcel(s, g, 0, 3.8, 2, '#ffb68c', 0.25);
        s.box(g, 0, 2, -1.5, 4, 0.3, 1.4, KRAFT);
        for (const x of [-0.7, 0.7]) { s.beam(g, [x, 1.9, 0.4], [x * 1.5, 4, 0.6], 0.32, '#82e1ad'); s.ball(g, x * 1.5, 4.2, 0.6, 0.6, CREAM, 0.6, 7, 4); s.ball(g, x * 1.5, 4.2, 1.05, 0.34, INK, 0.34, 6, 3); }
      }, (o, t) => { o.position.y = 1.3 * Math.max(0, swing(t, 1.7)); o.rotation.z = 0.08 * swing(t, 3.4); });
    },
  },
  {
    name: 'Paper geese', at: 8380,
    build(k) {
      for (const x of [-25, 25])
        k.moving(k.ground(0, x, 0, 15), (s, f) => {
          for (const [i, u] of [0, 1, 1, 2, 2].entries()) goose(s, f, u * 4.4 - 4, (i % 2) * 0.8, (i % 2 ? 1 : -1) * u * 4.4);
        }, (o, t, gap) => { const near = cue(gap, 120, 20); o.position.set(7 - 8 * near, 6 * near + swing(t, 3), 0); o.rotation.z = -0.15 - 0.2 * near; o.rotation.x = 0.12 * swing(t, 2.4); });
    },
  },
  {
    name: 'Airmail balloon', at: 8490, clear: room(-22, 9),
    build(k) {
      k.moving(k.ground(0, -23, 0, 3), (s, f) => {
        const sides = 14, rings = [[5.4, 1.2], [6.8, 3.6], [9.4, 6.4], [13, 7.6], [16.6, 6.4], [19, 3.6], [20, 0]];
        for (let j = 1; j < rings.length; j++) for (let i = 0; i < sides; i++) {
          const at = (n: number, turn: number): Spot => { const a = (turn * 2 * PI) / sides; return [rings[n][1] * cos(a), rings[n][0], rings[n][1] * sin(a)]; };
          s.poly(f, i % 2 ? CREAM : VERMILION, [at(j - 1, i), at(j - 1, i + 1), at(j, i + 1), at(j, i)], 0.9 + j * 0.02);
        }
        for (let i = 0; i < 16; i++) { const a = (i * PI) / 8; s.ball(f, 7.7 * cos(a), 13, 7.7 * sin(a), 0.55, INDIGO, 0.55, 5, 3); }
        for (const x of [-1, 1]) for (const z of [-1, 1]) s.beam(f, [x * 1.9, 2.4, z * 1.1], [x * 1, 5.6, z * 0.8], 0.16, INK);
        letter(s, f, 0, -0.4, 1.3, 1.6);
        s.box(f, 0, -0.4, 0, 4.4, 2.7, 2.6, '#a86f3e');
        s.box(f, 0, 2.2, 0, 4.8, 0.4, 3, '#d39a5b');
        pip(s, f, { x: 0.4, y: 1.5, scale: 0.72, carrying: false, cap: false });
      }, (o, t, gap) => { o.position.y = 7 - 4 * cue(gap, 100, 20) + 0.5 * swing(t, 4); o.rotation.z = 0.05 * swing(t, 5); });
      k.moving(k.ground(0, -23, 0, 6.6), (s, f) => { s.beam(f, [0, 0, 0], [-0.9, 1.8, 0], 0.32, '#82e1ad'); s.pillar(f, -1, 1.8, 0, 0.6, 0.5, INDIGO, 0.5, 8); s.box(f, -1.6, 1.8, 0, 0.8, 0.12, 0.9, '#2c46ab'); }, (o, t, gap) => { o.position.set(-1.4, 7 - 4 * cue(gap, 100, 20) + 0.5 * swing(t, 4), 1.2); o.rotation.z = 0.5 * swing(t, 1.1); });
    },
  },
  {
    name: 'Sorting machine', at: 8600, clear: [[-9, 9, 10, 32]],
    build(k) {
      const f = k.ground(0, 21);
      k.box(f, 3, -2, 0, 7, 9, 7, TEAL);
      for (const y of [0.8, 6]) k.box(f, 3, y, 0, 7.3, 0.5, 7.3, BRASS);
      k.pillar(f, 3, 7, 0, 1.4, 2, BRASS, 1.4, 10);
      k.pillar(f, 3, 9, 0, 1.5, 5, TEAL, 5.2, 12, false);
      k.pillar(f, 3, 13.8, 0, 5.4, 0.7, BRASS, 5.4, 12, false);
      for (const [x, y, z, turn] of [[1, 13.4, 1, 0.4], [4.6, 13.8, -0.6, -0.5], [3, 14.6, 0.8, 0.1]]) letter(k, (u, v, w) => f(x + u * cos(turn) - v * sin(turn), y + v * cos(turn) + u * sin(turn), z + w), 0, 0, 0, 1.2);
      eyes(k, f, [3, 4.2, 3.6], 1.6, 0.9);
      k.box(f, 3, 1.9, 3.6, 3.6, 0.9, 0.3, INK);
      k.box(f, -3.6, 2.4, 1.4, 10, 0.5, 3.4, INK);
      k.box(f, -3.6, 2.2, 3.2, 10.2, 0.8, 0.25, VERMILION);
      for (const x of [-8, -3.6, 0]) for (const z of [0.2, 2.8]) k.beam(f, [x, -1.6, z], [x, 2.4, z], 0.4, '#5b6b98');
      k.moving(k.ground(0, 21, 0, 2.9), (s, g) => { for (const x of [0, 3.6, 7.2]) letter(s, g, x, 0, 0, 1); }, (o, t) => { o.position.set(-0.2 - ((t * 1.4) % 3.6) - 4.8 + 1.4, 0, 1.6); });
      for (const y of [8.2]) k.moving(k.ground(0, 21, 0, y), (s, g) => { plate(s, g, [0, 0, 0], 1.4, 0.5, VERMILION, 8); for (let i = 0; i < 4; i++) { const a = (i * PI) / 2; s.beam(g, [0, 0, 0.3], [1.9 * cos(a), 1.9 * sin(a), 0.3], 0.4, CREAM); } }, (o, t) => { o.position.set(3, 0, 3); o.rotation.z = t * 2; });
    },
  },
  {
    name: 'For you', at: 8720, clear: [[-12, 14, -30, -9], [-22, 8, 9, 30]],
    build(k) {
      const road = k.road(0);
      for (const x of [-14.5, 14.5]) {
        const f = k.ground(0, x);
        k.box(f, 0, -2, 0, 6.6, 4, 5.6, '#28346b');
        k.box(f, 0, 2, 0, 6, 7.4, 5, CORAL);
        k.box(f, 0, 9.2, 0, 6.6, 1, 5.6, '#ff8a72');
        k.box(f, 0, 6, 2.55, 4, 0.8, 0.2, INK);
        k.box(f, 0, 6.9, 2.6, 4.4, 0.35, 0.5, CREAM);
        k.box(f, 0, 3, 2.55, 3, 2, 0.15, CREAM);
        k.box(f, 0, 3.4, 2.65, 1.8, 0.3, 0.1, INDIGO);
      }
      // The pocket of the envelope: back sheet, then the front with its seams.
      const [low, high, wide] = [9.4, 16.8, 16];
      k.poly(road, '#4d9fd4', [[-wide, low, -1.6], [wide, low, -1.6], [wide, high, -1.6], [-wide, high, -1.6]]);
      k.box(road, 0, low - 0.1, -0.4, wide * 2, 0.4, 2.6, INDIGO);
      for (const x of [-1, 1]) {
        k.poly(road, SKY, [[x * wide, low, 0.6], [x * wide, high, 0.6], [x * 1.4, low + 3.6, 0.7]]);
        k.beam(road, [x * wide, high, 0.8], [0, low + 3.4, 1], 0.36, INDIGO);
        k.beam(road, [x * wide, low + 0.2, 1], [x * 1.6, low + 3.9, 1.1], 0.26, '#58b3e6');
        k.beam(road, [x * wide, low, 0.7], [x * wide, high, 0.7], 0.5, CREAM);
      }
      k.poly(road, '#92e4ff', [[-wide, low, 0.8], [wide, low, 0.8], [0, low + 4.5, 0.95]]);
      // The flap swings up, then the card rises in front of it.
      k.moving(k.road(0), (s, f) => {
        s.poly(f, '#58c4ef', [[-wide, 0, 0.1], [wide, 0, 0.1], [0, -5.6, 0.1]]);
        s.poly(f, '#ffdf9a', [[-wide, 0, -0.1], [wide, 0, -0.1], [0, -5.6, -0.1]]);
        for (const x of [-1, 1]) s.beam(f, [x * wide, 0, 0.2], [0, -5.6, 0.2], 0.4, INDIGO);
        heart(s, f, [0, -4.6, 0.6], 4);
        heart(s, f, [0, -4.6, -0.6], 4);
      }, (o, t, gap) => { o.position.set(0, high, 1.1 - 2.4 * cue(gap, 190, 145)); o.rotation.x = -PI * cue(gap, 190, 145); });
      k.moving(k.road(0), (s, f) => {
        s.poly(f, WHITE, [[-9.5, 0, 0], [9.5, 0, 0], [9.5, 9.4, 0], [-9.5, 9.4, 0]]);
        for (const [a, b] of [[[-9, 0.5], [-9, 8.9]], [[-9, 8.9], [9, 8.9]], [[9, 8.9], [9, 0.5]]] as const) s.beam(f, [a[0], a[1], 0.1], [b[0], b[1], 0.1], 0.25, BRASS);
        // A bicycle, for the one who has pedalled all this way.
        for (const x of [-4.1, 4.1]) { hoop(s, f, [x, 2.9, 0.25], 2.1, 0.4, '#28346b', 0, 1, 14); plate(s, f, [x, 2.9, 0.3], 0.4, 0.2, BRASS, 8); for (let i = 0; i < 4; i++) { const a = (i * PI) / 4; s.beam(f, [x - 2 * cos(a), 2.9 - 2 * sin(a), 0.15], [x + 2 * cos(a), 2.9 + 2 * sin(a), 0.15], 0.08, '#8e9ac0'); } }
        const [back, crank, seat, head, front]: Spot[] = [[4.1, 2.9, 0.5], [0.8, 2.7, 0.5], [1.8, 5.9, 0.5], [-2.9, 5.9, 0.5], [-4.1, 2.9, 0.5]];
        chain(s, f, [back, crank, head, seat, back], 0.48, CORAL);
        chain(s, f, [crank, seat, [2.05, 6.7, 0.5]], 0.48, CORAL);
        chain(s, f, [front, head, [-2.6, 6.9, 0.5], [-3.9, 7, 0.5], [-4.3, 6.4, 0.5]], 0.45, CORAL);
        s.box(f, 2.1, 6.6, 0.5, 2, 0.4, 0.3, INK);
        heart(s, f, [-0.2, 7.5, 0.4], 1.9);
      }, (o, t, gap) => { o.position.set(0, 9.8 + 6 * cue(gap, 150, 100), -0.5); o.scale.setScalar(0.72 + 0.28 * cue(gap, 150, 100)); });
      // Pip has arrived, with empty hands, and takes a bow.
      const ledge = k.ground(9, -15);
      k.box(ledge, 0, -1, 0, 8, 4.4, 4.6, BLUE);
      k.box(ledge, 0, 3.4, 0, 8.6, 0.6, 5.2, CREAM);
      k.moving(k.ground(9, -15, 0.15, 4), (s, f) => pip(s, f, { x: 0.3, carrying: false, scale: 1.15 }), (o, t) => { o.rotation.z = 0.32 * Math.max(0, swing(t, 3.2)); });
      for (const [i, top] of ['#e4b675', '#57dbbb', '#7ba544', '#9376b8', '#ff501c', '#63bfff', '#c8bdd1', '#ff508a', '#ffc04d'].entries())
        person(k, k.ground(-6 - i * 1.5, 10.4 + (i % 2) * 1.3), 0, 0, { top, cheer: i % 3 !== 1, scale: 1.45, legs: INDIGO, skin: ['#e0a37e', '#8a5a3c', '#f0c39e'][i % 3] });
      // Coming back the other way, the desk lamp is on the envelope.
      chain(k, road, [[3, low + 1.2, -1.9], [-1, low + 4.8, -1.9], [3, low + 6.4, -1.9]], 0.5, '#f1a632');
      k.poly(road, CREAM, [[2, low + 7, -1.9], [5.4, low + 6.4, -1.9], [4.6, low + 5, -1.9]]);
    },
  },
  {
    name: 'Inkwell and quill', at: 8830, clear: [...room(-17, 6)!, ...room(16, 5)!],
    build(k) {
      const f = k.ground(0, -17);
      k.pillar(f, 0, -1, 0, 5, 6, '#24367c', 4.4, 8, false);
      k.pillar(f, 0, 5, 0, 4.4, 1.8, '#31479c', 2.4, 8, false);
      k.pillar(f, 0, 6.6, 0, 2.6, 1.2, BRASS, 2.6, 10, false);
      k.pillar(f, 0, 7.2, 0, 2.3, 0.1, '#1565c9', 2.3, 10);
      k.box(f, 0, 1.4, 4.35, 4.4, 2.6, 0.2, CREAM);
      heart(k, f, [0, 2.7, 4.55], 1.8);
      k.moving(k.ground(0, -17, 0, 7.4), (s, g) => {
        s.beam(g, [0, -1, 0], [0.4, 1.6, 0], 0.2, BRASS, 0.7);
        chain(s, g, [[0.4, 1.4, 0], [1.6, 6, 0], [3.6, 11, 0], [6.6, 15.4, 0]], 0.45, '#ffe7c0', 0.15);
        const spine: Spot[] = [[1, 3.8, 0], [1.6, 6, 0], [2.5, 8.6, 0], [3.6, 11, 0], [5, 13.4, 0], [6.8, 15.8, 0]], width = [0.4, 1.9, 2.5, 2.4, 1.8, 0];
        for (let i = 1; i < spine.length; i++) for (const side of [-1, 1]) {
          const edge = (n: number, lift = 0): Spot => [spine[n][0] + side * width[n] * 0.92, spine[n][1] - side * width[n] * 0.4 + lift, 0.4];
          s.poly(g, side > 0 ? '#dfe9fb' : WHITE, [spine[i - 1], edge(i - 1, 0.5), edge(i), spine[i]]);
        }
      }, (o, t) => { o.rotation.z = -0.1 + 0.16 * swing(t, 3.6); o.position.y = 0.6 + 0.6 * swing(t, 1.8, 0.2); });
      const stack = k.ground(0, 16);
      for (let i = 0; i < 6; i++) { const u = 0.5 * sin(i * 2.3); k.box(stack, u, -0.4 + i * 0.75, u, 7.4, 0.66, 5, i % 2 ? SKY : '#4a92e0'); k.box(stack, u, -0.2 + i * 0.75, u + 2.52, 7.4, 0.12, 0.06, CREAM); }
      letter(k, stack, 0, 4.1, 1, 1.4);
    },
  },
  {
    name: 'Tape rolls', at: 8940, clear: [[-6, 6, -26, -9], [-6, 8, 9, 26]],
    build(k) {
      for (const x of [-18, 18]) {
        const f = k.ground(0, x, x < 0 ? 0.2 : -0.2);
        for (const [r, tint] of [[7, INDIGO], [6.3, SKY], [5.6, HEART], [4.9, SKY], [4.2, INDIGO]] as const) plate(k, f, [0, 6.6, (7 - r) * 0.12], r, 4, tint, 18);
        plate(k, f, [0, 6.6, 0.5], 3.4, 4.1, CREAM, 16);
        plate(k, f, [0, 6.6, 0.62], 2.5, 4.1, '#9a6a4b', 14);
        if (x > 0) {
          // The courier's cap, left behind.
          k.pillar(f, 0, 13.4, 0, 2.2, 1.7, INDIGO, 1.7, 10);
          k.box(f, -2, 13.4, 0, 2.4, 0.3, 2.9, '#2c46ab');
          k.ball(f, 0, 15.2, 0, 0.4, BRASS);
        }
      }
      // The end of the tape rolls out along the shelf, towards the pencil case and the next lap.
      for (let d = 4; d < 58; d += 2) {
        const edge = (along: number, x: number) => k.ground(along, x, 0, 0.12)(0, 0, 0);
        k.quad(SKY, edge(d, 14), edge(d, 17), edge(d + 2, 17), edge(d + 2, 14));
        for (const [a, b] of [[14, 14.5], [16.5, 17]]) k.quad(d % 4 ? HEART : INDIGO, edge(d, a).setY(edge(d, a).y + 0.05), edge(d, b).setY(edge(d, b).y + 0.05), edge(d + 2, b).setY(edge(d + 2, b).y + 0.05), edge(d + 2, a).setY(edge(d + 2, a).y + 0.05));
      }
    },
  },
];

export const airMail: Sight[] = [
  ...airSights,
  ...fringe('Mailboxes and paper birds', 8112, 8815, 28, airSights, (k, side, n) => {
    const f = k.ground(0, side * (13.5 + k.random() * 9), (k.random() - 0.5) * 0.7), h = 3.2 + k.random() * 2;
    if (n % 3) {
      const tint = n % 3 === 1 ? VERMILION : BLUE;
      k.pillar(f, 0, -1, 0, 1.5, 1.7, INK, 1.5, 10);
      k.pillar(f, 0, 0.6, 0, 1.3, h, tint, 1.3, 10);
      k.pillar(f, 0, 0.6 + h, 0, 1.6, 0.4, CREAM, 1.6, 10);
      k.ball(f, 0, 1 + h, 0, 1.4, tint, 0.8, 10, 4);
      k.box(f, 0, h * 0.8, 1.25, 1.5, 0.3, 0.2, INK);
      k.box(f, 0, h * 0.4, 1.25, 1.2, 0.9, 0.15, CREAM);
      if (n % 2) letter(k, f, 0.4, h * 0.72, 1.5, 0.55);
    } else for (const [i, x] of [0, 2.4].entries()) {
      k.beam(f, [x, -1, i], [x, h - i, i], 0.22, BRASS);
      goose(k, f, x, h + 0.4 - i, i);
    }
  }),
  // The striped edge of an airmail envelope runs along both sides of the road.
  ...Array.from({ length: 14 }, (_, n): Sight => ({
    name: 'Airmail border', at: 8125 + n * 48,
    build(k) {
      for (const side of [-1, 1]) for (let i = 0; i < 16; i++) {
        const d = -24 + i * 3, edge = (along: number, x: number) => k.ground(along, side * x, 0, 0.09)(0, 0, 0);
        k.quad(CREAM, edge(d, 7.4), edge(d, 9.1), edge(d + 3, 9.1), edge(d + 3, 7.4));
        const lift = (along: number, x: number) => k.ground(along, side * x, 0, 0.13)(0, 0, 0);
        k.quad(i % 2 ? '#e8503f' : '#3a78c9', lift(d, 7.4), lift(d + 1, 9.1), lift(d + 2.6, 9.1), lift(d + 1.6, 7.4));
      }
    },
  })),
  ...fringe('Desk stationery', 8848, 8998, 22, airSights, (k, side, n) => {
    const f = k.ground(0, side * (12.5 + k.random() * 9), k.random() - 0.5);
    if (n % 2) for (const [i, tint] of ['#ffc93f', CORAL, TEAL].entries()) {
      const h = 1.4 + k.random() * 2;
      k.pillar(f, i * 1.6, -0.4, i % 2, 0.7, h, tint, 0.7, 6);
      k.pillar(f, i * 1.6, h - 0.4, i % 2, 0.7, 1, '#f0cd9a', 0.2, 6);
      k.pillar(f, i * 1.6, h + 0.45, i % 2, 0.25, 0.4, INK, 0, 6);
    } else {
      for (let i = 0; i < 3; i++) k.box(f, i * 0.4, -0.2 + i * 0.25, i * 0.3, 4.4 - i * 0.4, 0.24, 4, i % 2 ? '#ffe3a0' : CREAM);
      k.pillar(f, 0.4, 0.55, 0.3, 0.16, 1.2, '#c9d3ea', 0.16, 5);
      k.pillar(f, 0.4, 1.4, 0.3, 0.7, 1, CORAL, 0.5, 8);
    }
  }),
];
