import type { Frame, Kit, Shapes } from './kit';
import { pip, letter } from './delivery-pip';
import { BRASS, CREAM, INK, book, cluster, cue, disc, eye, limb, pencil, pivot, posed, type Spot } from './delivery-land-and-sea-tools';

const { sin, cos, PI, abs } = Math;
const BOOKS = ['#4a4fb0', '#e95147', '#57c9a0', '#f1a632', '#3a86c8'];

/** The lap line: a ruler resting on two huge pencils. */
export function lapGate(k: Kit) {
  const f = k.road(0);
  for (const side of [-1, 1]) {
    const leg = posed(f, [side * 11, -0.8, 0], {});
    pencil(k, leg, 14, 1, side < 0 ? '#e95147' : '#335dc9', true);
    k.box(f, side * 11, 10.6, 0, 2.6, 0.5, 2.6, '#f28a94');
  }
  k.box(f, 0, 10.4, 1.1, 27, 3, 0.35, '#ffd257');
  k.box(f, 0, 10.4, 1.32, 27, 0.35, 0.1, '#d99a2b');
  for (let i = -26; i <= 26; i++) {
    const h = i % 5 ? 0.45 : 0.9;
    k.box(f, i / 2, 13.4 - h, 1.33, 0.09, h, 0.06, INK);
  }
  k.sign(f, 0, 11.75, 1.42, 5.4, 1.7, 'Lap');
  // Paper clips hang from the ruler, well above the road.
  for (const [i, x] of [-7.4, -5.6, 5.6, 7.4].entries()) {
    const tint = ['#42be96', '#ff786a'][i % 2];
    const loop: Spot[] = [[x - 0.4, 13.8, 1.5], [x - 0.4, 9.6, 1.5], [x + 0.4, 9.6, 1.5], [x + 0.4, 13.2, 1.5], [x - 0.15, 13.2, 1.5], [x - 0.15, 10.4, 1.5]];
    limb(k, f, loop, 0.17, 0.17, tint);
  }
}

export function pencilCase(k: Kit, x: number) {
  const f = k.ground(0, x);
  const blue = '#335dc9', lip = '#6f9bf0';
  k.box(f, 0, -1, 0, 10, 1.4, 7, '#2646a0');
  for (const v of [-1, 1]) {
    k.box(f, 0, 0, v * 3.3, 10, 4.2, 0.4, blue);
    k.box(f, v * 4.8, 0, 0, 0.4, 4.2, 7, blue);
    k.box(f, 0, 4.2, v * 3.3, 10.4, 0.45, 0.8, lip);
    k.box(f, v * 4.8, 4.2, 0, 0.8, 0.45, 7, lip);
  }
  const lid = posed(f, [0, 4.4, -3.5], { pitch: -0.25 });
  k.box(lid, 0, 0, 0, 10, 7, 0.5, blue);
  k.box(lid, 0, 0.6, 0.3, 8.8, 5.8, 0.1, '#ffd98a');
  k.box(f, 0, 2.6, 3.6, 1.7, 2, 0.3, BRASS);
  k.box(f, 0, 3.1, 3.8, 0.7, 0.7, 0.2, '#b9762a');
  for (const [u, tint, tilt] of [[-3.7, '#ff786a', 0.16], [-2.7, '#42be96', -0.05], [3.8, '#f1a632', -0.14]] as const)
    pencil(k, posed(f, [u, 0.5, -1.8], { roll: tilt }), 7.5, 0.45, tint);
  k.moving(pivot(f, 0.4, 0, 0.4), (s, p) => pip(s, p), (object, t, gap) => {
    object.position.y = -0.2 + 5 * cue(gap) + 0.3 * sin(t * 1.6);
    object.rotation.z = 0.06 * sin(t * 1.6);
  });
}

export function erasers(k: Kit, x: number) {
  const f = k.ground(0, x);
  for (const [spot, yaw, roll] of [[[0, 0.1, 0], 0.4, 0], [[0.6, 2, -0.6], -0.35, 0.12]] as const) {
    const e = posed(f, spot, { yaw, roll });
    k.box(e, -1.7, 0, 0, 1.8, 1.9, 2.6, '#f28a94');
    k.box(e, 0, 0, 0, 1.7, 1.95, 2.65, CREAM);
    k.box(e, 1.7, 0, 0, 1.8, 1.9, 2.6, '#5aa3e0');
    k.box(e, -0.2, 0, 0, 0.5, 2, 2.7, '#335dc9');
  }
}

export function lamp(k: Kit, x: number) {
  const f = k.ground(0, x), navy = '#24367c', mustard = '#f1a632';
  k.pillar(f, 0, -1, 0, 4.4, 1.7, '#c97f1e', 4.2, 14);
  k.pillar(f, 0, 0.7, 0, 3.4, 0.9, mustard, 2.9, 14);
  for (const v of [-0.55, 0.55]) {
    k.beam(f, [0, 1.4, v], [4.6, 9.6, v], 0.5, navy);
    k.beam(f, [4.6, 9.6, v], [-3, 17, v], 0.5, navy);
  }
  for (const [u, y] of [[0, 1.6], [4.6, 9.6], [-3, 17]]) disc(k, f, [u, y, -1], 0.95, 2, BRASS, 10);
  k.moving(pivot(f, -3, 17, 0), (s, p) => {
    const shade = posed(p, [0, 0, 0], { roll: -0.6, pitch: -0.3 });
    s.pillar(shade, 0, -0.6, 0, 1.3, 1.6, mustard, 0.8, 12);
    s.pillar(shade, 0, -4.6, 0, 3.9, 4, mustard, 1.3, 12, false);
    s.pillar(shade, 0, -4.9, 0, 4.05, 0.5, CREAM, 4.05, 12, false);
    s.glow(() => s.ball(shade, 0, -3.8, 0, 1.7, '#fff3b0', 1.7, 9, 5));
  }, (object, t, gap) => {
    object.rotation.z = 0.2 - 0.38 * cue(gap) + 0.03 * sin(t);
  });
  // The courier has found the spotlight.
  const stage = k.ground(3, x < 0 ? x + 9 : x - 9);
  k.pillar(stage, 0, -0.6, 0, 3.5, 0.85, CREAM, 3.4, 16);
  k.glow(() => k.pillar(stage, 0, 0.26, 0, 3.1, 0.05, '#ffe9a0', 3.1, 16));
  k.moving(stage, (s, p) => pip(s, p, { y: 0.3, scale: 0.85 }), (object, t) => {
    object.position.y = 0.35 * abs(sin(t * 2.4));
  });
}

export function pencilMug(k: Kit, x: number) {
  const f = k.ground(0, x), teal = '#239b9a';
  k.pillar(f, 0, -1, 0, 4.1, 12, teal, 4.5, 14, false);
  k.pillar(f, 0, 2.4, 0, 4.24, 1, CREAM, 4.3, 14, false);
  k.pillar(f, 0, 7, 0, 4.42, 1, CREAM, 4.46, 14, false);
  k.pillar(f, 0, 10.6, 0, 4.75, 0.6, '#7fe0d6', 4.75, 14, false);
  k.pillar(f, 0, 9.4, 0, 4.4, 0.6, '#123c46', 4.4, 14);
  // A sleepy face, because the mug is on duty all night.
  for (const u of [-1.5, 1.5]) k.beam(f, [u - 0.6, 5.5, 4.4], [u + 0.6, 5.5, 4.4], 0.32, INK);
  limb(k, f, [[-0.8, 4.7, 4.45], [-0.3, 4.35, 4.5], [0.3, 4.35, 4.5], [0.8, 4.7, 4.45]], 0.25, 0.25, INK);
  const handle: Spot[] = [[4.2, 8.8, 0], [6.4, 8.6, 0], [7.4, 7, 0], [7.4, 4.6, 0], [6.2, 3, 0], [4, 2.8, 0]];
  limb(k, f, handle, 1.3, 1.1, '#1b8080');
  for (const [u, v, roll, tint] of [[-2, -1, 0.17, '#ff786a'], [2.1, -1.2, -0.2, '#ffcf4d'], [0.4, -2.4, -0.03, '#ff786a'], [1.4, 1.6, -0.1, '#335dc9']] as const)
    pencil(k, posed(f, [u, 4, v], { roll }), 12, 0.7, tint);
  k.moving(pivot(f, -1.2, 4, 1.4), (s, p) => pencil(s, posed(p, [0, 0, 0], { roll: 0.08 }), 13, 0.8, '#ffcf4d'), (object, t) => {
    object.position.y = -2.5 + 2.8 * cos(t * 0.8);
  });
}

export function windUpChick(k: Kit, x: number) {
  const f = k.ground(0, x);
  const hop = (t: number, gap: number) => {
    const c = cue(gap);
    return 2.2 * abs(sin(c * 2 * PI)) + 0.25 * abs(sin(t * 5));
  };
  const facing = -0.55;
  k.moving(f, (s, p) => {
    const b = posed(p, [0, 0, 0], { yaw: facing });
    s.ball(b, 0, 3.1, 0, 2.9, '#ffd54d', 2.6, 11, 7);
    s.ball(b, 0, 2.7, 0.7, 2.4, '#fff0ab', 2, 10, 6);
    s.ball(b, 0, 6.3, 0.7, 2, '#ffd54d', 1.9, 11, 7);
    for (const u of [-1, 1]) {
      eye(s, b, u * 0.95, 6.8, 2.2, 0.5);
      s.poly(b, CREAM, [[u * 2.7, 4.6, 0.9], [u * 4.3, 3.9, -0.6], [u * 3.7, 2.2, -0.9], [u * 2.6, 2.3, 0.6]]);
      s.beam(b, [u * 1.1, 0.9, 0.2], [u * 1.1, 0.2, 0.2], 0.4, '#f0842c');
      s.box(b, u * 1.1, 0, 0.7, 1.3, 0.35, 2, '#f0842c');
      s.pillar(b, u * 0.4, 7.9, 0.5, 0.25, 1, '#f1a632', 0.05, 5);
    }
    s.pillar(posed(b, [0, 6.1, 2.3], { pitch: PI / 2 }), 0, 0, 0, 0.85, 1.5, '#f0842c', 0.05, 4);
  }, (object, t, gap) => {
    object.position.y = hop(t, gap);
    object.rotation.z = 0.07 * sin(t * 5);
  });
  k.moving(pivot(f, 2.6, 3.6, -1.6), (s, p) => {
    const key = posed(p, [0, 0, 0], { yaw: facing + PI * 0.75 });
    s.beam(key, [0, 0, 0], [0, 0, 2.6], 0.45, '#b9762a');
    for (const u of [-1, 1])
      limb(s, key, Array.from({ length: 9 }, (_, i): Spot => [u * (1.2 - 1.1 * cos((i * PI) / 4)), 1.1 * sin((i * PI) / 4), 2.7]), 0.4, 0.4, BRASS);
  }, (object, t, gap) => {
    object.position.y = hop(t, gap);
    object.rotation.z = t * 1.4;
  });
}

export function bookStacks(k: Kit, x: number) {
  for (const side of [-1, 1]) {
    const f = k.ground(0, side * x);
    for (let i = 0; i < 3; i++) {
      const w = 13 - i * 0.9;
      book(k, posed(f, [0.6 * (i % 2), i * 3 - 0.6, 0], { yaw: (i - 1) * 0.16 * side }), w, 3, 9.5, BOOKS[(i + (side < 0 ? 0 : 3)) % 5], side < 0 ? BRASS : CREAM);
    }
  }
}

function paperPlane(s: Shapes, p: Frame) {
  s.poly(p, '#ffffff', [[4, 0, 0], [-3.4, 0.9, -3.2], [-3, 0, -0.35]]);
  s.poly(p, '#e6eefc', [[4, 0, 0], [-3.4, 0.9, 3.2], [-3, 0, 0.35]]);
  s.poly(p, '#9db7e8', [[4, 0, 0], [-3, 0, 0.35], [-3.2, -1.5, 0]]);
  s.poly(p, '#7f9ed8', [[4, 0, 0], [-3, 0, -0.35], [-3.2, -1.5, 0]]);
}
export function glidingPlane(k: Kit) {
  k.moving(k.road(0), (s, p) => paperPlane(s, p), (object, t) => {
    const way = (t / 11) % 1;
    object.position.set(-55 + 110 * way, 15 + 2.5 * sin(way * 9), 8 * sin(way * 5));
    object.rotation.set(0.5 * sin(way * 9), 0, 0.22 * cos(way * 9));
  });
}

export function abacus(k: Kit, x: number) {
  const f = k.ground(0, x), red = '#c7373b';
  for (const u of [-7, 7]) {
    k.box(f, u, -1.5, 0, 1.1, 17.5, 1.3, red);
    k.box(f, u, -0.4, 0, 1.8, 1, 4, '#8f2430');
    k.ball(f, u, 16.6, 0, 0.9, BRASS, 0.9, 8, 5);
  }
  for (const y of [1, 15]) k.box(f, 0, y, 0, 15, 1, 1.4, red);
  const rows = [3.2, 5.8, 8.4, 11, 13.4];
  for (const y of rows) k.beam(f, [-7, y, 0], [7, y, 0], 0.22, BRASS);
  const bead = (s: Shapes, p: Frame, u: number, y: number, tint: string) => s.ball(p, u, y, 0, 1.05, tint, 1.15, 8, 5);
  for (const [i, y] of rows.entries()) for (const u of [-5.7, 5.7]) bead(k, f, u, y, i % 2 ? '#42be96' : '#ffcf4d');
  for (let g = 0; g < 3; g++)
    k.moving(f, (s, p) => {
      for (const [i, y] of rows.entries()) if (i % 3 === g) for (const u of [-3.4, -1.2]) bead(s, p, u, y, g === 1 ? '#ff786a' : '#2fa884');
    }, (object, t) => {
      object.position.x = 2.3 + 2.3 * Math.tanh(3 * sin(t * 0.9 - g * 1.1));
    });
}

export function inkBottle(k: Kit, x: number) {
  const f = k.ground(0, x), navy = '#24367c';
  const b = posed(f, [4, 4.6, 0], { roll: 1.12 });
  k.pillar(b, 0, -3.6, 0, 4.2, 6.4, navy, 4.2, 8);
  k.pillar(b, 0, -2.2, 0, 4.3, 3.6, CREAM, 4.3, 8, false);
  k.pillar(b, 0, -1.1, 0, 4.38, 1.3, '#335dc9', 4.38, 8, false);
  k.pillar(b, 0, 2.8, 0, 4.2, 1.8, '#3850a8', 1.8, 8, false);
  k.pillar(b, 0, 4.6, 0, 1.8, 2.2, BRASS, 1.8, 8, false);
  k.pillar(b, 0, 6.6, 0, 2.15, 0.6, '#d98a2a', 2.15, 8, false);
  k.pillar(b, 0, 6.2, 0, 1.6, 0.4, '#1d86e0', 1.6, 8);
  k.box(f, 5, -1, 0, 5, 2.2, 5.5, '#f28a94');
  // The ink runs off towards the road in three pools.
  limb(k, f, [[-2, 7.2, 0], [-4.4, 6.6, 0], [-5.6, 4, 0], [-5.9, 0, 0]], 1.9, 1.3, '#1d86e0');
  for (const [along, u, r, tint] of [[0, 5.6, 3.1, '#1d86e0'], [5.6, 3.8, 2.6, '#2f9df0'], [10.5, 6, 2, '#55b9ff']] as const) {
    const pool = k.ground(along, Math.sign(x) * (abs(x) - u));
    k.pillar(pool, 0, -0.5, 0, r, 0.75, tint, r * 0.94, 12);
    k.pillar(pool, 0.4, 0.26, 0.3, r * 0.5, 0.03, '#8fd4ff', r * 0.5, 9);
  }
  k.moving(pivot(f, -5.8, 0, 0), (s, p) => {
    for (let i = 0; i < 6; i++) s.ball(p, 2 * cos(i * 1.05), 0, 2 * sin(i * 1.05), 0.4, '#8fd4ff', 0.55, 6, 4);
  }, (object, t) => {
    const beat = (t * 0.7) % 1;
    object.position.y = 0.2 + 9 * beat * (1 - beat);
    object.scale.set(0.4 + beat, 1, 0.4 + beat);
  });
}

/** One half of a curling paper wave that meets the other half above the road. */
function paperWave(s: Shapes, p: Frame, layers: number) {
  const tints = ['#2456a8', '#2f7fce', '#4aa9e6', '#86d3f5'];
  for (let i = 0; i < layers; i++) {
    const z = i * 1.6 - 2.4, out = i * 1.6, low = i * 1.7;
    // From the foot up the outer edge, over the crest, and back along the hollow.
    const outer: Spot[] = [[13 - out * 0.3, 0, z], [10.5 - out * 0.3, 7 - low * 0.5, z], [6 - out * 0.2, 13 - low, z], [-1, 17.2 - low, z], [-7 + out, 17.6 - low, z], [-10.6 + out, 15 - low, z]];
    const inner: Spot[] = [[0.4, 0, z], [1.6, 4 - low * 0.2, z], [0.8, 8.4 - low * 0.6, z], [-2.4, 12 - low * 0.9, z], [-6 + out, 14 - low, z], [-10.6 + out, 15 - low, z]];
    for (let j = 1; j < outer.length; j++) {
      s.poly(p, tints[i], [outer[j - 1], outer[j], inner[j], inner[j - 1]], 1 - (j % 2) * 0.05);
      s.beam(p, inner[j - 1], inner[j], 0.4, CREAM);
      s.beam(p, outer[j - 1], outer[j], 0.22, '#ffffff');
    }
    s.ball(p, -10.4 + out, 14.6 - low, z, 0.75, '#ffffff', 0.75, 7, 4);
    s.ball(p, -8.4 + out, 14 - low, z, 0.5, '#ffffff', 0.5, 7, 4);
  }
}

/** Wow A: a book stands open across the road, and its paper sea rises when the rider comes. */
export function popUpBook(k: Kit) {
  const road = k.road(0), z = -4;
  for (const side of [-1, 1]) {
    const p = (x: number, y: number, back = 0): Spot => [side * x, y, z - back];
    // The cover, then three layers of pages, each a little smaller and nearer.
    k.poly(road, '#303774', [p(10, -4), p(20.5, -4, 3), p(20.5, 20.5, 3), p(10, 21)]);
    k.poly(road, BRASS, [p(19.6, -4, 2.6), p(20.5, -4, 2.9), p(20.5, 20.5, 2.9), p(19.6, 20.55, 2.6)]);
    for (const [i, tint] of ['#e4b578', CREAM, '#fffaf0'].entries()) {
      const near = -0.5 * (i + 1), out = 19.2 - i * 0.5, top = 19.8 - i * 0.7;
      k.poly(road, tint, [p(10, -4, near), p(out, -4, 2.6 + near), p(out, top, 2.6 + near), p(10, top + 0.3, near)]);
      k.poly(road, tint, [p(10, 12 + i * 0.4, near), p(10, top + 0.3, near), [0, top - 0.8, z - near], [0, 13.4 + i * 0.4, z - near]]);
    }
    if (side < 0) {
      for (let i = 0; i < 4; i++) k.beam(road, p(11.4, 8.6 - i * 1.7, -1.5), p(i === 3 ? 14.5 : 17.4, 8.6 - i * 1.7, 0.2), 0.36, '#5b86d6');
      k.poly(road, '#ff395d', [p(16.4, 21, -0.6), p(17.8, 21, -0.4), p(17.8, 11.5, -0.4), p(17.1, 12.6, -0.5), p(16.4, 11.5, -0.6)]);
    } else {
      const whale: Array<[number, number]> = [[11, 5], [11.6, 7.4], [13.6, 8.4], [15.6, 7.2], [17, 6.4], [18.2, 8], [18.4, 5.4], [16.6, 4.6], [13.4, 3.6]];
      k.poly(road, '#287cb6', whale.map(([x, y]) => p(x, y, -2 + (x - 10) * 0.27)));
      k.ball(road, 12.2, 5.8, z + 1.7, 0.32, INK, 0.32, 7, 4);
      k.ball(road, 17, 6.2, z + 0.5, 0.35, BRASS, 0.35, 7, 4);
    }
    // Seen from behind, the page is already full of kelp.
    for (const u of [12, 14.4, 17]) limb(k, road, [p(u, -3, 3.6), p(u + 0.8, 4, 3.6), p(u - 0.5, 9, 3.6), p(u + 0.5, 14, 3.6)], 1, 0.2, '#37bda0');
    k.moving(pivot(road, side * 10.6, -0.5, 2), (s, p) => {
      paperWave(s, (u, v, w) => p(u * side, v, w), 4);
    }, (object, t, gap) => {
      const open = cue(gap, 130, 60);
      object.rotation.z = -side * (1.25 * (1 - open) + 0.018 * sin(t * 1.3));
    });
  }
  k.moving(pivot(road, 0, 18.4, 1), (s, p) => {
    s.poly(p, '#ffffff', [[-5.4, 1.6, 0], [5.4, 1.6, 0], [3, -1.6, 0.9], [-3, -1.6, 0.9]]);
    s.poly(p, '#cfdcf5', [[-5.4, 1.6, 0], [0, 1.2, 1.6], [5.4, 1.6, 0], [3, -1.6, 0.9], [-3, -1.6, 0.9]]);
    s.poly(p, '#f6f9ff', [[-2.7, 1.3, 0.2], [0, 6, 0], [0, 1.3, 1]]);
    s.poly(p, '#b9cbee', [[2.7, 1.3, 0.2], [0, 6, 0], [0, 1.3, 1]]);
    s.beam(p, [0, 5.8, 0], [0, 7.8, 0], 0.16, INK);
    s.poly(p, '#ff395d', [[0, 7.8, 0], [2.2, 7.1, 0], [0, 6.4, 0]]);
    pip(s, p, { x: -2.8, y: 1.3, z: 1.6, scale: 0.62, carrying: false });
    letter(s, p, 2.6, 1.5, 1.8, 0.8);
  }, (object, t, gap) => {
    const open = cue(gap, 135, 85);
    object.scale.setScalar(0.02 + 0.98 * open);
    object.position.y = 0.5 * sin(t * 1.5);
    object.rotation.z = 0.12 * sin(t * 1.2);
  });
}

function foldedFish(s: Shapes, p: Frame, tint: string, fan: string) {
  // It swims towards the road, which is -x.
  const nose: Spot = [-6, 0, 0], top: Spot = [-0.6, 3.2, 0], bottom: Spot = [-0.6, -2.8, 0], tail: Spot = [3.4, 0, 0];
  for (const v of [-1, 1]) {
    const cheek: Spot = [-1.4, 0.3, 1.5 * v];
    s.poly(p, tint, [nose, top, cheek], 1);
    s.poly(p, tint, [nose, bottom, cheek], 0.78);
    s.poly(p, tint, [top, tail, cheek], 0.88);
    s.poly(p, tint, [bottom, tail, cheek], 0.68);
    s.poly(p, '#ffffff', [[-1, 0, 1.4 * v], [1.4, -1.7, 2.4 * v], [1, 0.5, 1.5 * v]]);
    s.ball(p, -3.4, 0.7, 0.75 * v, 0.55, '#ffffff', 0.55, 8, 5);
    s.ball(p, -3.5, 0.7, 1.1 * v, 0.3, INK, 0.3, 7, 4);
  }
  for (const [i, y] of [3.2, 1.3, -1.3, -3.2].entries()) if (i) s.poly(p, i % 2 ? fan : '#7fb0f5', [tail, [6.4, [3.2, 1.3, -1.3, -3.2][i - 1], 0.4 * (i % 2)], [6.4, y, 0]]);
  s.poly(p, '#ffffff', [top, [1.8, 4.6, 0], [1.6, 1.4, 0]]);
}
export function wireFish(k: Kit, x: number) {
  const f = k.ground(0, x), rising = x > 0;
  k.pillar(f, 0, -0.6, 0, 2.2, 1, CREAM, 2, 10);
  k.beam(f, [0, 0, 0], [0, rising ? 5.4 : 6, 0], 0.2, '#5aa3e0');
  k.moving(pivot(f, 0, 8, 0), (s, p) => foldedFish(s, p, rising ? '#ffb347' : '#ff8a70', '#2b55c4'), (object, t, gap) => {
    object.position.y = 0.6 * sin(t * 1.57) + (rising ? 6 * cue(gap) : 0);
    object.rotation.y = 0.28 * sin(t * (rising ? 3 : 1.4));
    object.rotation.z = rising ? -0.3 * cue(gap) : 0;
  });
}

/** Small things left on the desk, one cluster for each stretch of road side. */
export function stationery(k: Kit, x: number, scale = 1) {
  const f = cluster(k, x, scale), tints = ['#ff786a', '#ffcf4d', '#335dc9', '#42be96'];
  const pick = () => tints[Math.floor(k.random() * tints.length)];
  const kind = Math.floor(k.random() * 7), turn = k.random();
  if (kind < 2) {
    for (const u of [-1.6, 1.5]) pencil(k, posed(f, [u, -0.7, k.random() * 2], { roll: (k.random() - 0.5) * 0.5, pitch: (k.random() - 0.5) * 0.4 }), 2 + k.random() * 2.4, 0.55 + k.random() * 0.25, pick());
  } else if (kind === 2) {
    for (const [i, tint] of [CREAM, '#ffe08a', '#bfe8ff'].entries()) k.box(posed(f, [i * 0.5 - 0.5, i * 0.3, i * 0.4], { yaw: i * 0.4 + turn }), 0, -0.6, 0, 4.4, 0.85, 4.4, tint);
    k.beam(f, [0, 0.8, 0.4], [0.3, 2.2, 0.4], 0.2, '#c9ced6');
    k.ball(f, 0.35, 2.7, 0.4, 0.95, '#ff6f61', 0.75, 9, 5);
  } else if (kind === 3) {
    k.box(posed(f, [0, 0, 0], { yaw: turn }), 0, -0.4, 0, 3.6, 2.2, 2.4, pick());
    k.box(posed(f, [0, 0, 0], { yaw: turn }), 0.6, -0.4, 0, 1.4, 2.25, 2.5, CREAM);
    limb(k, posed(f, [2.8, 0, 1], { yaw: turn, roll: 0.3 }), [[0, 0, 0], [0, 3.6, 0], [1, 3.6, 0], [1, 0.6, 0], [0.4, 0.6, 0], [0.4, 2.8, 0]], 0.24, 0.24, '#7d8cae');
  } else if (kind === 4) {
    const roll = posed(f, [0, 1.6, 0], { yaw: 0.6 - turn });
    disc(k, roll, [0, 0, 0], 1.9, 1.5, pick(), 16);
    disc(k, roll, [0, 0, -0.05], 1.1, 1.65, CREAM);
    disc(k, roll, [0, 0, 0.02], 0.8, 1.65, '#966054');
  } else if (kind === 5) {
    // A paper crane that nobody has finished admiring.
    const crane = posed(f, [0, 1.2, 0], { yaw: turn - 0.4 }), tint = pick();
    k.poly(crane, tint, [[-1.2, 0, 0], [1.2, 0, 0], [0, -1.5, 0.7]]);
    k.poly(crane, tint, [[-0.9, 0, 0.1], [-3, 2.8, 0], [-0.2, -0.6, 0.2]], 0.85);
    k.poly(crane, tint, [[-3, 2.8, 0], [-3.9, 2.1, 0], [-2.6, 2.1, 0]]);
    k.poly(crane, CREAM, [[-0.9, 0, 0.1], [0.9, 0, 0.1], [0.5, 3.2, 1.8]]);
    k.poly(crane, tint, [[0.7, 0, 0], [3.2, 2.6, -0.2], [0.2, -0.8, 0.2]], 0.92);
  } else {
    for (const [i, h] of [3.4, 2.4, 1.5].entries()) book(k, posed(f, [i * 0.3, [0, 0.9, 1.8][i] - 0.3, 0], { yaw: turn - 0.5 + i * 0.35 }), h + 1.6, 0.9, h + 0.4, BOOKS[(i + Math.floor(turn * 5)) % 5]);
  }
}

/** Shelves of books far off, where another world would have mountains. */
export function farBooks(k: Kit, x: number) {
  let along = -34;
  while (along < 34) {
    const w = 6 + k.random() * 6, h = 16 + k.random() * 16, tint = BOOKS[Math.floor(k.random() * 5)];
    const f = posed(k.ground(-along, x), [0, -4, 0], { yaw: -0.5, roll: k.random() < 0.25 ? 0.14 : 0 });
    k.box(f, 0, 0, 0, 12, h, w, tint);
    k.box(f, 0, h - 0.4, 0, 11, 0.8, w * 0.8, CREAM);
    for (const y of [0.2, 0.8]) k.box(f, 0, h * y, 0, 12.3, h * 0.05, w + 0.3, y > 0.5 ? BRASS : CREAM);
    k.box(f, 0, h * 0.45, 0, 12.3, h * 0.2, w * 0.6, CREAM, 0.9);
    along += w + 1.5;
  }
}
