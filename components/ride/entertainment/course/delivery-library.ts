import type { Frame, Kit, Shapes } from './kit';
import { pip } from './delivery-pip';
import { BRASS, CREAM, INK, body, book, cluster, cue, disc, dome, eye, limb, pivot, posed, type Ring, type Spot } from './delivery-land-and-sea-tools';

const { sin, cos, PI } = Math;
const BOOKS = ['#e95147', '#ffb829', '#57dbbb', '#9275ff', '#ff80b3', '#3f8fd8'];
const TO_ROAD = -PI / 2;

function shell(s: Shapes, p: Frame, up: number) {
  // Ribs spread from the hinge at the back towards the rider.
  const rib = (i: number, r: number, h: number): Spot => {
    const angle = -1.35 + (i * 2.7) / 10;
    return [r * sin(angle), up * h, r * cos(angle)];
  };
  for (let i = 0; i < 10; i++) {
    const tint = i % 2 ? '#ffad92' : '#ffc9ae';
    s.poly(p, tint, [[0, 0, 0], rib(i, 5, 1.9), rib(i + 1, 5, 1.9)]);
    s.poly(p, tint, [rib(i, 5, 1.9), rib(i + 1, 5, 1.9), rib(i + 1, 8, 0.5), rib(i + 0.5, 8.7, 0.2), rib(i, 8, 0.5)], 0.94);
    s.beam(p, rib(i, 8, 0.5), rib(i + 0.5, 8.7, 0.2), 0.4, '#7e3b6d');
    s.beam(p, rib(i + 0.5, 8.7, 0.2), rib(i + 1, 8, 0.5), 0.4, '#7e3b6d');
  }
}
export function clam(k: Kit, x: number) {
  const f = k.ground(0, x);
  const hinge = pivot(f, 0, 2, -4.5);
  shell(k, hinge, -1);
  k.ball(hinge, 0, 0, 0, 1.3, '#7e3b6d', 1, 8, 5);
  k.moving(hinge, (s, p) => shell(s, p, 1), (object, t, gap) => {
    object.rotation.x = -0.35 - 0.75 * cue(gap) - 0.05 * sin(t * 1.5);
  });
  k.moving(pivot(f, 0, 2.6, 0), (s, p) => {
    s.ball(p, 0, 0, 0, 1.7, '#fff6f2', 1.7, 12, 8);
    s.ball(p, 0.5, 0.6, 1.15, 0.45, '#ffffff', 0.45, 7, 4);
  }, (object, t, gap) => {
    object.position.y = 3.2 * cue(gap) + 0.25 * sin(t * 2);
  });
}

export function submarine(k: Kit, x: number) {
  const f = k.afloat(0, x), yellow = '#ffb829';
  const bob = (t: number) => 0.45 * sin(t * 1.3);
  k.moving(f, (s, p) => {
    const hull = posed(p, [0, 0.9, 0], { yaw: TO_ROAD });
    body(s, hull, [[-7.6, 0.2, 0.3, 0.4], [-6.6, 0, 1.7, 1.8], [-3.5, 0, 3, 3.1], [2.5, 0, 3.2, 3.3], [5.6, 0, 2.5, 2.6], [7.2, 0, 1.2, 1.3], [7.6, 0, 0.1, 0.1]], yellow, '#d98a1e', 14);
    s.pillar(p, 0.6, 3.6, 0, 1.9, 3, yellow, 1.7, 10, false);
    s.pillar(p, 0.6, 6.3, 0, 2, 0.5, CREAM, 2, 10, false);
    limb(s, p, [[2.2, 5, 0], [2.2, 9.2, 0], [0.9, 9.2, 0]], 0.45, 0.45, '#c97f1e');
    disc(s, p, [0.9, 9.2, 0], 0.5, 0.5, '#335dc9', 8);
    for (const u of [-4, -0.8, 2.4]) {
      disc(s, p, [u, 1.8, 2.7], 1.05, 0.7, CREAM);
      s.glow(() => disc(s, p, [u, 1.8, 2.85], 0.75, 0.65, '#4cc3ff'));
    }
    s.poly(p, '#e95147', [[5, 3, 0], [8, 5.2, 0], [8.2, 1, 0], [6, 0.8, 0]]);
    pip(s, p, { x: 0.6, y: 5.6, z: 0, scale: 0.85 });
  }, (object, t) => {
    object.position.y = bob(t);
    object.rotation.z = 0.04 * sin(t);
  });
  k.moving(pivot(f, 8.3, 0.9, 0), (s, p) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      s.poly(p, '#e95147', [[0, 0, 0], [0.3, 2 * cos(a - 0.3), 2 * sin(a - 0.3)], [-0.3, 2 * cos(a + 0.3), 2 * sin(a + 0.3)]]);
    }
  }, (object, t) => {
    object.position.y = bob(t);
    object.rotation.x = t * 3;
  });
}

function jellyfish(s: Shapes, p: Frame, r: number, tint: string, inside: string) {
  dome(s, p, 0, 0, 0, r, r * 1.1, tint);
  s.glow(() => {
    s.pillar(p, 0, -0.35, 0, r * 1.05, 0.45, '#8dffdc', r * 1.05, 12, false);
    s.ball(p, 0, r * 0.25, 0, r * 0.45, inside, r * 0.4, 8, 4);
  });
  for (const u of [-0.32, 0.32]) eye(s, p, u * r, r * 0.42, r * 0.83, r * 0.15);
  for (let i = 0; i < 7; i++) {
    const a = (i * 2 * PI) / 7, u = r * 0.7 * cos(a), w = r * 0.7 * sin(a), long = r * (1.3 + 0.35 * (i % 3));
    limb(s, p, [[u, 0, w], [u + 0.5, -long * 0.35, w], [u - 0.4, -long * 0.7, w + 0.3], [u + 0.3, -long, w]], 0.42, 0.12, i % 2 ? tint : '#ffd3ea');
  }
}
export function jellies(k: Kit) {
  const pink = '#ff80b3', violet = '#9275ff';
  const groups = [
    [[-17, 12, 6, 4, pink], [-22, 19, -9, 3, violet]],
    [[16.5, 14.5, -4, 4.4, violet]],
    [[18, 10.5, 12, 2.7, pink], [27, 19, -14, 3.6, pink]],
  ] as const;
  for (const [g, group] of groups.entries())
    k.moving(k.road(0), (s, p) => {
      for (const [x, y, z, r, tint] of group) jellyfish(s, posed(p, [x, y, z], { roll: 0.1 * Math.sign(x) }), r, tint, tint === pink ? '#fff0b0' : '#ffb0f0');
    }, (object, t) => {
      const beat = sin(t * 1.5 + g * 2.1);
      object.position.y = 1.1 * beat;
      object.scale.y = 1 + 0.05 * cos(t * 1.5 + g * 2.1);
    });
}

function whaleBody(s: Shapes, p: Frame, cabin: boolean) {
  // The head is on the right, so the whale is seen from its side.
  const f = posed(p, [0, 0, 0], { yaw: PI / 2 });
  const rings: Ring[] = [[-27, 2.4, 0.5, 0.5], [-21, 1.6, 1.3, 1.3], [-14, 0.8, 3.2, 3], [-7, 0.2, 5.4, 5.4], [2, 0, 6.5, 7], [10, 0, 6.3, 6.8], [16, 0.2, 5, 5.4], [20, 0.4, 2.9, 3.3], [21.6, 0.4, 0.3, 0.5]];
  body(s, f, rings, '#2f5fae', '#85dcdd', 16);
  // Pale throat with grooves.
  for (let i = 0; i < 6; i++) s.beam(p, [7 + i * 1.9, -3.7 - 0.12 * i, 5.4 - i * 0.18], [8 + i * 1.7, -5.6 + 0.12 * i, 3.6], 0.3, '#303774');
  limb(s, p, [[9.5, -1.7, 6.3], [13, -2.4, 5.9], [16.5, -1.8, 4.9], [19, -0.4, 3.6]], 0.4, 0.3, INK);
  eye(s, p, 12.6, 1, 5.7, 1.15);
  s.beam(p, [11.4, 2.6, 6], [13.8, 2.9, 5.8], 0.3, '#25488b');
  const flukes: Array<[number, number, number]> = [[-25, 2.4, 0], [-29, 5.6, 5.4], [-33.5, 6.6, 6.5], [-30.5, 3.4, 1.4], [-29.5, 3, 0], [-30.5, 3.4, -1.4], [-33.5, 6.6, -6.5], [-29, 5.6, -5.4]];
  s.poly(p, '#25488b', flukes);
  s.poly(p, '#85dcdd', [[-29.6, 5.4, 5.6], [-33.5, 6.6, 6.7], [-31, 4, 2.4]]);
  s.poly(p, '#25488b', [[8, -3.2, 5.6], [2.5, -4, 6], [-3.6, -6.8, 11], [-0.5, -6.6, 11.4]]);
  s.beam(p, [2.5, -4, 6.1], [-3.6, -6.8, 11.1], 0.35, CREAM);
  if (!cabin) return;
  // The reading room behind its window front.
  s.box(p, -1.5, -1.6, 6, 16, 5.4, 1.9, '#16244e');
  s.box(p, -1.5, 3.7, 6.2, 17, 0.6, 2.4, BRASS);
  s.box(p, -1.5, -2, 6.2, 17, 0.6, 2.4, BRASS);
  for (let i = 0; i < 6; i++) {
    const u = -8.2 + i * 2.7;
    s.glow(() => s.box(p, u, -1, 7, 2.1, 4.3, 0.15, i % 2 ? '#ffc65a' : '#ffdc85'));
    if (i % 3 === 1) {
      s.box(p, u, 0.6, 7.15, 1.7, 0.25, 0.25, INK);
      s.box(p, u, -1, 7.15, 1.6, 1.4, 0.3, '#e95147');
    } else for (const y of [-0.9, 0.7, 2.2]) for (let b = 0; b < 4; b++) s.box(p, u - 0.72 + b * 0.48, y, 7.15, 0.34, 0.8 + 0.25 * ((b + i) % 3), 0.2, BOOKS[(b + i + Math.round(y)) % 6 < 0 ? 0 : (b + i + Math.round(Math.abs(y))) % 6]);
  }
  s.pillar(posed(p, [-4, 6, 0], { roll: 0.18 }), 0, 0, 0, 0.9, 4, '#d8434e', 0.9, 6);
  s.box(posed(p, [-4, 6, 0], { roll: 0.18 }), 0, 3.6, 0, 2.4, 0.6, 2.4, CREAM);
  for (const u of [-1, 0, 1]) limb(s, p, [[9, 6.4, u], [9 + u * 1.4, 9.4, u], [9 + u * 3.6, 9.6, u], [9 + u * 4.4, 8, u]], 0.75, 0.3, '#e8ffff');
}
/** Wow B: the travelling library swims across, above the road. */
export function libraryWhale(k: Kit) {
  const across = (gap: number) => -13 + 27 * cue(gap, 115, 12);
  const f = k.road(0);
  k.moving(pivot(f, 0, 17.8, 0), (s, p) => whaleBody(s, p, true), (object, t, gap) => {
    object.position.set(across(gap), 0.8 * sin(t * 0.9), 0);
    object.rotation.y = 0.05 * sin(t * 0.7);
  });
  k.moving(pivot(f, 0, 30, -14), (s, p) => whaleBody(s, posed(p, [0, 0, 0], { scale: 0.42 }), false), (object, t, gap) => {
    object.position.set(across(gap + 25) - 10, sin(t * 1.4), 0);
    object.rotation.z = 0.08 * cos(t * 1.4);
  });
  k.moving(pivot(f, 0, 10.6, 11), (s, p) => {
    for (const [x, y, z] of [[9, 0, 0], [4, 1, 1.5], [-0.5, 0.2, -0.5]] as const) smallFish(s, posed(p, [x, y, z], { yaw: PI }), '#ff8a3c');
  }, (object, t, gap) => {
    object.position.set(across(gap), 0.4 * sin(t * 2), 0);
  });
  const post = k.ground(0, 16);
  k.pillar(post, 0, -1, 0, 1.7, 1.7, '#d8574c', 1.4, 8);
  limb(k, post, [[0, 0, 0], [0.5, 2.6, 0], [-0.4, 4.6, 0]], 0.9, 0.5, '#ff786a');
  k.pillar(post, -0.4, 4.4, 0, 0.6, 1.8, '#ff786a', 2, 8, false);
  k.glow(() => k.pillar(post, -0.4, 6, 0, 1.75, 0.1, '#fff0b0', 1.75, 8));
}

/** Swims towards -x. */
function smallFish(s: Shapes, p: Frame, tint: string) {
  for (const v of [-0.45, 0.45]) {
    s.poly(p, tint, [[-1.6, 0, 0], [0, 0.95, 0], [0.9, 0, 0], [0, 0, v]]);
    s.poly(p, tint, [[-1.6, 0, 0], [0, -0.9, 0], [0.9, 0, 0], [0, 0, v]], 0.8);
    s.ball(p, -0.85, 0.15, v * 0.5, 0.17, INK, 0.17, 6, 3);
  }
  s.poly(p, CREAM, [[0.7, 0, 0], [1.8, 0.9, 0], [1.4, 0, 0], [1.8, -0.9, 0]]);
}

export function divingHelmet(k: Kit, x: number) {
  const f = k.ground(0, x), rust = '#d56b43';
  k.pillar(f, 0, -1.5, 0, 7.4, 2.6, '#8f4030', 7, 14);
  k.pillar(f, 0, 1.1, 0, 6.6, 1.4, BRASS, 5.2, 14);
  k.ball(f, 0, 8, 0, 6.6, rust, 6.8, 14, 9);
  for (let i = 0; i < 8; i++) k.ball(f, 6.4 * cos((i * PI) / 4), 1.7, 6.4 * sin((i * PI) / 4), 0.55, '#ffdc85', 0.55, 6, 3);
  k.pillar(f, 0, 14.4, 0, 1.6, 1.4, BRASS, 1.2, 10);
  const face = pivot(f, 0, 8.2, 0);
  const front = posed(face, [0, 0, 0], { yaw: -0.3 });
  disc(k, front, [0, 0, 5], 4.6, 1.5, BRASS, 16);
  disc(k, front, [0, 0, 5.2], 3.9, 1.5, '#102a44', 16);
  for (const u of [-1.6, 1.6]) k.beam(front, [u, -3.9, 9], [u, 3.9, 9], 0.32, BRASS);
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2;
    disc(k, front, [4.2 * cos(a), 4.2 * sin(a), 6.2], 0.6, 0.6, '#ffdc85', 6);
  }
  k.moving(face, (s, p) => {
    const q = posed(p, [0, 0, 0], { yaw: -0.3 });
    for (const u of [-1.35, 1.35]) eye(s, q, u, 0.3, 6.7, 1.2);
  }, (object, t, gap) => {
    object.position.x = 0.7 - 1.7 * cue(gap, 70, 12) + 0.12 * sin(t * 0.8);
    object.scale.y = (t % 4.3) < 0.16 ? 0.1 : 1;
  });
  // The air hose trails off up the hill.
  limb(k, f, [[5.4, 10, -2], [9, 9, -3], [12, 11.5, -5], [17, 10, -7]], 1.1, 0.9, '#7e3b6d');
}

export function wreckedShelf(k: Kit, x: number) {
  const f = k.afloat(0, x), oak = '#794452';
  const shelf = posed(f, [0, -2.5, 0], { yaw: -0.35, roll: -0.09, pitch: -0.05 });
  for (const u of [-11.5, 0, 11.5]) k.box(shelf, u, 0, 0, 0.9, 14, 3.6, oak);
  for (const y of [0.4, 4.4, 8.6, 13.2]) k.box(shelf, 0, y, 0, 24.5, 0.8, 3.9, y > 13 ? '#a9685f' : oak);
  k.box(shelf, 0, 0.4, -1.7, 24, 13, 0.3, '#4c2c40');
  for (const y of [5.2, 9.4])
    for (let u = -10.6; u < 10.6;) {
      const w = 0.7 + k.random() * 0.9, h = 2 + k.random() * 1.6;
      if (k.random() < 0.86 && Math.abs(u) > 0.8) k.box(posed(shelf, [u + w / 2, y, 0.3], { roll: k.random() < 0.2 ? 0.2 : 0 }), 0, 0, 0, w * 0.92, h, 2.6, BOOKS[Math.floor(k.random() * 6)]);
      u += w;
    }
  k.moving(pivot(f, 0, 9.5, 5), (s, p) => {
    for (let i = 0; i < 6; i++) smallFish(s, posed(p, [(i % 3) * 3.4 - 3 + (i > 2 ? 1.5 : 0), i > 2 ? 2 : 0, (i % 2) * 1.4], { scale: 1.25 }), i % 2 ? '#ffa23c' : '#ff7a2e');
  }, (object, t) => {
    object.position.set(-3 + 7 * cos(t * 0.5), sin(t * 1.1), 2.5 * sin(t * 0.5));
    object.rotation.y = -0.4 * sin(t * 0.5);
    object.scale.x = Math.tanh(6 * sin(t * 0.5)) || 0.01;
  });
}

export function octopus(k: Kit, x: number) {
  const f = k.ground(0, x), mint = '#ff7f6e', pale = '#ffd2a8';
  k.ball(f, 0.4, 8.2, -0.6, 4, mint, 4.4, 12, 8);
  k.ball(f, 0, 4.4, 0, 3.3, mint, 2.6, 12, 6);
  for (const u of [-1.4, 1.4]) eye(k, f, u, 5.8, 2.9, 0.95);
  limb(k, f, [[-1, 3.7, 3.1], [0, 3.3, 3.3], [1, 3.7, 3.1]], 0.3, 0.3, INK);
  for (const [u, y, w] of [[-1.6, 10.6, 2], [1.5, 11, 1.6], [0.2, 9.2, 3.1]] as const) k.ball(f, u, y, w, 0.75, pale, 0.65, 7, 4);
  // Reading glasses.
  for (const u of [-1.4, 1.4]) limb(k, f, Array.from({ length: 9 }, (_, i): Spot => [u + 1.2 * cos((i * PI) / 4), 5.8 + 1.2 * sin((i * PI) / 4), 3.9]), 0.2, 0.2, BRASS);
  for (const [i, angle] of [0.2, 1.1, 1.9, 2.8, 4, 5.3].entries()) {
    const c = cos(angle), s = sin(angle), long = 1 - 0.18 * Math.max(0, -c);
    limb(k, f, [[c * 2, 3, s * 2], [c * 4.2 * long, 1.4, s * 4], [c * 5.8 * long, 0.4, s * 5.6], [c * 7 * long, 0.9 + 0.3 * (i % 2), s * 6.6], [c * 7 * long, 2.2, s * 7.4]], 1.7, 0.4, i % 2 ? '#e8606a' : mint);
  }
  for (const side of [-1, 1])
    k.moving(pivot(f, side * 2.4, 4, 1.2), (s, p) => {
      limb(s, p, [[0, 0, 0], [side * 2.4, 0.4, 1], [side * 3.6, 2.4, 1.4], [side * 3.4, 4.6, 1.5]], 1.5, 0.6, mint);
      const pages = posed(p, [side * 3.4, 4.8, 1.8], { pitch: -0.25 });
      for (const v of [-1, 1]) {
        s.poly(pages, BOOKS[side < 0 ? 0 : 3], [[0, 0, 0], [v * 2.5, 0.6, 0.6], [v * 2.5, 3.8, 0.6], [0, 3.2, 0]]);
        s.poly(pages, CREAM, [[0, 0.2, 0.2], [v * 2.2, 0.75, 0.75], [v * 2.2, 3.6, 0.75], [0, 3, 0.2]]);
        for (const y of [1.2, 1.8, 2.4]) s.beam(pages, [v * 0.4, y + 0.1, 0.38], [v * 1.8, y + 0.4, 0.75], 0.13, '#8a93b8');
      }
    }, (object, t, gap) => {
      object.rotation.z = side * (-0.35 + 0.6 * cue(gap) + 0.1 * sin(t * 2.6));
    });
}

export function ribArches(k: Kit) {
  const ivory = '#ffe2b0';
  for (let a = 0; a < 3; a++) {
    const along = 12 - a * 12, f = k.road(along);
    const spot = (i: number): Spot => {
      const t = (i / 5) * (PI / 2);
      return [14.5 * cos(t) ** 0.8, -3 + 19.5 * sin(t), 0];
    };
    for (const side of [-1, 1]) {
      const at = (i: number): Spot => [spot(i)[0] * side, spot(i)[1], 0];
      for (let i = 0; i < 5; i++) k.beam(f, at(i), at(i + 1), 2 - i * 0.24, i % 2 ? '#f5d29a' : ivory, 1.76 - i * 0.24);
      const foot = k.ground(-along, side * 14.5);
      k.ball(foot, 0, 0.2, 0, 2.1, '#e9c58c', 1.5, 8, 5);
      for (const i of [2, 3]) {
        const [u, y] = at(i);
        const tint = a === 2 ? '#6fbf4a' : '#1f9c86';
        if (a !== 1) limb(k, f, [[u, y, 0], [u + 0.5, y - 1, 0.4], [u - 0.2, y - 2, 0.2]], 0.7, 0.2, tint);
        if (a === 2) for (const v of [-1, 1]) k.poly(f, '#a3ca47', [[u, y, v], [u + 1.3, y + 1.3, v], [u + 0.2, y + 2.2, v]]);
      }
    }
    k.ball(f, 0, 16.5, 0, 1.3, ivory, 1.1, 8, 5);
  }
}

/** Corals, tube sponges, kelp and lost books between the landmarks. */
export function reef(k: Kit, x: number, scale = 1) {
  const f = cluster(k, x, scale), kind = Math.floor(k.random() * 5);
  const salmon = ['#ff786a', '#ffb06a', '#ff80b3'][Math.floor(k.random() * 3)];
  if (kind < 2) {
    const h = 2.8 + k.random() * 2.6, lean = (k.random() - 0.5) * 1.4;
    limb(k, f, [[0, -0.8, 0], [lean * 0.4, h * 0.5, 0], [lean, h, 0]], 0.95, 0.35, salmon);
    for (const [v, u] of [[-1, 0.35], [1, 0.5], [-1, 0.68]] as const) {
      const from: Spot = [lean * u, h * u, 0];
      limb(k, f, [from, [from[0] + v * h * 0.32, h * (u + 0.12), 0.3], [from[0] + v * h * 0.38, h * (u + 0.42), 0.3]], 0.6, 0.28, salmon);
      k.ball(f, from[0] + v * h * 0.38, h * (u + 0.44), 0.3, 0.34, '#ffe0c8', 0.34, 6, 3);
    }
  } else if (kind === 2) {
    // A fan coral with its veins.
    const at = (i: number, r: number): Spot => [r * sin(-1.2 + i * 0.3), 0.4 + r * cos(-1.2 + i * 0.3), 0.3 * (i % 2)];
    for (let i = 0; i < 8; i++) k.poly(f, i % 2 ? '#b565d8' : '#cf86ea', [[0, -0.4, 0], at(i, 3.6 + (i % 3) * 0.4), at(i + 1, 3.6 + ((i + 1) % 3) * 0.4)]);
    for (let i = 0; i < 9; i += 2) k.beam(f, [0, -0.4, 0.2], at(i, 3.9), 0.28, '#7e3b9d', 0.12);
  } else if (kind === 3) {
    k.ball(f, 0, 0.5, 0, 1.9, '#ffc45e', 1.5, 9, 5);
    k.ball(f, 2.3, 0.2, 0.8, 1.2, '#ff80b3', 1, 8, 5);
    // A starfish has settled on the round coral.
    const star = posed(f, [0, 1.4, 1.2], { pitch: 0.75 });
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * PI) / 5;
      k.poly(star, '#ff5f57', [[0.45 * cos(a - 0.63), 0.45 * sin(a - 0.63), 0.45], [1.5 * cos(a), 1.5 * sin(a), 0.2], [0.45 * cos(a + 0.63), 0.45 * sin(a + 0.63), 0.45], [0, 0, 0.65]]);
    }
  } else {
    for (let i = 0; i < 2; i++) book(k, posed(f, [i * 0.5, i * 1.1 - 0.4, 0], { yaw: k.random() - 0.5, roll: 0.1 - i * 0.16 }), 4.2, 1.1, 3.2, BOOKS[Math.floor(k.random() * 6)]);
    k.poly(f, CREAM, [[-3.6, 0.2, 1.5], [-2.2, 1.2, 1.3], [-0.9, 0.5, 2.2], [-2.3, -0.2, 2.6]]);
  }
  for (let i = 0; i < 3; i++) {
    const u = 2.8 + i * 1.1, tall = 1.2 + k.random() * 2.4, w = (k.random() - 0.5) * 3;
    k.pillar(f, u, -0.8, w, 0.5, tall + 0.8, '#b59be8', 0.72, 7, false);
    k.pillar(f, u, tall - 0.15, w, 0.64, 0.05, '#3d2a6d', 0.64, 7);
  }
  for (let i = 0; i < 3; i++) {
    const u = -2.4 - i * 0.8, tall = 3 + k.random() * 4;
    for (const v of [-1, 1]) k.poly(f, v < 0 ? '#1f9c86' : '#2cb597', [[u, -0.5, 0], [u + v * 0.45, tall * 0.25, 0.1], [u + 0.5 + v * 0.4, tall * 0.55, 0], [u + 0.1, tall, 0.1], [u + 0.5, tall * 0.55, 0]]);
  }
}

/** Sunken bookcases on the far slope. */
export function sunkenStacks(k: Kit, x: number) {
  for (const along of [-22, 20]) {
    const n = 3 + Math.floor(k.random() * 3);
    for (let i = 0; i < n; i++)
      book(k, posed(k.ground(along, x), [(k.random() - 0.5) * 3, i * 4.2 - 3, 0], { yaw: (k.random() - 0.5) * 0.7 - 0.3 }), 17 - i, 4.2, 12, BOOKS[Math.floor(k.random() * 6)]);
  }
}
