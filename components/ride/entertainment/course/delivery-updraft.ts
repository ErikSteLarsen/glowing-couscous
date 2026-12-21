import { MathUtils } from 'three';
import { BRASS, cloud, CREAM, disc, eye, fringe, hoop, hovering, INK, onCue, shifted, standing, TURN, tube, turned } from './delivery-hot-parts';
import { pip } from './delivery-pip';
import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import { house } from './props';

const { sin, cos, PI } = Math;
const ROCKS = ['#7769a6', '#8a7cba', '#66589a', '#9a8cc6'];

/** A lump of land torn loose: turf on top, a ragged lavender cone and roots below. The turf is at y. */
function island(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, deep: number, turf = '#8fcf72') {
  const rings = [[1, 0], [0.97, 0.12], [0.7, 0.45], [0.36, 0.78], [0.04, 1]] as const;
  const point = (ring: number, i: number) => {
    const [wide, down] = rings[ring], step = i % 9, angle = (step / 9) * TURN + ring * 0.2;
    const rough = 1 + 0.13 * sin(step * 2.4 + r) + (ring > 1 ? 0.1 * cos(step * 3.1 + ring) : 0);
    return [x + cos(angle) * r * wide * rough, y - down * deep * (ring === 4 ? 1 : 1 + 0.08 * sin(step * 1.7)), z + sin(angle) * r * wide * rough] as const;
  };
  for (let i = 0; i < 9; i++) {
    k.poly(f, i % 2 ? turf : '#a6dc8f', [[x, y + r * 0.07, z], point(0, i), point(0, i + 1)]);
    for (let ring = 1; ring < 5; ring++) {
      const tint = ring === 1 ? (i % 2 ? '#5fa35c' : '#74b866') : ROCKS[(i + ring) % 4];
      k.poly(f, tint, [point(ring - 1, i), point(ring - 1, i + 1), point(ring, i + 1)]);
      k.poly(f, tint, [point(ring - 1, i), point(ring, i + 1), point(ring, i)]);
    }
  }
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.2 + 0.5, u = x + cos(angle) * r * 0.55, w = z + sin(angle) * r * 0.55;
    k.beam(f, [u, y - deep * 0.55, w], [u + 0.5 * sin(i * 2), y - deep * (0.95 + 0.12 * i), w + 0.4], 0.07 * r ** 0.6, '#8a6a58', 0.04);
  }
}

function blossom(k: Shapes, f: Frame, x: number, y: number, z: number, h: number) {
  tube(k, f, [[x, y - 0.3, z, h * 0.07], [x + h * 0.06, y + h * 0.35, z, h * 0.05], [x - h * 0.02, y + h * 0.65, z, h * 0.035]], '#7a5560', 6);
  for (const [u, up, w, r, tint] of [[0, 0.78, 0, 0.32, '#f7b8cb'], [0.28, 0.64, 0.06, 0.24, '#f194b4'], [-0.28, 0.66, 0.05, 0.25, '#fbd0da'], [0.04, 0.62, 0.24, 0.22, '#f7c4cf']] as const)
    k.ball(f, x + u * h, y + up * h, z + w * h, r * h, tint, r * h * 0.78, 8, 5);
}

function windmillIsland(k: Kit) {
  const f = hovering(k, 0, -29, 7);
  island(k, f, 0, 0, 0, 10, 13);
  island(k, f, -9, -7, 5, 3.4, 5);
  island(k, f, 12, -10, 2, 4.4, 7);
  blossom(k, f, 5.6, 0.4, 2.6, 4.6);
  turned(k, f, -0.8, 0, 0, [[4, 0, '#d9c3a0'], [3.9, 0.7, CREAM], [3.2, 6, '#ffe6b0'], [2.8, 9.6, CREAM]], 8);
  turned(k, f, -0.8, 9.4, 0, [[3.5, 0, '#c94f4a'], [2.4, 1.9, '#e6655e'], [0.02, 3.7, '#e6655e']], 8);
  k.box(f, -0.8, 0.4, 3.85, 1.7, 2.9, 0.3, '#5a7fc0');
  k.glow(() => { for (const up of [4.6, 7.2]) k.box(f, -0.8, up, 3.25 - (up - 4.6) * 0.12, 1.1, 1.3, 0.3, '#ffdf8a'); });
  k.beam(f, [-0.8, 9.8, 2], [-0.8, 9.8, 4.6], 0.7, '#8a5a48');
  k.moving(shifted(f, -0.8, 9.8, 4.6), (m, at) => {
    m.ball(at, 0, 0, 0.1, 0.7, BRASS, 0.7, 7, 4);
    for (let i = 0; i < 4; i++) {
      const angle = (i * PI) / 2, along = [cos(angle), sin(angle)], over = [-sin(angle), cos(angle)];
      const corner = (out: number, wide: number, z = 0.12) => [along[0] * out + over[0] * wide, along[1] * out + over[1] * wide, z] as const;
      m.beam(at, [0, 0, 0], corner(7.6, 0, 0), 0.32, '#8a5a48');
      m.poly(at, i % 2 ? '#ffffff' : '#ff8f7f', [corner(1.4, 0.1), corner(7.4, 0.1), corner(7.4, 2.1, 0.6), corner(1.4, 1.7, 0.6)]);
    }
  }, (sails, seconds) => { sails.rotation.z = seconds * 1.5; });
}

/** Where the dragon's middle is: it crosses from right to left as the rider comes down the hill. */
function flight(object: { position: { set: (x: number, y: number, z: number) => unknown } }, seconds: number, gap: number) {
  object.position.set(24 - 48 * MathUtils.smoothstep(-gap, -125, -10), sin(seconds * 1.5), 0);
}

/** A dragon with the washing hung out to dry along its tail. One sock is missing. */
function washDay(k: Kit) {
  const middle = shifted(k.road(0), 0, 21, 0);
  const skin = '#9d70d8', light = '#b48bea', dark = '#7950b8', belly = '#ffd6bf';
  k.moving(middle, (m, at) => {
    const lozenge: Frame = (x, y, z) => at(x * 1.9, y, z);
    m.ball(lozenge, 0, 0, 0, 4.5, skin, 4, 11, 7);
    for (let i = 0; i < 6; i++) m.ball(at, -5.4 + i * 2.2, -1.5 - 0.5 * sin((i / 5) * PI), 0.6, 2, i % 2 ? belly : '#ffc6ad', 1.7, 8, 4);
    tube(m, at, [[-6, 1, 0, 3], [-9.4, 3.2, 0.6, 2.3], [-12, 5.2, 1.6, 1.9], [-14.4, 5.4, 2.6, 1.8]], [skin, light, skin], 8);
    // Head: a long snout, with its eyes on the rider.
    m.ball(at, -15.6, 5.8, 3, 2.7, light, 2.4, 9, 6);
    m.ball(at, -19, 4.7, 3.7, 2.5, light, 1.5, 9, 5);
    m.ball(at, -18.4, 3.8, 3.7, 2.3, belly, 1, 8, 4);
    for (const z of [3, 5]) m.ball(at, -21, 5.6, z, 0.42, INK, 0.36, 6, 3);
    m.poly(at, '#ffffff', [[-20.2, 4.2, 6], [-19.2, 4.2, 6.1], [-19.7, 2.7, 6.1]]);
    eye(m, at, -16.4, 7.4, 4.9, 1.15, -0.2);
    eye(m, at, -14.2, 7.6, 4.8, 1.05, -0.2);
    for (const z of [2.2, 3.9]) tube(m, at, [[-14, 7.8, z, 0.6], [-12.4, 9.6, z - 0.4, 0.42], [-10, 10.2, z - 0.6, 0.08]], CREAM, 6);
    // Tail with golden washing line.
    const tail = [[6, 0.6, 0, 3], [12, 1.9, 0, 2.1], [18, 1.5, 0, 1.45], [24, 2.6, 0, 0.95], [29, 4.6, 0, 0.5], [32, 7, 0, 0.18]] as const;
    tube(m, at, tail, [skin, light], 8);
    m.poly(at, '#ff8c96', [[31.4, 6, 0], [34.8, 7, 0], [33, 10, 0], [30.8, 8.4, 0]]);
    for (let i = 0; i < 9; i++) {
      const x = -8 + i * 3.2, y = i < 5 ? 4.1 + 0.4 * sin((i / 4) * PI) - (i === 0 ? 0.6 : 0) : 3.9 - (i - 5) * 0.5;
      m.poly(at, i % 2 ? '#ffb347' : '#ff8c96', [[x - 1.2, y - 0.6, 0], [x + 1.2, y - 0.6, 0], [x + 0.8, y + 1.9, 0]]);
    }
    const pegs = [[7.5, -1.6], [11.5, -2.4], [16, -2.9], [20.5, -2.7], [25, -1.8], [29, 1.6]] as const;
    for (let i = 1; i < pegs.length; i++) m.beam(at, [...pegs[i - 1], 2.6], [...pegs[i], 2.6], 0.22, BRASS);
    m.beam(at, [7, 1, 2], [7.5, -1.6, 2.6], 0.28, dark);
    const cloth = (tint: string, x: number, y: number, outline: ReadonlyArray<readonly [number, number]>) => m.poly(at, tint, outline.map(([u, v]) => [x + u, y + v, 2.7] as const));
    const sock = [[0, 0], [1.3, 0], [1.3, -2.4], [2.6, -3], [2.5, -3.9], [0.1, -3.9], [0, -3]] as const;
    for (const x of [8.2, 11.4]) {
      cloth('#ffffff', x, -2.1, sock);
      m.box(at, x + 0.65, -2.7, 2.75, 1.35, 0.5, 0.1, '#ff8c96');
    }
    cloth('#f0463e', 15, -2.8, [[0, 0], [3.6, 0], [3.9, -3.4], [2.1, -3.4], [1.8, -1.6]]);
    cloth('#f0463e', 15, -2.8, [[0, 0], [1.8, -1.6], [1.5, -3.4], [-0.3, -3.4]]);
    cloth('#2f7fe0', 21.6, -2.6, [[0, 0], [2.6, 0.3], [2.6, -3.6], [0, -3.6]]);
    for (const side of [0, 1]) cloth('#ffd34d', 21.6 + side * 2.6, -2.6, side ? [[0, 0.3], [1.5, -0.8], [0.9, -1.7], [0, -1.2]] : [[0, 0], [-1.4, -1.1], [-0.8, -1.9], [0, -1.4]]);
    m.box(at, 22.9, -4.7, 2.75, 2.6, 0.7, 0.1, '#ffffff');
    // Four tucked feet, three red socks.
    for (const [i, [x, z]] of ([[-4.5, 3], [-3.4, -2.6], [4.4, 3], [5.4, -2.6]] as const).entries()) {
      tube(m, at, [[x, -2, z, 1.35], [x + 1.4, -4.2, z + 0.3, 1], [x - 0.2, -5.4, z + 0.5, 0.85]], [skin, i === 2 ? light : '#ff395d'], 7);
      m.ball(at, x - 1, -5.7, z + 0.6, 1.35, i === 2 ? light : '#ff395d', 0.8, 8, 4);
      if (i === 2) for (const toe of [-0.6, 0, 0.6]) m.ball(at, x - 2.2, -5.8, z + 0.6 + toe, 0.32, CREAM, 0.3, 5, 3);
    }
  }, flight);
  for (const side of [-1, 1]) k.moving(shifted(middle, 0.5, 2.6, 3.4 * side), (m, at) => {
    const tips = [[-6.5, 13], [0.5, 15], [7.5, 12.5]] as const;
    tips.forEach(([x, z]) => m.beam(at, [0, 0, 0], [x, 0.6, z * side], 0.75, dark, 0.2));
    for (const [i, [a, b]] of [[tips[0], tips[1]], [tips[1], tips[2]]].entries()) {
      m.poly(at, i ? '#ff8c96' : '#ffa3a5', [[0, 0, 0], [a[0], 0.6, a[1] * side], [(a[0] + b[0]) / 2, 0.3, (a[1] + b[1]) * 0.42 * side]]);
      m.poly(at, i ? '#ffa3a5' : '#ff8c96', [[0, 0, 0], [(a[0] + b[0]) / 2, 0.3, (a[1] + b[1]) * 0.42 * side], [b[0], 0.6, b[1] * side]]);
    }
    m.poly(at, '#ff7f8c', [[0, 0, 0], [7.5, 0.6, 12.5 * side], [5, 0, 1]]);
  }, (wing, seconds, gap) => {
    flight(wing, seconds, gap);
    wing.rotation.x = -side * (0.49 + 0.35 * sin((seconds / 2.6) * TURN));
  });
  // The missing sock.
  const f = hovering(k, -16, 23, 5);
  island(k, f, 0, 0, 0, 4, 6);
  k.beam(f, [0, 0, 0], [0, 8, 0], 0.3, CREAM);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN, b = a + 0.75;
    k.poly(f, ['#ff8c96', '#ffd34d', '#54cedd'][i % 3], [[0, 8, 0.3], [cos(a) * 2.3, 8 + sin(a) * 2.3, 0.3], [cos(b) * 1.5, 8 + sin(b) * 1.5, 0.8]]);
  }
  k.beam(f, [0, 7.2, 0.2], [-2, 7, 0.4], 0.18, CREAM);
  k.poly(f, '#ff395d', [[-3, 7, 0.4], [-1.4, 7, 0.4], [-1.4, 3.4, 0.4], [-3, 3, 0.4]]);
  k.poly(f, '#ff395d', [[-1.4, 3.6, 0.4], [-3, 3.4, 0.4], [-4.9, 2.7, 0.4], [-4.8, 1.7, 0.4], [-1.5, 1.8, 0.4]]);
  k.box(f, -2.2, 6.3, 0.45, 1.65, 0.7, 0.12, '#ffffff');
}

function waterfallIsland(k: Kit) {
  const f = hovering(k, 0, 29, 8);
  island(k, f, 0, 0, 0, 13, 15);
  for (const [x, z, h] of [[4.5, -2, 12], [-3.4, -4, 9.5], [9, 2.5, 7]]) blossom(k, f, x, 0.6, z, h);
  k.pillar(f, -2, 0.75, 6, 4.2, 0.25, '#54cedd', 4.2, 10);
  const falls = [{ x: -6.5, wide: 2.2 }, { x: -2, wide: 3.4 }, { x: 3, wide: 1.8 }];
  for (const { x, wide } of falls) {
    k.box(f, x, -36, 13, wide, 36.8, 0.3, '#54cedd');
    k.box(f, x + wide * 0.22, -36, 13.2, wide * 0.3, 36.8, 0.1, '#8fe6ee');
    k.box(f, x, 0.6, 10.4, wide, 0.4, 5.2, '#7adfe8');
  }
  k.moving(shifted(f, 0, 0, 13.35), (m, at) => {
    for (const [i, { x, wide }] of falls.entries()) for (let y = -32; y < -1; y += 5)
      for (const part of [-0.28, 0.24]) m.box(at, x + part * wide, y - i * 1.4 - part * 3, 0, wide * 0.24, 2, 0.12, '#ffffff');
  }, (foam, seconds) => { foam.position.y = 1 - ((seconds * 7) % 5); });
}

function upsideDownHouse(k: Kit) {
  k.moving(hovering(k, 0, -24, 17), (m, at) => {
    island(m, at, 0, 1, 0, 1.2, 1.6);
    const flipped: Frame = (x, y, z) => at(x, -y, z);
    m.ball(at, 0, 0.6, 0, 6.6, '#7769a6', 2, 9, 4);
    m.ball(at, 0, 1.4, 0, 6.8, '#a6dc8f', 1.4, 9, 4);
    house(m, flipped, { w: 9, depth: 8.4, h: 5.6, wall: '#fff1d6', roof: '#e0483f', trim: '#ffffff', ridge: 'z' });
    for (const x of [-2.16, 2.16]) for (const up of [1.3, 4]) for (const side of [-1, 1]) m.box(flipped, x + side * 0.95, up, 4.35, 0.62, 1.2, 0.14, '#3d74d6');
    m.beam(at, [-3.6, -5.8, 4.5], [-3.6, -10.4, 4.5], 0.1, CREAM);
    turned(m, at, -3.6, -11.6, 4.5, [[0.5, 0, '#c9603f'], [0.85, 1, '#e98360'], [0.95, 1.3, '#5fa35c']], 8);
    m.ball(at, -3.6, -9.8, 4.5, 0.75, '#74b866', 0.6, 7, 4);
    for (const x of [-4.1, -3.2]) m.ball(at, x, -9.4, 4.9, 0.36, '#ff8c96', 0.36, 6, 3);
  }, (home, seconds) => {
    home.rotation.z = 0.13 * sin(seconds * 0.9);
    home.position.y = 0.6 * sin(seconds * 0.7);
  });
}

function windsocks(k: Kit) {
  for (const [i, along] of [-18, 0, 18].entries()) {
    const pair = k.road(along);
    for (const side of [-1, 1]) {
      const x = 15 * side;
      k.pillar(pair, x, -14, 0, 0.42, 28.6, CREAM, 0.24, 7);
      for (const up of [2, 6, 10]) k.pillar(pair, x, up, 0, 0.42, 1.4, '#ff8c96', 0.4, 7, false);
      k.ball(pair, x, 15, 0, 0.6, BRASS, 0.6, 7, 4);
    }
    k.moving(shifted(pair, 0, 13.4, 0), (m, at) => {
      for (const side of [-1, 1]) {
        const x = 15 * side, tints = side * (i % 2 ? -1 : 1) > 0 ? ['#ffb52e', '#fff6dc'] : ['#e8396f', '#ffe3ea'];
        tube(m, at, Array.from({ length: 8 }, (_, n) => [x, -0.25 * sin(n * 0.9), 0.3 + n * 1.3, 1.65 - n * 0.14] as const), tints, 9, false);
        for (const strand of [-1, 1]) m.beam(at, [x + strand * 0.5, 0, 9.4], [x + strand * 0.9, -0.7, 12.4], 0.34, tints[0], 0.06);
      }
    }, (socks, seconds) => {
      socks.rotation.x = 0.2 + 0.24 * sin(seconds * 2.1 - i * 1.1);
      socks.rotation.y = 0.05 * sin(seconds * 1.4 - i);
    });
  }
}

function paperGlider(k: Kit) {
  k.moving(hovering(k, 0, 23, 10, 0.5), (m, at) => {
    const nose = [0, 0.4, -9] as const;
    for (const side of [-1, 1]) {
      m.poly(at, '#ffffff', [nose, [0.5 * side, 0.3, 7], [8 * side, 1.7, 7]]);
      m.poly(at, '#dfe8ff', [nose, [0.5 * side, 0.25, 7], [0, -2.6, 6.4]]);
      m.beam(at, nose, [8 * side, 1.7, 7], 0.16, '#5b6fd8');
      m.poly(at, '#5b6fd8', [[6.2 * side, 1.45, 7.05], [8 * side, 1.8, 7.05], [7.4 * side, 1.7, 4.6]]);
    }
    m.poly(at, '#3b3f9c', [nose, [0, 0.2, 7.1], [0, -2.7, 6.5]]);
    pip(m, at, { y: 0.4, z: 3, scale: 1.05 });
  }, (glider, seconds, gap) => {
    const away = onCue(gap);
    glider.position.set(-1 * away, 0.8 * sin(seconds * 1.2) + 2.4 * away, -12 * away);
    glider.rotation.z = 0.1 * sin(seconds * 0.9) + 0.38 * sin(away * PI);
    glider.rotation.x = 0.06 * sin(seconds * 1.2) + 0.1 * away;
  });
}

function flyingSheep(k: Kit) {
  const f = hovering(k, 0, -27, 14);
  const bob = (object: { position: { y: number } }, seconds: number) => { object.position.y = 0.9 * sin(seconds * 1.1); };
  k.moving(f, (m, at) => {
    const wool = [[-5, 0.6, 0, 3.6], [-1.6, 1.7, 0.4, 4.3], [2.4, 1.6, 0, 4.4], [6, 0.7, 0, 3.7], [-3, -1.1, 1.2, 3.5], [1, -1.4, 1.4, 3.8], [4.6, -1, 1, 3.4], [0.6, 3.8, 0, 3], [8.6, 1.9, 0, 1.7]];
    for (const [i, [x, y, z, r]] of wool.entries()) m.ball(at, x, y, z, r, i % 3 ? '#fff6e4' : '#ffeacd', r * 0.88, 9, 6);
    m.ball(at, -9.2, 1.6, 1.8, 2, '#3a3350', 2.7, 9, 6);
    m.ball(at, -9.4, 0, 2.6, 1.55, '#4b4365', 1.4, 8, 4);
    m.ball(at, -8.8, 4.1, 1.4, 2, '#fff6e4', 1.3, 8, 5);
    for (const side of [-1, 1]) {
      m.ball(at, -9.2 + side * 2.4, 2.6, 1.4, 1.1, '#3a3350', 0.5, 7, 4);
      eye(m, at, -9.2 + side * 0.85, 2.2, 3.5, 0.62);
    }
    for (const side of [-1, 1]) for (const z of [-1, 2.5]) m.beam(at, [1.2 + 2 * side, -3.4, z], [1.2 + 1.3 * side, -9, z * 0.6 + 0.6], 0.14, '#8a5a48');
    m.box(at, 1.2, -10.6, 0.8, 3.4, 2, 2.6, '#ff8a3c');
    m.box(at, 1.2, -8.8, 0.8, 3.8, 0.4, 3, '#ffb347');
  }, bob);
  for (const pair of [0, 1]) k.moving(shifted(f, 0, -2.8, 0), (m, at) => {
    for (const [x, z] of pair ? [[-4.6, 2.6], [6.2, -1.4]] : [[-3.4, -1.4], [5.2, 2.6]]) {
      m.beam(at, [x, 0, z], [x, -3.6, z], 1.05, '#3a3350', 0.85);
      m.box(at, x - 0.2, -4.5, z, 1.5, 1, 1.4, INK);
    }
  }, (legs, seconds) => {
    bob(legs, seconds);
    legs.position.x = 1.1 * sin(seconds * 3 + pair * PI);
    legs.position.y += 0.5 * cos(seconds * 3 + pair * PI);
  });
}

function telescopes(k: Kit) {
  const globe = shifted(k.road(-14), 0, 29, 0);
  k.moving(globe, (m, at) => {
    m.ball(at, 0, 0, 0, 6, '#bcd8ff', 6, 14, 9);
    for (const [x, y, z, r] of [[-2.4, 2, 4.7, 1.5], [2.6, 0.4, 5, 1.1], [-0.6, -2.8, 4.9, 1.3], [0.8, 3.8, 4.2, 0.8]]) m.ball(at, x, y, z, r, '#93b4ea', r * 0.9, 9, 4);
    m.ball(at, 0, 0, -0.3, 6.4, '#e6f1ff', 1, 14, 3);
  }, (ball, seconds) => {
    ball.position.y = 0.7 * sin(seconds * 0.8);
    ball.rotation.y = 0.35 * sin(seconds * 0.4);
  });
  for (const side of [-1, 1]) {
    const x = 17 * side, f = hovering(k, 0, x, 0, 0), foot = Math.max(-16, k.rise(0, x));
    for (const [u, w] of [[-3.4, 2.6], [3.6, 2.4], [0.2, -4.2]]) {
      k.beam(f, [0, 8.6, 0], [u, 0, w], 0.6, '#8a5a48');
      k.beam(f, [u, 0, w], [u, foot - 2, w], 0.75, '#75667a');
    }
    // A shelf of moon rock carries the tripod over the drop.
    k.pillar(f, 0, foot - 2, 0, 6.4, -foot + 2, '#8f8cab', 5.4, 9);
    k.ball(f, 0, 8.8, 0, 1.3, BRASS, 1.1, 8, 4);
    // Aim: up, inwards over the road.
    const aim = (n: number) => [3.4 - n * 0.62, 6.6 + n * 0.86, 3 - n * 0.16] as const;
    tube(k, f, [[...aim(0), 0.9], [...aim(3), 0.95], [...aim(3.1), 1.3], [...aim(8), 1.4], [...aim(8.1), 1.85], [...aim(15), 2.1]], ['#fff6e4', BRASS, '#fff1d6', BRASS, '#fff6e4'], 9);
    tube(k, f, [[...aim(14.8), 2.35], [...aim(16), 2.35]], BRASS, 9, false);
    tube(k, f, [[...aim(15.2), 1.95], [...aim(15.4), 1.95]], '#2a3570', 9);
    for (const [u, w, r] of [[-3.6, 5, 1.1], [4.4, 4.6, 1.5]]) k.ball(f, u, 0.4, w, r, '#a9a6c0', r * 0.75, 7, 4);
  }
}

const landmarks: Sight[] = [
  { name: 'Windmill island', at: 4540, clear: [[-14, 14, -44, -16]], build: windmillIsland },
  { name: 'Dragon with the washing', at: 4650, clear: [[-26, -8, 16, 30]], build: washDay },
  { name: 'Waterfall island', at: 4770, clear: [[-16, 20, 14, 46]], build: waterfallIsland },
  { name: 'Upside-down house', at: 4870, clear: [[-10, 10, -32, -14]], build: upsideDownHouse },
  { name: 'Windsocks', at: 4980, clear: [[-22, 22, -19, -11], [-22, 22, 11, 19]], build: windsocks },
  { name: 'Pip on a paper glider', at: 5090, clear: [[-10, 24, 12, 34]], build: paperGlider },
  { name: 'Flying sheep', at: 5200, clear: [[-10, 10, -42, -12]], build: flyingSheep },
  { name: 'Telescopes', at: 5310, clear: [[-10, 14, -26, -9], [-10, 14, 9, 26]], build: telescopes },
];

function flyingIslands(k: Kit, x: number, index: number) {
  const up = -2 + 8 * k.random(), r = 2.4 + 2.6 * k.random();
  const f = hovering(k, 0, x, up);
  // The very last ones have turned to moon rock.
  if (k.random() < 0.3) island(k, f, 5, -4, 4, r * 0.5, r * 0.8);
  island(k, f, 0, 0, 0, r, r * 1.6, index % 2 ? '#8fcf72' : '#9ed97a');
  if (index % 2) return blossom(k, f, 0, 0.2, 0, r * 1.25);
  k.beam(f, [0, 0, 0], [0, 4.6, 0], 0.22, CREAM);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN, b = a + 0.8;
    k.poly(f, ['#ff8c96', '#ffd34d', '#54cedd'][i % 3], [[0, 4.6, 0.25], [cos(a) * 1.9, 4.6 + sin(a) * 1.9, 0.25], [cos(b) * 1.2, 4.6 + sin(b) * 1.2, 0.7]]);
  }
  disc(k, f, BRASS, 0, 4.6, 0.75, 0.35, 7);
}

/** Cloud banks lie below the edge of the land. */
const cloudBank = (k: Kit, x: number) => {
  const f = hovering(k, 0, x, -7, 0);
  cloud(k, f, 0, 0, 0, 24 + 8 * k.random());
  cloud(k, f, 16 * k.random(), -2, -14, 20, ['#ffeae0', '#ffd9d6']);
};

/** Ivory hoop rainbow bands far out over the drop, between the islands. */
function rainbow(k: Kit, x: number) {
  const f = hovering(k, 0, x, -14, 0.1);
  for (const [i, tint] of ['#ff9aa2', '#ffcf8a', '#fff1a8', '#a8e6b0', '#9cc8ff'].entries()) hoop(k, f, 0, 0, 0, 34 - i * 1.7, 0.85, tint, 0.05, PI - 0.05, 18);
}

export const updraft: Sight[] = [
  ...landmarks,
  ...fringe(landmarks, 'Flying island', 4508, 5290, 37, [-19, -36], flyingIslands),
  ...fringe(landmarks, 'Flying island', 4526, 5290, 37, [19, 36], flyingIslands),
  ...Array.from({ length: 26 }, (_, i): Sight => ({ name: 'Cloud bank', at: 4515 + Math.floor(i / 2) * 65 + (i % 2) * 30, build: (k) => cloudBank(k, i % 2 ? 38 : -38) })),
  { name: 'Rainbow', at: 4720, build: (k) => rainbow(k, -72) },
  { name: 'Rainbow', at: 5130, build: (k) => rainbow(k, 78) },
];

/** Moon rock at the foot of the hill, where the next world starts. */
export const moonRocks: Sight[] = fringe(landmarks, 'Moon rocks', 5300, 5395, 17, [-13, 15], (k, x, index) => {
  const f = standing(k, 0, index % 2 ? 15 : -14 - Math.abs(x) * 0.2);
  for (const [u, r] of [[0, 1.9], [2.6, 1.2], [-1.8, 0.9]]) k.ball(f, u, r * 0.3, -u * 0.4, r, ['#a9a6c0', '#8f8cab'][index % 2], r * 0.8, 7, 4);
});
