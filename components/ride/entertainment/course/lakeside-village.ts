import type { Kit, Shapes, Frame } from './kit';
import { approach, diamond, disc, flag, hue, hull, settle, shifted, triple, wheel, world, type Place } from './lakeside-parts';
import { house, person } from './props';

const { sin, PI } = Math;
const WALLS = [hue.red, hue.ochre, hue.petrol, hue.cream];
const JACKETS = [hue.scarlet, hue.gold, hue.cream, hue.petrol];
const SKINS = ['#a36346', '#eab28b', '#784b3e'];

/** Painted village houses, each on its own piece of ground. */
export function houseRow(k: Kit, o: { count: number; x: number; along?: number; first?: number; step?: number; small?: boolean }) {
  const { count, x, along = 0, first = 0, step = 12, small } = o;
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + (i - (count - 1) / 2) * step, x + Math.sign(x) * (k.random() * 2), (k.random() - 0.5) * 0.28);
    const wall = WALLS[(first + i) % WALLS.length], tall = i % 2 === 1;
    if (small) {
      house(k, f, { w: 4, depth: 5, h: 2.6, wall, roof: hue.slate, lit: false });
      continue;
    }
    const w = 6 + k.random() * 2, depth = 6 + k.random() * 2, h = tall ? 5.8 : 3.4;
    house(k, f, { w, depth, h, wall, roof: i % 2 ? hue.navy : hue.slate, ridge: i % 2 ? 'x' : 'z', trim: wall === hue.cream ? '#fffaf0' : hue.cream });
    k.box(f, 0, h + 0.28, 0, w + 0.45, 0.22, depth + 0.45, hue.cream);
    k.box(f, -w / 2 - 0.55, 0.2, 0, 1.1, 0.22, 3, hue.plank);
    k.box(f, -w / 2 - 0.65, 2.75, 0, 1.4, 0.16, 3.2, i % 2 ? hue.navy : hue.slate);
    for (const z of [-1.35, 1.35]) k.beam(f, [-w / 2 - 1.15, 0.3, z], [-w / 2 - 1.15, 2.8, z], 0.12, hue.cream);
  }
}

/** Spectators along the verge. A few of them jump, and the first rings a bell as the rider comes. */
export function fans(k: Kit, o: { count: number; side: number; along?: number; x?: number; y?: number }) {
  const { count, side, along = 0, x = 5.8 } = o;
  const jumpers: Array<{ z: number; y: number; x: number; top: string; skin: string; scale: number }> = [];
  const middle = k.ground(along, side * x);
  let z = along - count * 0.55;
  for (let i = 0; i < count; i++) {
    z += 0.85 + k.random() * 0.5;
    const out = x + (i % 2) * 0.55;
    const look = { top: JACKETS[Math.floor(k.random() * 4)], skin: SKINS[i % 3], scale: 0.8 + k.random() * 0.32 };
    if (i % 4 === 2) jumpers.push({ ...look, x: out - x, z: -(z - along), y: settle(k, middle, z, side * out) });
    else person(k, k.ground(z, side * out), 0, 0, { ...look, cheer: i % 2 === 0 });
    if (i % 6 === 3) flag(k, k.ground(z, side * (x + 2)), 0, 0, { race: i % 12 === 9 });
  }
  if (jumpers.length)
    k.moving(middle, (s, f) => jumpers.forEach((j) => person(s, f, j.x, j.z, { ...j, cheer: true })), (o3, t, gap) => {
      o3.position.y = Math.abs(sin(t * 5)) * 0.32 * approach(gap);
    });
  const hand = shifted(k.ground(along - count * 0.55, side * x), -0.1, 1.9, 0.4);
  person(k, k.ground(along - count * 0.55, side * x), 0, 0, { top: hue.gold, cheer: true });
  k.moving(hand, (s, f) => {
    s.pillar(f, 0, -0.24, 0, 0.17, 0.22, hue.gold, 0.09, 8);
    s.ball(f, 0, -0.27, 0, 0.06, hue.bark, 0.06, 5, 3);
  }, (bell, t, gap) => { bell.rotation.x = 0.6 * approach(gap) * sin(13 * t); });
}

/** A camper van with an awning, parked with its long side to the road. */
export function camper(k: Kit, f: Place, o: { stripe?: string; body?: string; kayak?: string } = {}) {
  const { stripe = hue.petrol, body = hue.cream, kayak = hue.scarlet } = o;
  k.box(f, 0, 0.42, 0, 2.7, 0.3, 6.8, hue.navy);
  k.box(f, 0, 0.7, 0, 3, 1.05, 7, body);
  k.box(f, 0, 1.75, 0, 2.86, 0.95, 6.6, '#2c4454');
  k.box(f, 0, 2.7, 0, 3, 0.35, 6.9, body);
  k.box(f, 0, 1.2, 0, 3.05, 0.34, 7.05, stripe);
  for (const z of [-3.35, -1.1, 1.1, 3.35]) for (const x of [-1.45, 1.45]) k.box(f, x, 1.7, z, 0.12, 1.05, 0.2, body);
  for (const x of [-1.35, 1.35]) for (const z of [-2.2, 2.2]) wheel(k, f, x, 0.46, z, 0.46, 0.3);
  for (const x of [-1, 1]) k.glow(() => k.box(f, x, 0.95, 3.52, 0.4, 0.26, 0.06, hue.light));
  k.poly(f, kayak, [[0.4, 3.35, -2.4], [0.85, 3.3, 0], [0.4, 3.35, 2.4], [-0.05, 3.3, 0]]);
  k.poly(f, kayak, [[0.4, 3.35, -2.4], [0.4, 3.62, 0], [0.4, 3.35, 2.4], [0.4, 3.08, 0]], 0.85);
  k.box(f, -0.8, 3.05, -0.8, 0.9, 0.4, 1.4, hue.bark);
  for (let i = 0; i < 6; i++) k.quad(i % 2 ? hue.cream : stripe, f(-1.5, 2.85, -2 + i * 0.67), f(-1.5, 2.85, -1.33 + i * 0.67), f(-3.4, 2.4, -1.33 + i * 0.67), f(-3.4, 2.4, -2 + i * 0.67));
  for (const z of [-1.95, 1.95]) k.beam(f, [-3.35, 0, z], [-3.35, 2.4, z], 0.07, hue.bark);
  k.box(f, -2.6, 0.72, 0, 0.8, 0.08, 1.3, hue.plank);
  k.box(f, -2.6, 0, 0, 0.12, 0.72, 0.5, hue.bark);
  person(k, f, -2.5, 1.3, { top: stripe, cheer: true, skin: SKINS[1] });
}

export function church(k: Shapes, f: Frame) {
  const roof = '#1f4c52';
  k.box(f, 1.5, -4, 0, 8.4, 4.5, 13.4, hue.stone);
  k.box(f, 1.5, 0.5, 0, 8, 6, 13, hue.cream);
  k.roof(f, 1.5, 6.5, 0, 8.6, 5, 13.4, roof, hue.cream, 'z');
  for (const z of [-4, 0, 4]) k.glow(() => k.poly(f, hue.light, [[-2.55, 2, z - 0.5], [-2.55, 4.4, z - 0.5], [-2.55, 5.1, z], [-2.55, 4.4, z + 0.5], [-2.55, 2, z + 0.5]]));
  const tower = 7.4;
  k.box(f, 1.5, -4, tower, 4.9, 4.5, 4.9, hue.stone);
  k.box(f, 1.5, 0.5, tower, 4.5, 13, 4.5, '#fff3d4');
  for (const y of [5, 9, 13.2]) k.box(f, 1.5, y, tower, 4.8, 0.3, 4.8, hue.ochre);
  for (const u of [-0.8, 0.8]) {
    k.box(f, 1.5 + u, 10, tower + 2.27, 0.9, 2.5, 0.08, hue.navy);
    k.box(f, -0.78, 10, tower + u, 0.08, 2.5, 0.9, hue.navy);
  }
  k.glow(() => disc(k, f, 1.5, 7.4, tower + 2.32, 1.15, hue.light, 14));
  k.beam(f, [1.5, 7.4, tower + 2.38], [1.5, 8.3, tower + 2.38], 0.13, hue.navy);
  k.beam(f, [1.5, 7.4, tower + 2.38], [2.1, 7.1, tower + 2.38], 0.13, hue.navy);
  k.box(f, 1.5, 0.5, tower + 2.27, 1.8, 3, 0.1, hue.wood);
  k.pillar((x, y, z) => f(1.5 + (x + z) * 0.707, y, tower + (z - x) * 0.707), 0, 13.5, 0, 3.3, 9, roof, 0, 4);
  k.beam(f, [1.5, 22.2, tower], [1.5, 24.4, tower], 0.16, hue.gold);
  k.beam(f, [0.9, 23.7, tower], [2.1, 23.7, tower], 0.16, hue.gold);
}

/** A jetty from the bank out over the water, with boats tied to it if asked. */
export function jetty(k: Kit, o: { along: number; from: number; to: number; side: number; hut?: string }) {
  const { along, from, to, side, hut } = o;
  const f = k.afloat(along, side * from);
  const bank = k.ground(along, side * from).base.y - f.base.y, length = to - from;
  k.quad(hue.plank, f(-1, bank + 0.1, -1.3), f(3.2, 0.9, -1.3), f(3.2, 0.9, 1.3), f(-1, bank + 0.1, 1.3));
  for (let x = 3.2; x < length; x += 1.2) k.box(f, x + 0.55, 0.78, 0, 1.08, 0.16, 2.6, Math.round(x / 1.2) % 3 ? hue.plank : '#c27d4c');
  for (let x = 3.2; x <= length; x += 3) for (const z of [-1.3, 1.3]) {
    k.pillar(f, x, -5, z, 0.22, 6.4, hue.bark, 0.2, 6);
    k.pillar(f, x, 1.35, z, 0.24, 0.16, hue.ochre, 0.24, 6);
  }
  if (hut) {
    k.box(f, length + 2, 0.4, 0, 5.4, 0.5, 5.6, hue.wood);
    for (const x of [-0.2, 4.2]) for (const z of [-2.4, 2.4]) k.pillar(f, length + x, -6, z, 0.25, 6.5, hue.bark, 0.25, 6);
    k.box(f, length + 2, 0.9, 0, 4, 3, 4.6, hut);
    k.roof(f, length + 2, 3.9, 0, 4.4, 1.9, 5, hue.navy, hut, 'z');
    for (const x of [-0.1, 4.1]) k.box(f, length + x, 0.9, 2.32, 0.2, 3, 0.1, hue.cream);
    k.glow(() => k.box(f, length + 2.8, 2, 2.35, 0.9, 1, 0.06, hue.light));
    k.box(f, length + 1.3, 0.9, 2.35, 1, 2, 0.06, hue.bark);
  }
}

/** Striped market tents with wares on the counter. */
export function stalls(k: Kit, o: { count: number; x: number; along?: number }) {
  const { count, x, along = 0 } = o;
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + (i - (count - 1) / 2) * 5, x), tint = [hue.scarlet, hue.petrol, hue.ochre][i % 3];
    for (const u of [-1.2, 1.2]) for (const z of [-1.7, 1.7]) k.beam(f, [u, -0.4, z], [u, 2.4, z], 0.1, hue.wood);
    for (let j = 0; j < 6; j++) {
      const a = -1.9 + j * 0.633, stripe = j % 2 ? hue.cream : tint;
      k.quad(stripe, f(0.3, 3.4, a), f(0.3, 3.4, a + 0.633), f(-1.9, 2.4, a + 0.633), f(-1.9, 2.4, a));
      k.quad(stripe, f(0.3, 3.4, a), f(0.3, 3.4, a + 0.633), f(1.5, 2.4, a + 0.633), f(1.5, 2.4, a), 0.85);
      k.poly(f, stripe, [[-1.9, 2.4, a], [-1.9, 2.4, a + 0.633], [-1.95, 2, a + 0.316]]);
    }
    k.box(f, -0.9, 0, 0, 0.8, 1, 3.4, hue.plank);
    k.box(f, -0.9, 1, 0, 1, 0.1, 3.6, hue.cream);
    for (let j = 0; j < 7; j++) k.ball(f, -0.9 + (j % 2) * 0.25, 1.22, -1.4 + j * 0.46, 0.17, [hue.scarlet, hue.gold, '#8aa34a', '#e07a34'][(i + j) % 4], 0.17, 6, 3);
    person(k, f, 0.3, 0, { top: tint, skin: SKINS[i % 3], cheer: i % 2 === 0 });
  }
}

/** Nets and cod drying on racks. */
export function fishRacks(k: Kit, along: number, x: number, count = 3) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + i * 5, x + i * Math.sign(x) * 0.6);
    for (const z of [-2, 2]) for (const u of [-1, 1]) k.beam(f, [u * 1.5, -0.4, z], [0, 3.2, z], 0.13, hue.bark);
    for (const y of [1.6, 2.4, 3.1]) k.beam(f, [0, y, -2.4], [0, y, 2.4], 0.1, hue.wood);
    for (let j = 0; j < 12; j++) {
      const z = -1.9 + (j % 6) * 0.75, y = j < 6 ? 2.35 : 1.55;
      k.poly(f, j % 3 ? '#d9b98f' : '#b99a86', [[-0.08, y, z], [-0.08, y - 0.4, z - 0.14], [-0.08, y - 0.75, z], [-0.08, y - 0.4, z + 0.14]]);
      k.poly(f, '#a88674', [[-0.08, y - 0.7, z], [-0.08, y - 0.92, z - 0.13], [-0.08, y - 0.92, z + 0.13]]);
    }
  }
}

/** The arch over the lap line, or over the start and top of the climb. */
export function raceGate(k: Kit, o: { label: string; tint?: string; post?: string; high?: number }) {
  const { label, tint = hue.red, post = hue.red, high = 7.9 } = o;
  const f = k.road(0);
  for (const x of [-5.6, 5.6]) {
    k.box(f, x, -1.5, 0, 0.48, high + 3.7, 0.48, post);
    k.box(f, x, -1.5, 0, 0.9, 2.1, 0.9, hue.navy);
    for (let y = 2; y < high; y += 2) k.box(f, x, y, 0, 0.56, 0.24, 0.56, hue.cream);
    k.pillar(f, x, high + 2.2, 0, 0.42, 0.9, hue.gold, 0, 4);
  }
  k.box(f, 0, high, 0, 12, 1.85, 0.65, tint);
  k.box(f, 0, high - 0.18, 0, 12.2, 0.18, 0.75, hue.cream);
  k.box(f, 0, high + 1.85, 0, 12.2, 0.18, 0.75, hue.cream);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) k.box(f, side * (5.3 - Math.floor(i / 4) * 0.45), high + (i % 4) * 0.45 + 0.02, 0.33, 0.45, 0.45, 0.06, (i + Math.floor(i / 4)) % 2 ? hue.navy : hue.cream);
    diamond(k, f, side * 3.4, high + 0.2, 0.36, 1.4, 1.45, hue.cream, hue.red);
  }
  k.sign(f, 0, high + 0.93, 0.36, 4.8, 1.55, label);
}

/** Two slim masts with bunting between them, high over the road. */
export function streetBunting(k: Kit, along: number, bunting: (k: Shapes, f: Frame, a: readonly [number, number, number], b: readonly [number, number, number], sag?: number) => void) {
  const f = k.road(along);
  for (const x of [-5.7, 5.7]) {
    k.beam(f, [x, -0.8, 0], [x, 9.6, 0], 0.16, hue.petrol);
    k.ball(f, x, 9.7, 0, 0.18, hue.gold, 0.18, 6, 3);
  }
  bunting(k, f, [-5.7, 9.4, 0], [5.7, 9.4, 0], 0.8);
}

/** A straw bale field, or a mown one with drying racks. */
export function bales(k: Kit, along: number, x: number, count: number) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + (k.random() - 0.5) * 34, x + Math.sign(x) * k.random() * 16, k.random() * 3);
    wheel(k, f, 0, 0.75, 0, 0.85, 1.3, ['#e6b95c', '#d9a64a', '#f0c86d'][i % 3], '#c08f3f');
  }
}

/** A red barn with a ramp up to the loft and a white cross on the doors. */
export function barn(k: Kit, f: Place, tint: string = '#a9362c') {
  k.box(f, 0, -3, 0, 9.2, 3.6, 14.2, hue.stone);
  k.box(f, 0, 0.6, 0, 9, 4.6, 14, tint);
  for (let z = -6.5; z < 7; z += 1.3) k.box(f, -4.53, 0.6, z, 0.06, 4.6, 0.12, '#8c2c27');
  k.roof(f, 0, 5.2, 0, 9.6, 4.2, 14.6, '#3f4552', tint, 'z');
  for (const [px, pz, w, d] of [[-4.56, 0, 0.1, 3.6]] as const) {
    k.box(f, px, 0.6, pz, w, 3.4, d, hue.cream);
    k.box(f, px - 0.05, 0.75, pz, w, 3.1, d - 0.35, '#7d2925');
    for (const s of [-1, 1]) k.beam(f, [px - 0.12, 0.8, pz - s * 1.5], [px - 0.12, 3.8, pz + s * 1.5], 0.16, hue.cream);
  }
  k.box(f, 0, 1, 7.04, 3.2, 3.2, 0.08, hue.cream);
  k.box(f, 0, 1.1, 7.09, 2.9, 3, 0.08, '#7d2925');
  k.glow(() => k.box(f, 0, 5.8, 7.05, 1.1, 1.1, 0.08, hue.light));
  k.box(f, 0, 9.2, -2, 1.2, 1.1, 1.2, hue.cream);
  k.pillar(f, 0, 10.3, -2, 0.95, 0.9, '#3f4552', 0, 4);
}

/** A white picket or farm rail that follows the bends. */
export function fence(k: Kit, o: { from: number; to: number; x: number; tint?: string; picket?: boolean; step?: number }) {
  const { from, to, x, tint = hue.cream, picket, step = 3 } = o;
  const top = (d: number, up: number) => triple(k.ground(d, x)(0, up, 0));
  for (let d = from; d < to; d += step) {
    k.beam(world, top(d, -0.3), top(d, 1.05), 0.13, tint);
    for (const y of [0.45, 0.85]) k.beam(world, top(d, y), top(Math.min(to, d + step), y), 0.09, tint);
    if (picket) for (let i = 1; i < 6; i++) k.beam(world, top(d + (i * step) / 6, 0.1), top(d + (i * step) / 6, 1.05), 0.09, tint);
  }
}

/** A small rowing boat, upturned on trestles or lying on the shore. */
export function rowBoat(k: Shapes, f: Frame, tint: string) {
  hull(k, f, { length: 4.6, beam: 1.5, side: 0.55, draught: 0.15, tint, deck: '#8b5a3c' });
  for (const x of [-0.8, 0.5]) k.box(f, x, 0.42, 0, 0.3, 0.08, 1.3, hue.cream);
  k.beam(f, [-1.4, 0.6, 0.5], [1.2, 0.72, 0.7], 0.07, hue.ochre);
}

/** A water mill whose wheel keeps turning. */
export function mill(k: Kit, f: Place) {
  house(k, f, { w: 8, depth: 9, h: 5.8, wall: hue.red, roof: hue.navy, ridge: 'z' });
  k.box(f, 0, -2, 5.6, 7, 2.6, 2.6, hue.stone);
  const hub = shifted(f, -1, 2.4, 6);
  k.moving(hub, (s, o) => {
    const radius = 3.4;
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6, b = ((i + 1) * PI) / 6;
      const rim = (angle: number, z: number, r = radius): [number, number, number] => [r * Math.cos(angle), r * sin(angle), z];
      for (const z of [-0.6, 0.6]) {
        s.beam(o, rim(a, z), rim(b, z), 0.2, hue.wood);
        if (i % 2 === 0) s.beam(o, [0, 0, z], rim(a, z), 0.15, hue.plank);
      }
      s.quad('#8a5638', o(...rim(a, -0.6)), o(...rim(a, 0.6)), o(...rim(a, 0.6, 2.7)), o(...rim(a, -0.6, 2.7)));
    }
    s.beam(o, [0, 0, -1.2], [0, 0, 0.9], 0.45, hue.bark);
  }, (turning, t) => { turning.rotation.z = t * 0.7; });
  k.beam(f, [5, 6.2, 6], [-0.4, 5.9, 6], 0.7, hue.wood);
  k.beam(f, [5, 6.6, 6], [-0.5, 6.3, 6], 0.4, '#92d3cd');
  k.poly(f, '#c9ebe2', [[-0.5, 6.2, 5.6], [-0.5, 6.2, 6.4], [-1.6, 5.2, 6.4], [-1.6, 5.2, 5.6]]);
}
