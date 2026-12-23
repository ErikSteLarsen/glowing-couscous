import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import {
  beside, bench, bollard, cafeTable, cue, deckhouse, floating, hull, link, moored, panel, parasol, passerby, paving, pick, planter,
  railing, roadWall, endWall, shift, stand, streetLamp, terrace, waterRise, type Wall,
} from './world-east-parts';

const SANDSTONE = ['#cdb18b', '#c8ab84'] as const, SAND_EDGE = '#c0a077', MASONRY = ['#cbaa7e', '#bf9d72', '#d5b78c'];
const GUM_LEAVES = ['#6d8a6a', '#5f7f66', '#7d9870', '#567560'];
const RUSSET = '#b98a78', TILE = ['#f7f1e2', '#ece4d2'], GLASS = '#5a4a3f';
const QUAY_EDGE = 12;

/** A eucalyptus: a pale forking trunk under loose flat pads of leaves. */
function gumTree(k: Kit, f: Frame, h: number) {
  const bark = pick(k, ['#d9cdbb', '#c8b8a5', '#e3dacb']), lean = (k.random() - 0.5) * 0.12 * h;
  k.beam(f, [0, -0.5, 0], [lean, h * 0.45, 0], h * 0.05, bark, h * 0.035);
  for (let i = 0; i < 5; i++) {
    const angle = i * 1.3 + k.random(), reach = h * (0.14 + 0.12 * k.random()), y = h * (0.68 + 0.08 * i * (i % 2 ? 1 : 0.5));
    const tip = [lean + Math.cos(angle) * reach, y, Math.sin(angle) * reach] as const;
    k.beam(f, [lean, h * 0.42, 0], tip, h * 0.026, bark, h * 0.012);
    const leaves = pick(k, GUM_LEAVES), size = h * (0.13 + 0.05 * k.random());
    k.ball(f, tip[0], y + size * 0.3, tip[2], size, leaves, size * 0.55, 7, 4);
    k.ball(f, tip[0] * 1.35, y - size * 0.25, tip[2] * 1.35 + 0.3, size * 0.7, leaves, size * 0.38, 6, 3);
  }
}
function gums(k: Kit, count: number, near = 17, far = 48, from = -48, to = 48) {
  for (let i = 0; i < count; i++) gumTree(k, stand(k, from + k.random() * (to - from), near + (far - near) * k.random()), 8 + k.random() * 6);
}
/** The harbour promenade on the left and a park path on the right. */
function harbourside(k: Kit, o: { from?: number; to?: number; park?: boolean } = {}) {
  const { from = -50, to = 50, park = true } = o;
  paving(k, { from, to, far: QUAY_EDGE, side: -1, tints: SANDSTONE, edge: SAND_EDGE, drop: 7 });
  railing(k, { from, to, x: -(QUAY_EDGE - 0.3), up: 0.25, h: 0.95, step: 2.5, tint: '#3c5a5c', thick: 0.06 });
  if (park) {
    paving(k, { from, to, far: 7.4, side: 1, tints: SANDSTONE, edge: SAND_EDGE, drop: 1.6 });
    for (let d = from + 6; d < to; d += 7) shrub(k, stand(k, d, 9 + k.random() * 1.6), 0.6 + k.random() * 0.6);
  }
  for (let d = from + 10; d < to; d += 30) {
    streetLamp(k, beside(k, d, -10.6), { tint: '#3c5a5c', light: '#fff3d2', h: 4.4 });
    bench(k, beside(k, d + 12, -9.6, Math.PI, 0.1), '#a97a4e');
  }
  for (let i = 0; i < 5; i++) passerby(k, beside(k, from + 4 + k.random() * (to - from - 8), k.random() < 0.7 ? -6.5 - k.random() * 2.6 : 5.9, k.random() * 6, 0.1));
}
/** Spiky native shrubs with orange or red flower heads. */
function shrub(k: Kit, f: Frame, size: number) {
  const leaf = pick(k, ['#5f8259', '#71935f', '#4f7560']), bloom = pick(k, ['#d9763f', '#c4493a', '#e6b652']);
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4, [c, s] = [Math.cos(angle), Math.sin(angle)], h = size * (0.9 + 0.5 * k.random());
    k.poly(f, leaf, [[-s * 0.12, -0.1, c * 0.12], [s * 0.12, -0.1, -c * 0.12], [c * size * 0.8, h, s * size * 0.8]], 0.85 + 0.03 * i);
    if (i % 4 === 0) k.ball(f, c * size * 0.4, h * 1.15, s * size * 0.4, 0.12, bloom, 0.2, 5, 3);
  }
}

type Shell = { back: number; tip: number; h: number; half: number };
/**
 * One roof shell. Ribs fan out from a foot on each side to the ridge, which rises from
 * the back to a tip hanging over the glass. A negative direction opens towards the road.
 */
function shell(k: Shapes, f: Frame, { back, tip, h, half }: Shell) {
  const ribs = 9, steps = 6, footX = back + (tip - back) * 0.58;
  const ridge = (t: number) => [back + (tip - back) * t, h * (0.1 + 0.9 * (1 - (1 - t) ** 1.75)), 0] as const;
  const rib = (t: number, side: number, u: number): [number, number, number] => {
    const [x, y] = ridge(t), bend = [(footX + x) / 2 + (x - footX) * 0.12, y * 0.64, side * half * 1.02];
    const curve = (a: number, b: number, c: number) => a * (1 - u) ** 2 + 2 * b * u * (1 - u) + c * u * u;
    return [curve(footX, bend[0], x), curve(0, bend[1], y), curve(side * half, bend[2], 0)];
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < ribs; i++) for (let j = 0; j < steps; j++) {
      const [t, next] = [i / ribs, (i + 1) / ribs], [u, up] = [j / steps, (j + 1) / steps];
      k.quad(TILE[i % 2], f(...rib(t, side, u)), f(...rib(next, side, u)), f(...rib(next, side, up)), f(...rib(t, side, up)), side > 0 ? 1.4 : 1.25);
    }
    for (let j = 0; j < steps; j++) k.beam(f, rib(1, side, j / steps), rib(1, side, (j + 1) / steps), 0.5, '#fffaf0');
  }
  // The glass wall hangs a little behind the lip, folded along its mullions.
  const behind = (tip - back) * 0.09;
  const glass = (side: number, u: number): [number, number, number] => {
    const [x, y, z] = rib(0.9, side, u);
    return [x - behind * 0.3, y, z * 0.98];
  };
  for (let j = 0; j < steps; j++) {
    const [u, up] = [j / steps, (j + 1) / steps];
    for (let n = 0; n < 6; n++) {
      const across = (level: number, share: number) => {
        const [a, b] = [glass(-1, level), glass(1, level)];
        return f(a[0], a[1], a[2] + (b[2] - a[2]) * share);
      };
      k.quad(n % 2 ? GLASS : '#6d5747', across(u, n / 6), across(u, (n + 1) / 6), across(up, (n + 1) / 6), across(up, n / 6), 1 + 0.12 * (n % 3));
    }
    k.quad(TILE[1], f(...rib(0, -1, u)), f(...rib(0, 1, u)), f(...rib(0, 1, up)), f(...rib(0, -1, up)), 0.85);
  }
}
function hall(k: Shapes, f: Frame) {
  shell(k, f, { back: -4, tip: -29, h: 17, half: 9 });
  shell(k, f, { back: -13, tip: 8, h: 29, half: 12.5 });
  shell(k, f, { back: 1, tip: 20, h: 21.5, half: 10.5 });
  shell(k, f, { back: 13, tip: 31, h: 14.5, half: 8.2 });
}
function operaHouse(k: Kit) {
  const f = beside(k, 0, -46, -0.3), depth = waterRise(k, 0) - 2, top = 3.6;
  k.box(f, 0, depth, 0, 56, top - depth, 38, RUSSET);
  k.box(f, 0, top, 0, 56.6, 0.4, 38.6, '#c99d8a');
  for (const [wall, length] of [[endWall(f, 19), 52], [roadWall(f, -28), 34]] as ReadonlyArray<readonly [Wall, number]>) {
    for (let i = 0; i < length / 1.6; i++) panel(k, wall, -length / 2 + i * 1.6, 0.3, 0.12, top - 0.5, '#9b6f60');
    panel(k, wall, 0, 1.3, length * 0.8, 1.1, '#4a4442', 0.08);
  }
  // The great stairs climb from the promenade.
  const steps = 9;
  for (let i = 0; i < steps; i++) k.box(f, -28 - (steps - i) * 0.55, -3, 0, 0.6, 3 + ((i + 1) * top) / steps, 28, i % 2 ? '#c4968a' : '#b88a7c');
  hall(k, shift(f, 1, top, -8.5, 0, 0.76));
  hall(k, shift(f, 4, top, 10, 0, 0.6));
  const restaurant = shift(f, -21.5, top, 13, 0.2, 0.28);
  shell(k, restaurant, { back: 2, tip: -20, h: 21, half: 10 });
  shell(k, restaurant, { back: -4, tip: 16, h: 24, half: 10 });
  for (let i = 0; i < 22; i++) passerby(k, shift(f, -26.5 + k.random() * 4, top + 0.4, -14 + k.random() * 20, k.random() * 6));
  for (let i = 0; i < 6; i++) streetLamp(k, shift(f, -27.2, top + 0.4, -17 + i * 6.8), { h: 3, light: '#fff6dc', tint: '#6b5a54' });
}
/** The great steel arch across the harbour, with a pair of stone pylons at each end. */
function harbourBridge(k: Kit) {
  const f = floating(k, 0, -128, -0.25), steel = '#4c5f68', half = 62, crown = 52, deck = 19;
  const lower = (t: number) => 3 + (crown - 7) * (1 - t * t), upper = (t: number) => 17 + (crown - 17) * (1 - t * t);
  const panels = 18;
  for (const x of [-5.5, 5.5]) for (let i = 0; i < panels; i++) {
    const [a, b] = [(i / panels) * 2 - 1, ((i + 1) / panels) * 2 - 1];
    k.beam(f, [x, lower(a), a * half], [x, lower(b), b * half], 1.3, steel);
    k.beam(f, [x, upper(a), a * half], [x, upper(b), b * half], 1.1, steel);
    k.beam(f, [x, lower(a), a * half], [x, upper(a), a * half], 0.6, steel);
    if (i % 2) k.beam(f, [x, upper(a), a * half], [x, lower(b), b * half], 0.55, steel);
    else k.beam(f, [x, lower(a), a * half], [x, upper(b), b * half], 0.55, steel);
    if (lower(a) > deck + 1) k.beam(f, [x, lower(a), a * half], [x, deck, a * half], 0.4, steel);
  }
  for (let i = 1; i < panels; i++) {
    const t = (i / panels) * 2 - 1;
    k.beam(f, [-5.5, upper(t), t * half], [5.5, upper(t), t * half], 0.6, steel);
  }
  k.box(f, 0, deck, 0, 14, 1.8, half * 2 + 90, '#5b6d74');
  for (const end of [-1, 1]) {
    // The approach comes down on piers until it lands on the far shore.
    const [a, b] = [end * (half + 45), end * (half + 125)];
    k.quad('#5b6d74', f(-7, deck + 1.8, a), f(7, deck + 1.8, a), f(7, 0, b), f(-7, 0, b));
    for (const x of [-7, 7]) k.quad('#5b6d74', f(x, deck, a), f(x, deck + 1.8, a), f(x, 0, b), f(x, -4, b), 0.85);
    for (const t of [0.25, 0.55]) k.box(f, 0, -4, a + (b - a) * t, 10, deck * (1 - t) + 4, 3.4, '#bda584');
    for (const x of [-8.5, 8.5]) {
      k.box(f, x, -4, end * (half + 5), 6, 38, 8, '#c9b190');
      k.box(f, x, 34, end * (half + 5), 6.8, 1.5, 8.8, '#d9c4a5');
      k.box(f, x, 35.5, end * (half + 5), 4.6, 3, 6.4, '#c9b190');
    }
    for (const z of [20, 36]) k.box(f, 0, -4, end * (half + z), 10, 23, 3.4, '#bda584');
  }
}
/** A double-ended harbour ferry, green below and cream above. */
function harbourFerry(k: Shapes, f: Frame, scale = 1) {
  const o = shift(f, 0, 0, 0, 0, scale), green = '#2f6650', cream = '#f0e2bd';
  hull(k, o, { length: 29, width: 8, h: 2.2, tint: green, rim: cream, doubleEnded: true });
  deckhouse(k, o, { z: 0, y: 2, w: 6.4, h: 2.5, length: 19, wall: cream, roof: green, bays: 11 });
  deckhouse(k, o, { z: 0, y: 4.7, w: 5.4, h: 2.3, length: 15, wall: cream, roof: '#e8d6a8', bays: 9 });
  for (const end of [-1, 1]) deckhouse(k, o, { z: end * 5.4, y: 7.15, w: 2.8, h: 1.9, length: 2.4, wall: cream, roof: green });
  k.pillar(o, 0, 7.1, 0, 0.85, 3.4, '#d9a23d', 0.8, 10);
  k.pillar(o, 0, 10, 0, 0.88, 0.7, '#2b3338', 0.86, 10);
}
function ferryWharf(k: Kit) {
  const f = beside(k, 10, 13, 0, 0.1), steel = '#a9b6b8', front = roadWall(f, 0.2);
  k.box(f, 4, -3, 0, 8, 3.1, 24, '#b99b73');
  k.box(f, 4.6, 0, 0, 6.4, 4, 20, '#e9e0cc');
  for (let i = 0; i < 3; i++) {
    panel(k, (u, y, out = 0) => front(u, y, out - 1.2), -6 + i * 6, 1.1, 3, 1.7, '#2e5560', 0.05);
    panel(k, (u, y, out = 0) => front(u, y, out - 1.2), -6 + i * 6, 2.9, 3.4, 0.5, '#2f6650', 0.08);
    k.box(f, 0.9, 0.95, -6 + i * 6, 0.8, 0.12, 3.2, '#d9c6a0');
  }
  k.poly(f, '#3f7d66', [[-2.6, 4.9, -12.4], [-2.6, 4.9, 12.4], [8.6, 4.1, 12.4], [8.6, 4.1, -12.4]]);
  k.poly(f, '#dfe6e2', [[-2.6, 4.6, -12.4], [-2.6, 4.6, 12.4], [-2.6, 4.9, 12.4], [-2.6, 4.9, -12.4]]);
  for (const z of [-11.5, -4, 4, 11.5]) k.beam(f, [-1.6, 0, z], [-1.9, 4.8, z], 0.16, steel);
  for (let row = 0; row < 3; row++) for (let z = -8; z < 6; z += 2) {
    k.beam(f, [-1 - row * 0.9, 0, z], [-1 - row * 0.9, 0.9, z], 0.06, steel);
    k.beam(f, [-1 - row * 0.9, 0.9, z], [-1 - row * 0.9, 0.9, z + 2], 0.06, steel);
  }
  for (let i = 0; i < 5; i++) passerby(k, shift(f, -2.2 - k.random() * 2, 0, -8 + i * 3.4, k.random() * 6));
}
function officeTower(k: Kit, f: Frame, h: number, tint: string, glazing: string) {
  const floors = Math.floor(h / 3.3);
  k.box(f, 7, -4, 0, 14, h + 4, 16, tint);
  for (const [wall, w] of [[roadWall(f, 0), 16], [endWall(f, 8, 7), 14]] as ReadonlyArray<readonly [Wall, number]>)
    for (let floor = 0; floor < floors; floor++) {
      panel(k, wall, 0, 1 + floor * 3.3, w * 0.94, 2, glazing, 0.06, 0.9 + 0.12 * k.random());
      for (let i = 1; i < 6; i++) panel(k, wall, (i / 6 - 0.5) * w * 0.94, 1 + floor * 3.3, 0.18, 2, tint, 0.1);
    }
  k.box(f, 7, h, 0, 12, 1.4, 13.5, tint, 0.85);
  k.box(f, 8, h + 1.4, 1, 5, 2.4, 6, '#8d989a');
}
function fromWaterSteps(k: Kit) {
  for (let i = 0; i < 6; i++) k.box(beside(k, 4, -10.2 - i * 0.85, 0, 0.1), 0, -3, 0, 0.9, 3 + 1.8 - i * 0.36, 9 + i * 0.4, SANDSTONE[i % 2]);
  for (const d of [-3, 11]) {
    const f = beside(k, d, -9.6, 0, 0.1);
    k.beam(f, [0, 0, 0], [0, 2.6, 0], 0.07, '#f2ead8');
    k.pillar(f, 0, 1.2, 0, 0.09, 1.3, '#e8c06a', 0.18, 6);
  }
}
function dinghy(k: Shapes, f: Frame, stripe: string) {
  hull(k, f, { length: 6, width: 1.9, h: 0.6, tint: '#26404e' });
  k.pillar(f, 0, 0.4, -0.5, 0.06, 7.6, '#d8cdb8', 0.04, 5);
  k.poly(f, '#fbf6ea', [[0, 2.2, -0.4], [0.5, 2.2, 2.3], [0.2, 5, 1.1], [0, 7.9, -0.5]]);
  k.poly(f, stripe, [[0, 1.2, -0.4], [0.5, 1.2, 2.6], [0.5, 2.2, 2.3], [0, 2.2, -0.4]]);
  k.poly(f, '#f3ecdc', [[0, 1, -2.8], [0.4, 1.1, -0.7], [0, 6, -0.5]], 0.95);
  for (const z of [0.6, 1.5]) k.pillar(f, -0.4, 0.5, z, 0.2, 0.8, stripe, 0.15, 6);
}
/** An old Moreton Bay fig with buttress roots and a canopy wider than it is tall. */
function figTree(k: Kit, f: Frame) {
  const bark = '#8a7a6c';
  k.pillar(f, 0, -0.6, 0, 1.3, 4.6, bark, 0.9, 9);
  for (let i = 0; i < 9; i++) {
    const angle = i * 0.7, [c, s] = [Math.cos(angle), Math.sin(angle)];
    k.poly(f, i % 2 ? '#7d6d60' : '#95846f', [[c * 0.7, 3, s * 0.7], [c * 1.9, 0.9, s * 1.9], [c * 4, -0.4, s * 4], [c * 0.7, -0.4, s * 0.7]]);
    k.beam(f, [c * 0.5, 3.4, s * 0.5], [c * 4.6, 7.2 + (i % 3), s * 4.6], 0.6, bark, 0.25);
    k.ball(f, c * (4.6 + (i % 2)), 8.2 + (i % 3) * 0.9, s * (4.6 + (i % 2)), 2.9, ['#3f6b4b', '#4d7a52', '#5a8656'][i % 3], 1.7, 8, 4);
    if (i % 2) k.beam(f, [c * 3.4, 6.8, s * 3.4], [c * 3.5, 0, s * 3.5], 0.1, '#a08d78');
  }
  k.ball(f, 0, 10.6, 0, 4, '#588657', 2, 9, 4);
}
function gardenWall(k: Kit, from: number, to: number, x: number, h = 1.6) {
  for (let d = from; d < to; d += 3) {
    const f = stand(k, d + 1.5, x);
    for (let row = 0; row < 4; row++) k.box(f, 0, -1.2 + (row * (h + 1.2)) / 4, 0, 0.6, (h + 1.2) / 4, 3.06, MASONRY[Math.abs(row + Math.round(d)) % 3], 0.92 + 0.04 * row);
    k.box(f, 0, h, 0, 0.85, 0.16, 3.1, '#e2c9a2');
  }
}
/** Two-storey terraces with iron verandas behind the park. */
const terraces = [
  { wall: '#e6d3b3', roof: '#6d7f86', accent: '#2f6650', ground: 'door' as const, depth: 8, lit: 0 },
  { wall: '#c98f77', roof: '#6d7f86', accent: '#29485a', ground: 'door' as const, depth: 8, lit: 0 },
  { wall: '#d9c0a0', roof: '#7f8f92', accent: '#8a3f36', ground: 'door' as const, depth: 8, lit: 0 },
];

export const sydney: Sight[] = [
  { name: 'Ferry wharf', at: 6350, clear: [[-10, 30, 8, 26]], build(k) {
    harbourside(k, { from: -88 });
    ferryWharf(k);
    gums(k, 8, 24, 50, -10, 48);
    for (let d = 28; d < 48; d += 6) planter(k, beside(k, d, 6.6, 0, 0.1), '#a98962', GUM_LEAVES);
  } },
  { name: 'Harbour ferry', at: 6450, build(k) {
    harbourside(k);
    gums(k, 9, 14, 30);
    k.moving(floating(k, 10, -40, 0.12), (s, o) => {
      harbourFerry(s, o);
      for (const side of [-1, 1]) s.poly(o, '#e4f6f0', [[side * 1.5, 0.12, 12], [side * 3.5, 0.12, 13], [side * 7, 0.08, 27], [side * 4.5, 0.08, 27]]);
    }, (object, seconds, gap) => { object.position.set(0, 0.06 * Math.sin(seconds), 10 - 19 * cue(gap)); });
    terrace(k, { from: -48, to: -6, x: 33, styles: terraces, width: [5.5, 6.5], floors: [2, 3], grounded: true });
  } },
  { name: 'Harbour offices', at: 6550, build(k) {
    harbourside(k);
    officeTower(k, stand(k, -14, 38), 24, '#c9bfae', '#4f8d94');
    officeTower(k, stand(k, 8, 44), 41, '#a9b3b1', '#3f7885');
    officeTower(k, stand(k, 30, 37), 31, '#d8c7a8', '#5d9a9c');
    gums(k, 12, 13, 32);
    moored(k, floating(k, 24, -30), (s, o) => dinghy(s, o, '#d9763f'));
  } },
  { name: 'Waterside steps', at: 6650, build(k) {
    harbourside(k);
    fromWaterSteps(k);
    gums(k, 12, 13, 46);
    terrace(k, { from: -40, to: 40, x: 50, styles: terraces, width: [5.5, 6.5], floors: [2, 3], grounded: true });
    for (const d of [-26, -20, -14]) {
      const f = beside(k, d, -9.4, 0, 0.1);
      parasol(k, f, '#f4ecd8');
      cafeTable(k, f, '#3d7f8c');
    }
  } },
  { name: 'Sydney Opera House', at: 6865, clear: [[-60, 60, -110, -11]], build(k) {
    operaHouse(k);
  } },
  { name: 'Bennelong promenade', at: 6750, build(k) {
    paving(k, { from: -50, to: 50, far: 14, side: -1, tints: SANDSTONE, edge: SAND_EDGE, drop: 7 });
    paving(k, { from: -50, to: 50, far: 7.4, side: 1, tints: SANDSTONE, edge: SAND_EDGE, drop: 1.6 });
    gardenWall(k, -48, 48, 12.5);
    gums(k, 12, 15, 40);
    for (let d = -46; d < 50; d += 6) shrub(k, stand(k, d, 9.6), 0.9);
    for (let i = 0; i < 9; i++) passerby(k, beside(k, -45 + i * 10, -6.8 - k.random() * 3, k.random() * 6, 0.1));
    for (const d of [-44, -30]) bench(k, beside(k, d, -11.5, Math.PI, 0.1), '#a97a4e');
  } },
  { name: 'Ice cream kiosk', at: 6850, build(k) {
    harbourside(k);
    gums(k, 10, 18, 44);
    const f = beside(k, 10, 12.5, 0, 0.1), front = roadWall(f, 0);
    k.box(f, 2, -2, 0, 4, 5, 7, '#efe6d2');
    panel(k, front, 0, 1.1, 5.4, 1.5, '#35525a');
    k.box(f, -0.3, 0.95, 0, 0.7, 0.14, 6, '#c79a62');
    for (let i = 0; i < 14; i++) k.quad(i % 2 ? '#c6d0d1' : '#e2e8e6', f(-1.9, 2.9, -3.8 + i * 0.543), f(-1.9, 2.9, -3.257 + i * 0.543), f(4.3, 3.5, -3.257 + i * 0.543), f(4.3, 3.5, -3.8 + i * 0.543));
    passerby(k, shift(f, 0.6, 0.2, 0.5), '#f2ead8');
    for (const z of [-6, 6.5]) cafeTable(k, shift(f, -1.8, 0, z), '#3d7f8c');
    parasol(k, shift(f, -1.8, 0, 6.5), '#e6b652');
  } },
  { name: 'Harbour Bridge', at: 6990, build: harbourBridge },
  { name: 'Racing dinghies', at: 6950, build(k) {
    harbourside(k);
    gums(k, 12, 13, 44);
    for (const [i, tint] of ['#d9763f', '#e6b652', '#3d7f8c'].entries()) {
      k.moving(floating(k, 4 + i * 13, -27 - (i % 2) * 11, 0.5), (s, o) => dinghy(s, o, tint), (object, seconds, gap) => {
        object.position.z = -8 * cue(gap);
        object.rotation.z = 0.1 + 0.05 * Math.sin(seconds * 0.8 + i);
      });
    }
  } },
  { name: 'Fig tree', at: 7050, build(k) {
    harbourside(k);
    figTree(k, stand(k, 10, 19));
    gums(k, 7, 28, 48);
    for (const d of [0, 20]) bench(k, stand(k, d, 11.5), '#a97a4e');
    gardenWall(k, 26, 50, 12.5);
  } },
  { name: 'Sandstone landing', at: 7150, build(k) {
    harbourside(k, { to: 28 });
    gardenWall(k, -50, 38, 12.5, 2);
    gums(k, 9, 16, 44);
    for (let i = 0; i < 7; i++) k.box(floating(k, 6, -QUAY_EDGE - 0.6 - i * 0.7), 0, -4, 0, 0.75, 4.4 - waterRise(k, 6) - 0.55 * (i + 1), 8, SANDSTONE[i % 2]);
    for (const d of [1.6, 10.4]) {
      const f = beside(k, d, -QUAY_EDGE + 0.3, 0, 0.1);
      k.box(f, 0, 0, 0, 0.9, 1.1, 0.9, SAND_EDGE);
      k.box(f, 0, 1.1, 0, 1.15, 0.18, 1.15, '#e2c9a2');
      link(k, f(0, 1, 0), f(5, -2.4, 0), 0.08, '#2f6650');
    }
    for (let d = -46; d < 18; d += 9) bollard(k, beside(k, d, -10.8), '#3c5a5c');
  } },
];
