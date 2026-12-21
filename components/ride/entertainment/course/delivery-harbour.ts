import { pip } from './delivery-pip';
import { BRASS, CREAM, INK, chain, cue, eyes, fringe, hoop, plate, room, swing, type Spot } from './delivery-toolbox';
import type { Frame, Shapes } from './kit';
import type { Sight } from './land';

const CYAN = '#35f7ec', ROSE = '#ff508a', MINT = '#7dffd0', PLUM = '#4a2a63', NAVY = '#232a5e', LEMON = '#ffe66b';
const { sin, cos, PI } = Math;

/** A stepped tower with lit ribbons on the side of the rider and of the road. */
function tower(k: Shapes, f: Frame, h: number, w: number, tint: string, light: string) {
  k.box(f, 0, -6, 0, w, 6 + h * 0.62, w, tint);
  k.box(f, 0, h * 0.62, 0, w * 0.72, h * 0.26, w * 0.72, tint, 1.2);
  k.box(f, 0, h * 0.88, 0, w * 0.4, h * 0.12, w * 0.4, tint, 1.35);
  k.beam(f, [0, h, 0], [0, h * 1.14, 0], 0.3, INK);
  k.glow(() => {
    for (let y = 2.4; y < h * 0.6; y += 3.4) {
      k.box(f, 0, y, w / 2 + 0.05, w * 0.8, 1, 0.1, light);
      k.box(f, -w / 2 - 0.05, y, 0, 0.1, 1, w * 0.8, light, 0.8);
    }
    k.box(f, 0, h * 0.7, w * 0.36 + 0.05, w * 0.5, h * 0.1, 0.1, LEMON);
    k.ball(f, 0, h * 1.15, 0, 0.45, ROSE, 0.45, 6, 3);
  });
}

/** A tram shaped like a koi, 36 m long with its head at -x, built round its middle. */
function koi(k: Shapes, f: Frame, body: string, patch: string, fin: string) {
  const girth = [[-17.5, 1.6], [-15, 3.6], [-10, 4.9], [-3, 5.1], [4, 4.3], [10, 2.9], [14, 1.4]];
  const ring = (n: number, i: number): Spot => {
    const a = (i * PI) / 5, [x, r] = girth[n];
    return [x, r * sin(a), r * 0.78 * cos(a)];
  };
  for (let n = 1; n < girth.length; n++) for (let i = 0; i < 10; i++) {
    const spotted = (n === 2 && i > 0 && i < 5) || (n === 4 && i > 1 && i < 6) || (n === 1 && i > 2 && i < 5);
    k.poly(f, i > 5 && i < 9 ? '#fff0d8' : spotted ? patch : body, [ring(n - 1, i), ring(n, i), ring(n, i + 1), ring(n - 1, i + 1)], i % 2 ? 0.95 : 1);
  }
  k.poly(f, '#fff0d8', Array.from({ length: 10 }, (_, i) => ring(0, i)));
  // The tail is forked, and swept back like the fins.
  for (const up of [-1, 1]) {
    k.poly(f, fin, [[13, 0.6 * up, 0.4], [21, 6.2 * up, 0.2], [18.4, 1.2 * up, 0], [16, 0, 0]]);
    k.poly(f, patch, [[14, 0.7 * up, 0.5], [19.4, 4.4 * up, 0.35], [17.4, 1.2 * up, 0.2]]);
  }
  k.poly(f, fin, [[-6, 4.7, 0], [-1, 9.4, 0], [4, 7.6, 0], [7, 3.6, 0]]);
  for (let i = 0; i < 3; i++) k.beam(f, [-4 + i * 3, 4.7 - i * 0.3, 0.1], [-0.6 + i * 2.2, 8.8 - i * 0.8, 0.1], 0.22, patch);
  k.poly(f, fin, [[-9, -2, 3.6], [-3.6, -4.6, 6.2], [-4, -1.2, 4]]);
  for (const side of [-1, 1]) {
    k.box(f, -1.6, -0.6, 3.9 * side, 14.6, 3.1, 0.6, NAVY);
    k.box(f, -1.6, -1, 4 * side, 15.2, 0.4, 0.7, BRASS);
    k.glow(() => { for (let i = 0; i < 6; i++) if (i !== 3) k.box(f, -7.6 + i * 2.4, 0, 4.2 * side, 1.8, 2, 0.12, i % 2 ? '#fff3a8' : MINT); });
    for (const i of [0, 2, 4]) {
      k.ball(f, -7.5 + i * 2.4, 0.75, 4.3 * side, 0.5, ['#7c2b70', '#3655cb', '#c23a4c'][i / 2], 0.55, 6, 3);
      k.box(f, -7.5 + i * 2.4, 0, 4.3 * side, 1, 0.4, 0.12, INK);
    }
    k.box(f, -0.4, -0.5, 4.25 * side, 1.9, 2.9, 0.14, BRASS);
    k.ball(f, -13.4, 1.6, 3.1 * side, 1.5, '#ffffff', 1.5, 9, 5);
    k.ball(f, -13.7, 1.6, 3.9 * side, 0.95, INK, 0.95, 8, 4);
    k.ball(f, -14.1, 2.1, 4.65 * side, 0.3, '#ffffff', 0.3, 5, 3);
    chain(k, f, [[-17, -0.9, 1 * side], [-18.6, -2.2, 2 * side], [-18, -3.8, 2.8 * side]], 0.4, fin, 0.12);
  }
  k.ball(f, -17.6, -0.3, 0, 1.3, '#ff9fa8', 0.7, 7, 4);
  k.beam(f, [0, 5, 0], [2.4, 7.2, 0], 0.3, INK);
}

/** A sitting cat, two metres tall, watching the road. */
function cat(k: Shapes, f: Frame, x: number, z: number, tint: string, y = 0) {
  k.ball(f, x, y + 0.75, z, 0.7, tint, 0.85, 7, 4);
  k.ball(f, x - 0.1, y + 1.85, z, 0.55, tint, 0.5, 7, 4);
  for (const side of [-1, 1]) k.pillar(f, x + side * 0.32, y + 2.15, z, 0.2, 0.45, tint, 0, 4);
  eyes(k, f, [x - 0.1, y + 1.9, z + 0.45], 0.2, 0.13, LEMON);
}

const harbourSights: Sight[] = [
  {
    name: 'Noodle shop', at: 6360, clear: room(-20, 9),
    build(k) {
      const f = k.ground(0, -20.5);
      k.box(f, 0, -1, 0, 13, 6.4, 9, PLUM);
      k.box(f, 0, 6.6, 0, 9.5, 3.6, 7, '#6b3a80');
      for (const [y, w, d] of [[5.3, 15.4, 11.4], [10.1, 12, 9.4]]) {
        k.box(f, 0, y, 0, w, 0.5, d, '#21b6a8');
        k.pillar(f, 0, y + 0.4, 0, w * 0.6, 1, '#178f8b', w * 0.45, 4);
        for (const x of [-1, 1]) for (const z of [-1, 1]) k.beam(f, [(x * w) / 2, y + 0.2, (z * d) / 2], [x * (w / 2 + 1), y + 1.5, z * (d / 2 + 1)], 0.5, '#5ff0dd', 0.12);
      }
      k.glow(() => {
        k.box(f, 0, 1.4, 4.55, 10, 2.5, 0.12, '#ffb35c');
        k.box(f, -6.55, 1.4, 0, 0.12, 2.5, 6.4, '#ffb35c');
        for (const x of [-3, 0, 3]) k.box(f, x, 7.4, 3.55, 1.9, 1.6, 0.12, '#ffe08a');
        for (const x of [-6, -3, 0, 3, 6]) k.ball(f, x, 4.6, 5.9, 0.62, x % 2 ? '#ff4d5e' : '#ff9d47', 0.75, 7, 4);
      });
      for (const x of [-3.4, 0.4, 3.6]) { k.ball(f, x, 2.2, 4.9, 0.7, INK, 0.75, 7, 4); k.pillar(f, x, 0, 5.8, 0.6, 1.2, '#ff5f6d', 0.6, 8); }
      k.box(f, 0, 1, 5, 11, 0.4, 1.3, '#ffcf8a');
      k.pillar(f, 0, 11, 0, 2.6, 0.8, '#b42339', 3, 12);
      k.pillar(f, 0, 11.7, 0, 3, 3.6, '#e8304a', 5.8, 14, false);
      k.pillar(f, 0, 14.6, 0, 5.5, 0.6, CREAM, 5.9, 14, false);
      k.pillar(f, 0, 14.6, 0, 5.4, 0.1, '#f2a64a', 5.4, 14);
      k.ball(f, 2.8, 14.9, 2, 1.5, '#ffffff', 0.5, 8, 4);
      k.ball(f, 2.8, 15.2, 2, 0.8, '#ff9b2e', 0.5, 7, 4);
      k.moving(k.ground(0, -20.5, 0, 14.6), (s, g) => {
        for (const x of [-0.5, 0.7]) s.beam(g, [x - 1.6, 4, 0], [x + 7, 9, 1], 0.4, '#c23a4c', 0.55);
        for (let i = 0; i < 5; i++) chain(s, g, Array.from({ length: 8 }, (_, j): Spot => [-1.7 + i * 0.6 + 0.35 * sin(j * 1.6 + i), 4.6 - j * 0.9, 0.4 * cos(j * 1.6)]), 0.34, i % 2 ? '#ffe9a8' : CREAM);
      }, (o, t) => { o.position.y = 1.2 + 1.7 * swing(t, 5); });
    },
  },
  {
    name: 'Origami ferry', at: 6460, clear: [[-14, 14, 9, 45]],
    build(k) {
      k.moving(k.afloat(0, 34, 0.12), (s, f) => {
        for (const z of [-1, 1]) {
          s.poly(f, z > 0 ? '#ff5aa5' : '#d93d88', [[-9, 4.6, 0], [-5, -0.6, z * 1.2], [5, -0.6, z * 1.2], [9, 4.6, 0], [4, 2.4, z * 3.2], [-4, 2.4, z * 3.2]]);
          s.poly(f, '#ff8dc0', [[-9, 4.6, 0], [-4, 2.4, z * 3.2], [-2.5, -0.6, z * 1.25], [-5, -0.6, z * 1.2]]);
        }
        s.box(f, 0.6, 2.2, 0, 6, 3, 3.6, '#ffd84f');
        s.roof(f, 0.6, 5.2, 0, 6.4, 1.5, 4, '#ff9b3d', '#ffd84f');
        s.glow(() => { for (const x of [-1.4, 0.6, 2.6]) s.box(f, x, 3.2, 1.85, 1.2, 1.2, 0.1, '#fffbd0'); });
        s.beam(f, [-3.6, 2, 0], [-3.6, 13, 0], 0.35, INK);
        for (const [n, x] of [[0, -3.4], [1, 1.6]]) for (let i = 0; i < 4; i++) {
          const a = (i * PI) / 8 + 0.05, b = ((i + 1) * PI) / 8 + 0.05;
          s.poly(f, i % 2 ? '#8affd6' : '#4fdcb4', [[x, 5.8 + n, 0], [x + 6.2 * cos(a), 5.8 + n + 7 * sin(a), 0.5], [x + 6.2 * cos(b), 5.8 + n + 7 * sin(b), -0.5]]);
        }
      }, (o, t) => { o.position.y = 0.4 * swing(t, 4); o.rotation.z = 0.06 * swing(t, 5); });
      const posts = [k.ground(-16, 13), k.ground(16, 13)].map((f) => { k.beam(f, [0, -1, 0], [0, 7.6, 0], 0.5, NAVY); return f(0, 7.4, 0); });
      const line = (t: number) => posts[0].clone().lerp(posts[1], t).setY(posts[0].y + (posts[1].y - posts[0].y) * t - 5.6 * t * (1 - t));
      for (let i = 0; i < 12; i++) {
        const a = line(i / 12), b = line((i + 1) / 12), lift = a.clone();
        lift.y += 0.12;
        const up = b.clone();
        up.y += 0.12;
        k.quad(INK, a, b, up, lift);
        if (i) k.glow(() => k.ball((x, y, z) => a.clone().add({ x, y, z }), 0, -0.7, 0, 0.6, [ROSE, LEMON, CYAN][i % 3], 0.75, 7, 4));
      }
    },
  },
  {
    name: 'Vending machine', at: 6570, clear: room(-18, 8),
    build(k) {
      const f = k.ground(0, -19, 0.2);
      k.box(f, 0, -0.5, 0, 8, 11.5, 5, '#e63c78');
      k.box(f, 0, 11, 0, 8.6, 0.8, 5.6, CREAM);
      k.box(f, -0.6, 3.9, 2.55, 6, 6.6, 0.2, INK);
      k.box(f, 3.2, 5, 2.6, 0.9, 3, 0.25, BRASS);
      k.glow(() => {
        for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
          const x = -2.8 + col * 1.45, y = 4.3 + row * 2.1;
          k.pillar(f, x, y, 2.95, 0.48, 1.45, [CYAN, LEMON, '#ff8b3d', MINT, '#ff8ad6'][(row * 2 + col) % 5], 0.48, 8);
        }
        k.box(f, 0, 11.15, 2.85, 6, 0.5, 0.1, CYAN);
        k.box(f, 3.2, 8.6, 2.65, 0.6, 0.6, 0.2, MINT);
      });
      k.box(f, -0.6, 0.8, 2.55, 6, 2.6, 0.15, '#141430');
      k.moving(k.ground(0, -19, 0.2, 3.3), (s, g) => s.box(g, -0.6, -2.5, 2.9, 6, 2.5, 0.25, '#4a7dff'), (o, t, gap) => { o.rotation.x = -0.18 - 0.9 * cue(gap); });
      k.quad('#7d6aa5', f(-3.4, 0.8, 2.6), f(2.2, 0.8, 2.6), f(2.2, -0.2, 9), f(-3.4, -0.2, 9));
      const ride = k.ground(0, -19, 0.2, 1.4);
      k.moving(ride, (s, g) => {
        for (let i = 0; i < 10; i++) {
          const [a, b] = [i, i + 1].map((n) => (n * PI) / 5);
          s.poly(g, i % 5 === 0 ? CREAM : i % 2 ? '#ff8b2e' : '#ff7420', [[-2.6, 1.2 * cos(a), 1.2 * sin(a)], [2.6, 1.2 * cos(a), 1.2 * sin(a)], [2.6, 1.2 * cos(b), 1.2 * sin(b)], [-2.6, 1.2 * cos(b), 1.2 * sin(b)]]);
        }
        for (const x of [-2.6, 2.6]) s.poly(g, '#d5dcee', Array.from({ length: 10 }, (_, i): Spot => [x, 1.2 * cos((i * PI) / 5), 1.2 * sin((i * PI) / 5)]));
      }, (o, t, gap) => { const out = cue(gap, 70, 30); o.position.set(-0.6, 0.6 - 1.1 * out, 3 + 6 * out); o.rotation.x = 5 * out; });
      k.moving(ride, (s, g) => pip(s, g, { y: 1.1, scale: 0.85 }), (o, t, gap) => { const out = cue(gap, 70, 30); o.position.set(-0.6, 0.6 - 1.1 * out + 0.12 * Math.abs(swing(t, 1)), 3 + 6 * out); });
    },
  },
  {
    name: 'Fish crossing', at: 6690, clear: [[-14, 40, -24, -9], [-14, 40, 9, 24]],
    build(k) {
      for (const along of [0, 34]) {
        const high = along ? 30 : 21.5;
        const ends = [-17, 17].map((x) => {
          const f = k.ground(along, x);
          k.pillar(f, 0, -2, 0, 0.8, 4, INK, 0.6, 8);
          k.beam(f, [0, 0, 0], [0, high, 0], 0.7, '#1c9c9a', 0.45);
          k.beam(f, [0, high - 1, 0], [-3.4, high, 0], 0.35, '#1c9c9a');
          k.glow(() => k.ball(f, 0, high + 0.4, 0, 0.55, LEMON, 0.55, 6, 3));
          return f(-3.4, high, 0);
        });
        for (const drop of [0, 0.7]) k.quad('#9ff6f0', ...[0, 0.12].flatMap((up) => (up ? [...ends].reverse() : ends).map((p) => p.clone().setY(p.y - drop + up))) as [typeof ends[0], typeof ends[0], typeof ends[0], typeof ends[0]]);
      }
      const lower = (gap: number, t: number) => 34 - 58 * cue(gap, 170, 30) + 1.2 * swing(t, 9);
      k.moving(k.road(0), (s, f) => koi(s, f, '#ff5238', '#fff0d0', '#ff9d4a'), (o, t, gap) => {
        o.position.set(lower(gap, t), 14.9 + 0.5 * swing(t, 4), 0);
        o.rotation.y = 0.07 * swing(t, 3);
      });
      k.moving(k.road(34), (s, f) => koi(s, (x, y, z) => f(-x, y, z), '#3478f0', '#ffd257', '#ffc233'), (o, t, gap) => {
        o.position.set(-36 + 62 * cue(gap, 190, 40), 22.5 - 0.6 * swing(t, 4), 0);
        o.rotation.y = 0.07 * swing(t, 3, 0.3);
      });
      // A small fry in overalls hurries after them with its ladder.
      k.moving(k.road(-8), (s, f) => {
        s.ball(f, 0, 0, 0, 2, '#ffc62e', 1.15, 9, 5);
        s.poly(f, '#ff8b2e', [[1.6, 0, 0], [3.4, 1.4, 0], [2.8, 0, 0], [3.4, -1.1, 0]]);
        s.box(f, 0.2, -0.3, 1.3, 1.4, 0.8, 0.7, INK);
        s.glow(() => { s.box(f, 0.2, -0.15, 1.7, 1.1, 0.5, 0.1, MINT); s.ball(f, -0.2, 1.4, 0, 0.42, '#ff9a1f'); });
        eyes(s, f, [-1.3, 0.35, 1], 0.42, 0.34);
        for (const y of [1.2, 1.7]) s.beam(f, [-0.9, y, 0.9], [2.2, y, 0.9], 0.13, CREAM);
        for (const x of [-0.5, 0.4, 1.3, 2]) s.beam(f, [x, 1.2, 0.9], [x, 1.7, 0.9], 0.11, CREAM);
      }, (o, t, gap) => { o.position.set(lower(gap, t) + 16, 11.4 + 0.3 * swing(t, 1.3), 0); });
      const stop = k.ground(-6, -14.5);
      k.box(stop, 2, 0, 0, 0.3, 4.6, 6, '#3d7fc9');
      k.box(stop, 0.6, 4.5, 0, 4.2, 0.4, 7, '#21b6a8');
      k.box(stop, 0.9, 0.9, 0, 1.2, 0.25, 5, '#ffcf8a');
      cat(k, stop, 0.6, 1.4, '#ff9d47', 1.1);
      cat(k, stop, 0.6, -0.9, '#c9c4e8', 1.1);
    },
  },
  {
    name: 'Cat lighthouse', at: 6810, clear: [[-10, 10, 14, 42]],
    build(k) {
      const f = k.afloat(0, 27);
      k.pillar(f, 0, -5, 0, 7.5, 6, '#3c3d68', 6, 8);
      k.pillar(f, 0, 0.9, 0, 5, 0.6, '#7d6aa5', 5, 8);
      for (let i = 0; i < 5; i++) k.pillar(f, 0, 1.4 + i * 2.1, 0, 3.6 - i * 0.28, 2.1, i % 2 ? '#fdf6ff' : '#4a48b8', 3.32 - i * 0.28, 8, false);
      k.pillar(f, 0, 11.8, 0, 4, 0.5, INK, 4, 8);
      for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; k.beam(f, [2.5 * cos(a), 12, 2.5 * sin(a)], [2.5 * cos(a), 15.4, 2.5 * sin(a)], 0.24, INK); }
      k.pillar(f, 0, 15.3, 0, 3.4, 2.6, ROSE, 0.6, 8);
      for (const x of [-1, 1]) k.poly(f, '#ff9ac0', [[x * 0.7, 16.4, 1.6], [x * 2.9, 15.7, 1.6], [x * 2.4, 19.2, 1.2]]);
      eyes(k, f, [0, 9.2, 2.7], 0.95, 0.6, LEMON);
      k.poly(f, '#ff8fb0', [[-0.35, 8.4, 3.05], [0.35, 8.4, 3.05], [0, 7.9, 3.05]]);
      for (const x of [-1, 1]) for (const y of [-0.5, 0, 0.5]) k.beam(f, [x * 0.9, 8.1 + y * 0.4, 3], [x * 3.4, 8 + y * 1.5, 3.4], 0.12, CREAM);
      k.box(f, 0, 1.4, 3.35, 1.6, 2.6, 0.3, '#c23a4c');
      k.moving(k.afloat(0, 27, 0, 13.6), (s, g) => s.glow(() => {
        s.ball(g, 0, 0, 0, 1.2, '#fffbd0', 1.2, 8, 5);
        for (const x of [-1, 1]) s.poly(g, CYAN, [[x, 0.25, 0], [x * 17, 2.2, 0], [x * 17, -2.2, 0], [x, -0.25, 0]]);
      }), (o, t) => { o.rotation.y = (t * 2 * PI) / 9; });
    },
  },
  {
    name: 'Jazz cat', at: 6920, clear: room(-22, 10),
    build(k) {
      const f = k.ground(0, -20, 0, -3.6);
      k.box(f, 0, -3, 0, 14, 9, 10, '#493a86');
      k.box(f, 0, 6, 0, 15, 0.7, 11, '#8a6bd0');
      k.glow(() => { for (const x of [-4.6, -1.5, 1.6, 4.7]) for (const y of [0.9, 3.4]) k.box(f, x, y, 5.05, 1.9, 1.7, 0.1, (x > 0) === (y > 2) ? '#ffc35c' : CYAN); });
      const fur = '#6b60d6';
      k.ball(f, 0, 10, 0, 3.6, fur, 4, 10, 6);
      k.ball(f, 0, 9.4, 1.2, 2.6, '#b8a8ff', 3, 9, 5);
      k.ball(f, 0, 15, 0.4, 3.1, fur, 2.7, 10, 6);
      for (const x of [-1, 1]) {
        k.poly(f, fur, [[x * 0.7, 17, 0.6], [x * 3, 16, 0.6], [x * 2.6, 19.8, 0.4]]);
        k.poly(f, '#ff8fb0', [[x * 1.2, 17, 0.75], [x * 2.6, 16.4, 0.75], [x * 2.4, 18.8, 0.6]]);
        for (const y of [-0.5, 0, 0.5]) k.beam(f, [x * 1.4, 14 + y * 0.4, 3], [x * 4.6, 14 + y * 1.6, 3.4], 0.14, CREAM);
        k.ball(f, x * 2.3, 6.9, 2.4, 1.3, fur, 0.7, 7, 4);
      }
      k.glow(() => { for (const x of [-1.15, 1.15]) k.ball(f, x, 15.4, 2.5, 0.85, LEMON, 0.7, 8, 4); });
      for (const x of [-1.15, 1.15]) k.beam(f, [x, 14.9, 3.35], [x, 15.95, 3.35], 0.3, INK);
      k.pillar(f, 0, 17.3, 0.3, 3, 0.3, INK, 3, 10);
      k.pillar(f, 0, 17.5, 0.3, 1.9, 1.7, INK, 1.8, 10);
      k.pillar(f, 0, 17.6, 0.3, 1.98, 0.5, ROSE, 1.98, 10, false);
      k.moving(k.ground(0, -20, 0, 9.8), (s, g) => {
        chain(s, g, [[0, 0, 3.1], [-0.3, -0.6, 4.2], [-0.8, -3.6, 4.6], [-1.6, -5, 4.8], [-2.8, -4.8, 5]], 0.55, BRASS, 1.1);
        chain(s, g, [[-2.8, -4.8, 5], [-3.6, -3.4, 5.4]], 1.2, '#ffcf5c', 2.6);
        s.box(g, -3.7, -3.4, 5.4, 1.9, 0.12, 1.9, '#8a4a1f');
        for (const y of [-1.4, -2.3, -3.2]) s.ball(g, -0.5, y, 5, 0.25, CREAM, 0.25, 6, 3);
        for (const x of [-1, 1]) s.beam(g, [x * 2.6, -1.8, 1.4], [-0.4 + x * 0.5, -2.5 - x * 0.6, 4.6], 1.2, fur, 0.9);
      }, (o, t) => { o.rotation.x = -0.16 - 0.14 * swing(t, 1.6); });
      k.moving(k.ground(0, -20, 0, 3.4), (s, g) => chain(s, g, [[2.6, 0, -1], [5, 0.4, 0], [6.6, 2, 0.4], [6.6, 4.4, 0.6], [5.6, 5.8, 0.6]], 1, fur, 0.7), (o, t) => { o.rotation.y = 0.35 * swing(t, 1.6); });
    },
  },
  {
    name: 'Paddle wheel', at: 7030, clear: [[-14, 14, 14, 52]],
    build(k) {
      const f = k.afloat(0, 35);
      k.box(f, 0, -0.8, 5.4, 26, 2.4, 3, INK);
      k.box(f, 0, -0.8, -5.4, 26, 2.4, 3, INK);
      k.box(f, 0, 1.6, 5.4, 26.4, 0.35, 3.4, ROSE);
      for (const z of [-4.6, 4.6]) for (const x of [-6, 6]) k.beam(f, [x, 1, z], [0, 10.6, z], 0.9, '#8a6bd0');
      k.glow(() => { for (let i = 0; i < 9; i++) k.ball(f, -12 + i * 3, 2.4, 6.6, 0.4, i % 2 ? LEMON : CYAN, 0.4, 6, 3); });
      k.moving(k.afloat(0, 35, 0, 10.6), (s, g) => {
        for (const z of [-3, 3]) {
          s.glow(() => hoop(s, g, [0, 0, z], 11.4, 0.7, ROSE, 0, 1, 24));
          for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; s.beam(g, [0, 0, z], [11.2 * cos(a), 11.2 * sin(a), z], 0.5, BRASS); }
          plate(s, g, [0, 0, z], 2, 0.8, BRASS, 12);
          plate(s, g, [0, 0, z + Math.sign(z) * 0.5], 1.2, 0.5, '#7c2b70', 10);
        }
        for (let i = 0; i < 16; i++) {
          const a = (i * PI) / 8, [c, d] = [cos(a), sin(a)];
          s.poly(g, i % 2 ? '#4df2ea' : '#24b9c9', [[10 * c, 10 * d, -3], [12.6 * c, 12.6 * d, -3], [12.6 * c, 12.6 * d, 3], [10 * c, 10 * d, 3]]);
        }
      }, (o, t) => { o.rotation.z = (t * 2 * PI) / 14; });
    },
  },
  {
    name: 'Station clocks', at: 7150, clear: [[-6, 6, -24, -9], [-6, 6, 9, 24]],
    build(k) {
      for (const x of [-16, 16]) {
        const f = k.ground(0, x);
        k.box(f, 0, -2, 0, 5.4, 4, 4.4, NAVY);
        k.box(f, 0, 2, 0, 3.4, 9.5, 2.8, '#5a3f8f');
        for (const y of [2, 5, 8]) k.box(f, 0, y, 0, 3.8, 0.4, 3.2, BRASS);
        plate(k, f, [0, 14.4, 0], 4.6, 1.8, x < 0 ? ROSE : '#e8b04a', 20);
        k.glow(() => plate(k, f, [0, 14.4, 0.85], 3.9, 0.3, '#fff3cf', 20));
        for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; k.beam(f, [3.1 * cos(a), 14.4 + 3.1 * sin(a), 1.08], [3.6 * cos(a), 14.4 + 3.6 * sin(a), 1.08], 0.28, INK); }
        k.pillar(f, 0, 18.8, 0, 1.3, 1.8, BRASS, 0, 8);
        k.moving(k.ground(0, x, 0, 14.4), (s, g) => {
          s.beam(g, [0, -0.6, 1.2], [0, 3, 1.2], 0.35, INK);
          s.beam(g, [-0.4, 0.1, 1.15], [2, -0.6, 1.15], 0.45, '#c23a4c');
          plate(s, g, [0, 0, 1.3], 0.45, 0.2, BRASS, 8);
        }, (o, t) => { o.rotation.z = (x < 0 ? -1 : 1) * t * 1.5; });
      }
    },
  },
];

export const electricHarbour: Sight[] = [
  ...harbourSights,
  ...fringe('Towers and bollards', 6316, 7185, 32, harbourSights, (k, side, n) => {
    const tints = ['#2d2c63', '#3b2f73', '#243a70'];
    const near = k.ground(0, side * (12.5 + k.random() * 2));
    if (n % 4 < 2) {
      k.pillar(near, 0, -1, 0, 0.7, 2.4, NAVY, 0.55, 8);
      k.pillar(near, 0, 1.3, 0, 0.8, 0.3, BRASS, 0.8, 8);
      k.glow(() => k.ball(near, 0, 1.95, 0, 0.62, n % 8 < 4 ? CYAN : ROSE, 0.5, 8, 4));
    } else for (const [i, tint] of [ROSE, LEMON, MINT].entries())
      k.poly(near, tint, [[i * 0.9 - 0.8, -0.4, i * 0.3], [i * 0.9 + 1.4, -0.4, i * 0.3], [i * 0.9 - 0.5, 4.8 - i * 1.1, i * 0.3 - 0.4]], 0.95);
  }),
  // A lit railing follows the quay.
  ...Array.from({ length: 18 }, (_, n): Sight => ({
    name: 'Quay railing', at: 6325 + n * 48,
    build(k) {
      const point = (along: number, up: number) => k.ground(along, 15.6, 0, up)(0, 0, 0);
      for (let d = -24; d < 24; d += 4) {
        k.beam(k.ground(d, 15.6), [0, -0.6, 0], [0, 1.5, 0], 0.24, '#7d6aa5');
        k.quad('#7d6aa5', point(d, 0.8), point(d + 4, 0.8), point(d + 4, 0.95), point(d, 0.95));
        k.glow(() => k.quad(n % 2 ? '#ff79ad' : '#58f5ea', point(d, 1.5), point(d + 4, 1.5), point(d + 4, 1.74), point(d, 1.74)));
      }
    },
  })),
  // Behind the sights too, so the town never stops. The canal on the right stays open.
  ...Array.from({ length: 41 }, (_, n): Sight => ({
    name: 'Skyline', at: 6312 + n * 21.5,
    build(k) {
      const tint = (i: number) => ['#2d2c63', '#3f3179', '#243a70'][i % 3];
      const left = k.ground(0, -(38 + ((n * 17) % 24)));
      const low = n > 14 && n < 23 ? 0.5 : 1;
      tower(k, left, (15 + ((n * 23) % 27)) * low, 8 + (n % 3) * 1.6, tint(n), n % 2 ? CYAN : ROSE);
      if (n % 2) tower(k, k.ground(4, 88 + ((n * 13) % 22)), 20 + ((n * 19) % 26), 10 + (n % 3) * 2, tint(n + 1), n % 4 === 1 ? ROSE : CYAN);
    },
  })),
];
