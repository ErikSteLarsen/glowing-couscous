import { pip } from './delivery-pip';
import { BRASS, CREAM, INK, chain, cue, eyes, fringe, hoop, plate, room, swing, type Spot } from './delivery-toolbox';
import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';

const MILK = '#fffdf2', NAVY = '#2a3f8f', RED = '#f0475a', SILVER = '#cfd8ec', STEEL = '#8f9cc4', PINK = '#ff9fb4';
const { sin, cos, PI } = Math;

/** A dairy cow with its head towards the road, 6 m long, in a space helmet. */
function cow(k: Shapes, f: Frame) {
  for (const x of [-1.7, 1.7]) for (const z of [-0.8, 0.8]) {
    k.beam(f, [x, 2, z], [x * 1.12, 0.4, z], 0.62, MILK, 0.5);
    k.box(f, x * 1.12, 0, z, 0.66, 0.45, 0.66, INK);
  }
  k.ball(f, 0, 3, 0, 2.7, MILK, 1.6, 10, 6);
  for (const [x, y, z, r] of [[0.8, 3.7, 1.4, 1], [-1, 2.9, 2, 0.8], [1.8, 2.7, 1.3, 0.62], [0, 4.25, 0, 0.95]]) k.ball(f, x, y, z, r, INK, r * 0.75, 7, 4);
  k.ball(f, 0.7, 1.55, 0, 0.8, PINK, 0.5, 7, 4);
  k.ball(f, -3, 4.3, 0, 1.05, MILK, 1, 8, 5);
  k.box(f, -3.75, 3.5, 0, 0.9, 0.85, 1.3, PINK);
  eyes(k, f, [-3.1, 4.75, 0.8], 0.45, 0.27);
  for (const z of [-1, 1]) {
    k.beam(f, [-2.8, 4.8, z * 0.8], [-2.6, 5.05, z * 1.6], 0.5, INK, 0.2);
    k.beam(f, [-2.9, 5.1, z * 0.4], [-3, 5.8, z * 0.6], 0.28, BRASS, 0.1);
  }
  hoop(k, f, [-3.1, 4.4, 0.2], 1.75, 0.2, BRASS, 0, 1, 12);
  chain(k, f, [[2.6, 3.6, 0], [3.3, 3.2, 0.1], [3.4, 2, 0.2]], 0.2, MILK);
  k.ball(f, 3.4, 1.8, 0.2, 0.35, INK, 0.45, 6, 3);
}

function milkBottle(k: Shapes, f: Frame, y: number, scale = 1) {
  const s = scale;
  k.pillar(f, 0, y, 0, 4 * s, 13 * s, MILK, 4 * s, 12);
  k.pillar(f, 0, y + 13 * s, 0, 4 * s, 4 * s, MILK, 1.9 * s, 12);
  k.pillar(f, 0, y + 17 * s, 0, 1.9 * s, 3 * s, MILK, 1.9 * s, 12);
  k.pillar(f, 0, y + 19.6 * s, 0, 2.3 * s, 1.2 * s, RED, 2.3 * s, 12);
  k.pillar(f, 0, y + 20.8 * s, 0, 2.3 * s, 1.8 * s, '#ff7181', 0.5 * s, 12);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 12; i++) {
    const [a, b] = [i, i + 1].map((n) => (n * PI) / 6);
    const tint = (i + row) % 2 ? NAVY : '#8fe0ff';
    const at = (angle: number, up: number): Spot => [4.08 * s * cos(angle), y + (7 + row * 1.6 + up) * s, 4.08 * s * sin(angle)];
    k.poly(f, tint, [at(a, 0), at(b, 0), at(b, 1.6), at(a, 1.6)]);
  }
}

const moonSights: Sight[] = [
  {
    name: 'Milk bottle rocket', at: 5460, clear: room(25, 9),
    build(k) {
      const base = k.ground(0, 25);
      k.pillar(base, 0, -1, 0, 8, 1.8, STEEL, 7, 12);
      for (const x of [-7, 7]) chain(k, base, [[x, 0, -3], [x, 12, -3], [x * 0.7, 12, -2]], 0.7, RED);
      k.moving(base, (s, f) => {
        milkBottle(s, f, 3);
        for (let i = 0; i < 4; i++) {
          const a = (i * PI) / 2 + PI / 4, c = cos(a), d = sin(a);
          s.poly(f, NAVY, [[c * 3.8, 9, d * 3.8], [c * 7.4, 3.4, d * 7.4], [c * 7.4, 0.6, d * 7.4], [c * 3.8, 3.4, d * 3.8]]);
        }
        s.pillar(f, 0, 1.6, 0, 2.8, 1.6, INK, 2, 10);
      }, (o, t) => { o.position.y = 7 + 6 * swing(t, 8); });
      k.moving(base, (s, f) => s.glow(() => {
        s.pillar(f, 0, -8, 0, 0.3, 8, '#ff9c5b', 2.4, 9, false);
        s.pillar(f, 0, -5, 0, 0.2, 5, '#fff3b0', 1.5, 9, false);
      }), (o, t) => { const up = 7 + 6 * swing(t, 8); o.position.y = up + 2.2; o.scale.y = up / 8 * (1 + 0.08 * sin(t * 21)); });
    },
  },
  {
    name: 'Rover', at: 5560, clear: room(-19, 8),
    build(k) {
      const f = k.ground(0, -18, 0.25);
      for (const x of [-4, 0, 4]) for (const z of [-2.6, 2.6]) {
        plate(k, f, [x, 1.5, z], 1.5, 0.9, INK, 8);
        plate(k, f, [x, 1.5, z + 0.5 * Math.sign(z)], 0.8, 0.3, BRASS, 8);
      }
      k.box(f, 0, 2, 0, 10.5, 1.2, 4, MILK);
      k.box(f, 0, 2.5, 2.05, 10.6, 0.35, 0.15, RED);
      k.ball(f, 3, 3.6, 0, 1.8, BRASS, 1.3, 9, 5);
      pip(k, f, { x: -1.4, y: 3.1, scale: 1.15 });
      hoop(k, f, [-3.7, 5.8, 0], 1.7, 0.22, SILVER);
      k.beam(f, [4.4, 3, -1], [4.4, 8, -1], 0.25, SILVER);
      k.moving(k.ground(1, -22.4, 0.25, 8), (s, g) => {
        s.pillar(g, 0, 0, 0, 0.5, 1.2, STEEL, 2.6, 10, false);
        s.beam(g, [0, 0.4, 0], [0, 2.4, 0], 0.2, RED);
        s.ball(g, 0, 2.5, 0, 0.35, RED);
      }, (o, t) => { o.rotation.set(0.9, 0.6 * swing(t, 6), 0); });
    },
  },
  {
    name: 'Moon cows', at: 5670, clear: [[-18, 18, -28, -9], [-18, 18, 9, 28]],
    build(k) {
      for (const [along, x, turn] of [[-10, -21, 0.4], [9, 23, -0.3]]) cow(k, k.ground(along, x, turn));
      for (const [along, x, phase] of [[6, -16, 0], [-7, 16, 0.5]])
        k.moving(k.ground(along, x, 0.25), cow, (o, t) => {
          const hop = Math.max(0, swing(t, 7, phase));
          o.position.y = 5 * hop;
          o.rotation.z = 0.18 * swing(t, 7, phase + 0.25) * Number(hop > 0);
        });
    },
  },
  {
    name: 'Whole milk', at: 5790, clear: [[-24, 24, 9, 58], [-6, 6, -20, -10]],
    build(k) {
      k.moving(k.ground(0, 29, 0, 19), (s, g) => {
        s.pillar(g, 0, -2.6, 0, 4.5, 1.6, '#42516a', 9, 16);
        s.pillar(g, 0, -1.4, 0, 8, 1.6, '#788ca9', 12.5, 16);
        s.pillar(g, 0, 0.2, 0, 12.5, 0.8, '#dce7f3', 12.5, 16, false);
        s.pillar(g, 0, 1, 0, 12.5, 2, '#aab9d2', 6.4, 16);
        s.pillar(g, 0, 2.7, 0, 6.6, 0.7, RED, 6.6, 14);
        s.glow(() => {
          for (let i = 0; i < 12; i++) {
            const a = (i * PI) / 6;
            s.ball(g, 12.3 * cos(a), 0.6, 12.3 * sin(a), 0.75, i % 2 ? '#ff8069' : '#ffe27a', 0.55, 6, 3);
          }
          s.pillar(g, 0, -2.9, 0, 4, 0.3, '#b7fff4', 4, 14);
        });
        // The pilot leans out over the dashboard, under a dome of thin ribs.
        s.ball(g, 0, 5.2, 0.5, 2.3, '#7df0b4', 2.1, 10, 6);
        for (const x of [-1.2, 0, 1.2]) {
          s.ball(g, x, 6 - Math.abs(x) * 0.25, 2.3, 0.72, '#ffffff', 0.72, 7, 4);
          s.ball(g, x, 5.85 - Math.abs(x) * 0.25, 2.85, 0.36, INK, 0.36, 6, 3);
        }
        hoop(s, g, [0, 4.6, 2.7], 0.8, 0.2, INK, 0.55, 0.95, 5);
        for (const x of [-1, 1]) {
          s.beam(g, [x, 7, 0.4], [x * 1.6, 8.6, 0.4], 0.2, '#58c993');
          s.ball(g, x * 1.6, 8.7, 0.4, 0.4, '#ff8069');
        }
        for (const turn of [0, 1, 2]) {
          const a = (turn * PI) / 3, rib = Array.from({ length: 9 }, (_, i): Spot => [6.3 * cos((i * PI) / 8) * cos(a), 3.2 + 6.4 * sin((i * PI) / 8), 6.3 * cos((i * PI) / 8) * sin(a)]);
          chain(s, g, rib, 0.22, '#7be9f0');
        }
      }, (o, t) => { o.rotation.z = 0.07 * swing(t, 5); o.position.y = 0.6 * swing(t, 4); });
      const beam = k.ground(0, 29);
      k.glow(() => { for (const [y, r] of [[1, 6.6], [5, 5.8], [9, 5], [13, 4.3]]) for (let i = 0; i < 16; i++) {
        const [a, b] = [i, i + 1].map((n) => (n * PI) / 8);
        k.beam(beam, [r * cos(a), y, r * sin(a)], [r * cos(b), y, r * sin(b)], 0.28, '#6ff5ee');
      } });
      k.moving(k.ground(0, 29, 0.3), (s, g) => {
        cow(s, g);
        s.pillar(g, -3, 6.1, 0, 0.6, 0.35, CREAM, 1.5, 9);
        s.ball(g, -3, 6.5, 0, 0.7, '#7be9f0', 0.6, 7, 4);
      }, (o, t, gap) => { o.position.y = 1 + 8 * cue(gap, 95, 25) + 0.6 * swing(t, 3); o.rotation.z = 0.26 * cue(gap, 95, 25) * swing(t, 5); });
      const shelf = k.ground(0, -15);
      for (const [x, z] of [[-2.2, 0.8], [0.6, -0.4], [3.2, 1]]) milkBottle(k, (u, v, w) => shelf(u + x, v, w + z), 0, 0.24);
      // Earthrise.
      k.moving(k.ground(-50, 78, 0, 12), (s, g) => s.glow(() => {
        const radius = 19;
        s.ball(g, 0, 0, 0, radius, '#2f7fdc', radius, 18, 12);
        const spread = (tint: string, turn: number, lift: number, size: number, tall: number, out: number) => {
          const reach = radius - size * out;
          s.ball(g, reach * cos(turn) * cos(lift), reach * sin(lift), reach * sin(turn) * cos(lift), size, tint, size * tall, 9, 6);
        };
        for (const [turn, lift, size] of [[1.9, 0.4, 7], [2.2, 0.05, 6], [1.2, -0.3, 6.5], [2.6, -0.4, 5.5], [1.1, 0.75, 5.5], [3, 0.6, 6]]) spread('#6bdba0', turn, lift, size, 1, 0.78);
        for (const [turn, lift, size] of [[1.5, 0.1, 4.6], [1.8, 0.16, 4], [2.3, -0.65, 5], [2.5, 0.85, 4.6], [0.9, 0.3, 4]]) spread('#f7fcff', turn, lift, size, 0.35, 0.62);
      }), (o, t, gap) => { o.position.y = 24 * cue(gap, 185, 45); o.rotation.y = 0.35 * swing(t, 60); });
    },
  },
  {
    name: 'Cheese observatory', at: 5910, clear: room(-23, 11),
    build(k) {
      const f = k.ground(0, -23, 0.2);
      const [a, b, c] = [[-9, 5.5], [9, 5.5], [2, -8]];
      for (const [p, q, tint] of [[a, b, '#ffc94a'], [b, c, '#e39a2f'], [c, a, '#f0b03a']] as const)
        k.poly(f, tint, [[p[0], -2, p[1]], [q[0], -2, q[1]], [q[0], 9, q[1]], [p[0], 9, p[1]]]);
      k.poly(f, '#ffe079', [[a[0], 9, a[1]], [b[0], 9, b[1]], [c[0], 9, c[1]]]);
      k.box(f, 0, 7.6, 5.55, 18.1, 0.5, 0.15, '#fff0a8');
      for (const [x, y, r] of [[-6, 5, 1.6], [-2, 2.4, 1.1], [2.4, 5.2, 1.9], [6.2, 2.8, 1.4], [-6.6, 1.4, 0.8]]) {
        plate(k, f, [x, y, 5.5], r, 0.3, '#b86f28', 10);
        k.glow(() => plate(k, f, [x, y, 5.62], r * 0.78, 0.2, r > 1.5 ? '#8ff0ff' : '#3a2f56', 10));
      }
      k.pillar(f, 0.4, 9, 0, 4.6, 0.9, NAVY, 4.6, 12);
      k.moving(k.ground(0, -23.4, 0.2, 9.9), (s, g) => {
        s.pillar(g, 0, 0, 0, 4.4, 2.2, SILVER, 3.5, 12);
        s.pillar(g, 0, 2.2, 0, 3.5, 1.8, '#e8eefb', 1, 12);
        s.beam(g, [0, 1.4, 1.5], [0, 5.4, 7.4], 1.7, NAVY, 2.2);
        s.beam(g, [0, 5.2, 7.1], [0, 5.5, 7.7], 2.6, BRASS);
        s.glow(() => s.beam(g, [0, 5.5, 7.65], [0, 5.55, 7.8], 1.9, '#9ff3ff'));
      }, (o, t) => { o.rotation.y = 0.75 * swing(t, 11); });
      // The mouse that lives there.
      const mouse = k.ground(8, -13);
      k.ball(mouse, 0, 1, 0, 1.2, '#b9bfda', 1, 8, 5);
      k.ball(mouse, -0.9, 2, 0.3, 0.8, '#cbd0e6', 0.75, 7, 4);
      for (const z of [-0.6, 0.8]) plate(k, mouse, [-0.7 + z * 0.4, 2.9, 0], 0.55, 0.2, PINK, 8);
      eyes(k, mouse, [-0.95, 2.1, 0.95], 0.32, 0.18);
    },
  },
  {
    name: 'Milkman on the moon', at: 6020, clear: room(17, 6),
    build(k) {
      const f = k.ground(0, 16.5, -0.2);
      for (const x of [-1.1, 1.1]) {
        k.box(f, x, 0, 0.3, 1.7, 0.9, 2.4, STEEL);
        k.box(f, x, 0.9, 0, 1.4, 2.6, 1.5, MILK);
        k.box(f, x, 2, 0, 1.55, 0.35, 1.65, RED);
      }
      k.box(f, 0, 3.4, -1.5, 3.4, 3.4, 1.5, '#4b74d9');
      k.box(f, 0, 3.3, 0, 3.7, 3.2, 2.1, MILK);
      k.box(f, 0, 4.3, 1.08, 1.7, 1, 0.2, NAVY);
      k.glow(() => { k.box(f, -0.4, 4.6, 1.2, 0.35, 0.35, 0.1, '#ff5a6c'); k.box(f, 0.3, 4.6, 1.2, 0.35, 0.35, 0.1, '#7df5c8'); });
      k.ball(f, 0, 7.8, 0, 1.9, MILK, 1.75, 10, 6);
      k.ball(f, 0, 7.8, 0.75, 1.45, '#e88944', 1.2, 10, 6);
      k.ball(f, -0.5, 8.3, 1.95, 0.3, '#fff3cf', 0.25, 6, 3);
      k.beam(f, [2, 6, 0], [3.1, 4.4, 0.4], 0.95, MILK);
      k.moving(k.ground(0, 14.6, -0.2, 6), (s, g) => {
        s.beam(g, [0, 0, 0], [-1.7, 1.2, 0.5], 0.95, MILK);
        s.beam(g, [-1.8, -4, 0.6], [-1.8, 7, 0.6], 0.25, SILVER);
        s.poly(g, NAVY, [[-1.7, 6.8, 0.6], [3.4, 6.5, 0.9], [3.2, 3.6, 0.9], [-1.7, 3.8, 0.6]]);
        s.glow(() => {
          s.box(g, 0.9, 4.1, 0.95, 1, 1.4, 0.1, CREAM);
          s.poly(g, CREAM, [[0.4, 5.5, 0.95], [1.4, 5.5, 0.95], [1.12, 6, 0.95], [0.68, 6, 0.95]]);
          s.box(g, 0.9, 5.95, 0.95, 0.5, 0.35, 0.12, RED);
        });
      }, (o, t) => { o.rotation.z = 0.13 * swing(t, 4) - 0.05; });
    },
  },
  {
    name: 'Mixing bowl satellite', at: 6130, clear: room(-23, 10),
    build(k) {
      k.moving(k.ground(0, -21, 0, 10), (s, f) => {
        s.pillar(f, 0, -3.4, 0, 1.6, 3.4, STEEL, 5, 14, false);
        s.pillar(f, 0, 0, 0, 5.2, 0.6, '#eef3ff', 5.2, 14, false);
        s.pillar(f, 0, 0.2, 0, 4.8, 0.05, '#ffe6b0', 4.8, 14);
        s.ball(f, 0.6, 0.4, 0, 2.6, '#fff3cf', 1, 9, 4);
        for (const side of [-1, 1]) {
          s.beam(f, [side * 4.6, -0.8, 0], [side * 7, -0.8, 0], 0.4, SILVER);
          s.box(f, side * 10.6, -2.9, 0, 7, 4.2, 0.3, '#2f6fdc');
          for (let i = 0; i < 4; i++) s.box(f, side * (7.1 + i * 2.33), -3, 0, 0.18, 4.4, 0.42, '#c7eeff');
          for (const y of [-3, -0.9, 1.2]) s.box(f, side * 10.6, y, 0, 7.1, 0.18, 0.42, '#c7eeff');
        }
      }, (o, t) => { o.rotation.set(0.34, t * 0.22, 0.2 * swing(t, 9)); o.position.y = swing(t, 5); });
      k.moving(k.ground(5, -14, 0, 7.5), (s, f) => {
        s.beam(f, [0, -3, 0], [0, 0, 0], 0.55, RED);
        for (let i = 0; i < 4; i++) {
          const a = (i * PI) / 2, loop = [[0, 0], [0.9, 1.3], [0.95, 2.6], [0, 3.4]].map(([r, y]): Spot => [r * cos(a), y, r * sin(a)]);
          chain(s, f, loop, 0.16, '#f0f5ff');
        }
      }, (o, t) => { o.rotation.set(t * 0.5, 0, t * 0.7); });
    },
  },
  {
    name: 'Aerials', at: 6250, clear: [[-28, 28, -24, -9], [-28, 28, 9, 24]],
    build(k) {
      for (const [n, along] of [-22, 0, 22].entries())
        for (const side of [-1, 1]) {
          const f = k.ground(along, side * 15), h = 11 + n * 4.5;
          k.box(f, 0, -2, 0, 4 + n, 3, 4 + n, '#262a52');
          for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam(f, [x * 1.5, 0, z * 1.5], [x * 0.35, h, z * 0.35], 0.35, INK);
          for (let i = 1; i < 4; i++) k.box(f, 0, (h * i) / 4, 0, 3.3 - i * 0.6, 0.3, 3.3 - i * 0.6, '#4a5390');
          k.ball(f, 0, h + 0.4, 0, 0.6, RED, 0.6, 7, 4);
          k.box(f, 0.6, h * 0.35, 1.5, 5.4, h * 0.5, 0.5, '#20275c');
          k.glow(() => {
            for (let row = 0; row < 3 + n; row++) for (let col = 0; col < 3; col++)
              k.box(f, -1 + col * 1.6, h * 0.35 + 0.5 + row * 1.7, 1.8, 1.1, 1.1, 0.12, k.random() < 0.25 + n * 0.15 ? '#ff8069' : k.random() < 0.5 ? '#35f7ec' : '#3d57b8');
          });
        }
      const wire = [-1, 1].map((side) => k.ground(22, side * 15)(0, 20.4, 0));
      k.quad(INK, wire[0], wire[1], wire[1].clone().setY(wire[1].y + 0.2), wire[0].clone().setY(wire[0].y + 0.2));
      k.moving(k.road(22), (s, f) => {
        s.beam(f, [0, 17.5, 0], [0, 20.2, 0], 0.3, INK);
        s.box(f, 0, 14, 0, 6.6, 3.4, 3, '#ff5f9e');
        s.box(f, 0, 17.4, 0, 7, 0.4, 3.4, CREAM);
        s.box(f, 0, 13.7, 0, 6.8, 0.5, 3.2, '#7c2b70');
        s.glow(() => { for (const x of [-2.1, 0, 2.1]) s.box(f, x, 15.2, 1.52, 1.5, 1.5, 0.1, '#ffe7a0'); });
      }, (o, t) => { o.position.x = 6 * swing(t, 12); });
    },
  },
];

export const moonDairy: Sight[] = [
  ...moonSights,
  ...fringe('Craters and cheese', 5410, 6290, 30, moonSights, (k, side, n) => {
    const x = side * (15 + k.random() * 12), f = k.ground(0, x, k.random()), r = 2.6 + k.random() * 2;
    if (n % 5 === 2) {
      const s = 1 + k.random() * 0.6;
      const [a, b, c]: Array<[number, number]> = [[-2.6 * s, 1.6 * s], [2.6 * s, 1.6 * s], [0.4, -2 * s]];
      k.poly(f, '#ffc94a', [[a[0], -1, a[1]], [b[0], -1, b[1]], [b[0], 2.4 * s, b[1]], [a[0], 2.4 * s, a[1]]]);
      k.poly(f, '#e8a23a', [[b[0], -1, b[1]], [c[0], -1, c[1]], [c[0], 2.4 * s, c[1]], [b[0], 2.4 * s, b[1]]]);
      k.poly(f, '#f0b03a', [[c[0], -1, c[1]], [a[0], -1, a[1]], [a[0], 2.4 * s, a[1]], [c[0], 2.4 * s, c[1]]]);
      k.poly(f, '#ffe58c', [[a[0], 2.4 * s, a[1]], [b[0], 2.4 * s, b[1]], [c[0], 2.4 * s, c[1]]]);
      for (const [u, v, size] of [[-1.3, 1.4, 0.45], [0.5, 0.7, 0.32], [1.5, 1.6, 0.4]]) plate(k, f, [u * s, v * s, 1.62 * s], size * s, 0.08, '#a8682c', 8);
      return;
    }
    k.pillar(f, 0, 0.12, 0, r * 0.8, 0.12, '#4e4d74', r * 0.8, 10);
    for (let i = 0; i < 7; i++) {
      if (i === n % 7) continue;
      const a = (i / 7) * 2 * PI, b = ((i + 0.86) / 7) * 2 * PI, h = 0.7 + k.random() * 0.8;
      const at = (angle: number, radius: number, y: number): Spot => [radius * cos(angle), y, radius * sin(angle)];
      k.poly(f, '#c9c6e0', [at(a, r * 0.8, 0.1), at(b, r * 0.8, 0.1), at(b, r, h), at(a, r, h)]);
      k.poly(f, '#9a97bd', [at(a, r, h), at(b, r, h), at(b, r * 1.35, -0.5), at(a, r * 1.35, -0.5)]);
    }
    if (n % 2) for (let i = 0; i < 4; i++) {
      const u = r * 1.2 + i * 0.8, h = 1.6 + k.random() * 2.6;
      k.pillar(f, u, -0.4, i % 2, 0.5, h, '#8fe3ff', 0.55, 5, false);
      k.pillar(f, u, h - 0.4, i % 2, 0.55, 0.9, '#d9f8ff', 0, 5);
    }
  }),
];
