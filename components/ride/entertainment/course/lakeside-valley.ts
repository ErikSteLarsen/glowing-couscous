import type { Sight } from './land';
import type { Frame, Kit } from './kit';
import { bunting, house, person } from './props';
import { approach, diamond, flag, hue, hull, open, settle, shifted } from './lakeside-parts';
import { bales, barn, fans, fence, fishRacks, houseRow, jetty, stalls, streetBunting } from './lakeside-village';
import { cairn, camp, campfire, geese, gulls, herd, logStack, orchard, sheep, skerry } from './lakeside-nature';
import { balloon, buoys, dragonShip, ferry, forestChapel, lighthouse, longhouse, sail, sauna, sawmill, standingStones, tractor, windmill } from './lakeside-landmarks';

/** A cabin of round logs with a turf roof. */
function logCabin(k: Kit, f: ReturnType<Kit['ground']>) {
  k.box(f, 0, -2, 0, 6.6, 2.4, 7.6, hue.stone);
  k.box(f, 0, 0.4, 0, 5.8, 2.9, 6.8, '#6e4433');
  for (let i = 0; i < 6; i++) {
    const y = 0.65 + i * 0.5, tint = i % 2 ? '#8f5a3c' : '#7c4b36';
    for (const v of [-1, 1]) { k.beam(f, [-3.4, y, v * 3.4], [3.4, y, v * 3.4], 0.46, tint); k.beam(f, [v * 2.9, y + 0.12, -3.9], [v * 2.9, y + 0.12, 3.9], 0.46, tint); }
  }
  k.roof(f, 0, 3.4, 0, 7.4, 2.5, 8.6, '#7f8d3c', '#7c4b36', 'z');
  for (let i = 0; i < 7; i++) k.poly(f, i % 2 ? hue.gold : hue.scarlet, [[-2.5 + (i % 3), 4.8 - (i % 3) * -0.4, -3 + i], [-2.4 + (i % 3), 4.8 + (i % 3) * 0.4, -2.8 + i], [-2.45 + (i % 3), 5.4 + (i % 3) * 0.4, -2.9 + i]]);
  k.box(f, 1, 0.5, 3.66, 1.2, 2.1, 0.1, hue.bark);
  k.glow(() => { k.box(f, -1.3, 1.5, 3.68, 1.1, 1, 0.08, hue.light); k.box(f, -3.18, 1.5, 1.4, 0.08, 1, 1.1, hue.light); k.box(f, -3.18, 1.5, -1.4, 0.08, 1, 1.1, hue.light); });
  k.box(f, 1.6, 4.4, -1.5, 1, 2.4, 1, hue.stone);
}

function cattle(k: Kit, x: number) {
  for (let i = 0; i < 5; i++) {
    const f = k.ground((i - 2) * 4.2, x + Math.sign(x) * ((i % 2) * 3.4 + k.random()), (i % 2 ? 1 : -1) * (1.1 + k.random() * 0.4));
    const dark = i % 2 ? '#2f2b33' : '#a5613b';
    k.box(f, 0, 0.75, 0, 0.85, 0.95, 1.9, dark);
    k.box(f, 0, 0.7, 0.35, 0.89, 0.8, 0.6, '#fff1da');
    k.box(f, 0, 1.3, -0.75, 0.6, 0.5, 0.5, dark);
    for (const u of [-0.3, 0.3]) for (const z of [-0.7, 0.75]) k.box(f, u, -0.05, z, 0.2, 0.85, 0.2, '#fff1da');
    k.beam(f, [0, 1.6, 0.97], [0, 0.6, 1.1], 0.08, dark);
    const neck = shifted(f, 0, 1.5, -0.95);
    const build = (s: Pick<Kit, 'box' | 'beam' | 'ball'>, p: Frame) => {
      s.box(p, 0, -0.35, -0.35, 0.5, 0.6, 0.7, dark);
      s.box(p, 0, -0.36, -0.74, 0.42, 0.34, 0.14, '#e59b8e');
      s.box(p, 0, -0.05, -0.71, 0.2, 0.32, 0.05, '#fff1da');
      for (const v of [-1, 1]) { s.beam(p, [v * 0.2, 0.22, -0.15], [v * 0.42, 0.42, -0.2], 0.09, hue.cream, 0.03); s.beam(p, [v * 0.24, 0.12, -0.1], [v * 0.5, 0.06, -0.05], 0.12, dark); }
      s.box(p, 0, -0.62, -0.02, 0.2, 0.24, 0.2, hue.gold);
    };
    if (i < 2) k.moving(neck, build, (head, t, gap) => { head.rotation.x = i ? -0.7 + 0.12 * Math.sin(t * 1.6) : -0.2; head.rotation.y = i ? 0 : 0.7 * approach(gap); });
    else build(k, neck);
  }
}

/** A woodpecker at work on a dead tree. */
function woodpecker(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.pillar(f, 0, -0.5, 0, 0.45, 6.5, '#c9b8a2', 0.26, 7);
  k.beam(f, [0, 4.6, 0], [1.4, 5.8, 0.2], 0.24, '#b9a58d', 0.08);
  k.moving(shifted(f, -0.42, 3.6, 0.2), (s, p) => {
    s.beam(p, [-0.15, -0.45, 0], [-0.2, 0.3, 0], 0.4, '#2b2a33', 0.32);
    s.box(p, -0.38, -0.25, 0, 0.1, 0.5, 0.26, hue.cream);
    s.ball(p, -0.15, 0.5, 0, 0.24, '#2b2a33', 0.24, 6, 4);
    s.box(p, -0.2, 0.62, 0, 0.3, 0.2, 0.3, hue.scarlet);
    s.beam(p, [0, 0.5, 0], [0.36, 0.48, 0], 0.09, hue.gold, 0.03);
  }, (bird, t, gap) => { bird.rotation.z = 0.24 * Math.sin(14 * t) * (0.25 + approach(gap)); });
}

function washing(k: Kit, along: number, x: number) {
  const f = k.ground(along, x), rise = settle(k, f, along + 8, x);
  k.beam(f, [0, -0.4, 0], [0, 3, 0], 0.14, hue.wood);
  k.beam(f, [0, rise - 0.4, -8], [0, rise + 3, -8], 0.14, hue.wood);
  k.beam(f, [0, 2.9, 0], [0, rise + 2.9, -8], 0.04, hue.cream);
  k.moving(shifted(f, 0, 2.85, -4), (s, p) => {
    for (let i = 0; i < 6; i++) {
      const z = -3 + i * 1.2, tint = [hue.scarlet, hue.cream, hue.gold, hue.scarlet, '#fff8e8', hue.petrol][i], y = (rise * -z) / 8;
      s.box(p, 0, y - (i % 2 ? 1.5 : 1), z, 0.05, i % 2 ? 1.5 : 1, i % 2 ? 1 : 0.7, tint);
      if (i % 2 === 0) for (const v of [-1, 1]) s.box(p, 0, y - 0.45, z + v * 0.42, 0.05, 0.4, 0.25, tint);
    }
  }, (line, t) => { line.rotation.z = 0.16 * Math.sin(t * 1.9) + 0.1; });
}

/** Fiddlers on a wooden stage. */
function danceStage(k: Kit) {
  const f = k.ground(0, 15.5, -0.15);
  k.box(f, 0, -1, 0, 7, 1.9, 9, hue.wood);
  k.box(f, 0, 0.9, 0, 7.3, 0.15, 9.3, hue.plank);
  for (const x of [-3.4, 3.4]) for (const z of [-4.3, 4.3]) k.beam(f, [x, 0, z], [x, 4.8, z], 0.16, hue.petrol);
  bunting(k, f, [-3.4, 4.7, 4.3], [3.4, 4.7, 4.3], 0.5);
  bunting(k, f, [-3.4, 4.7, -4.3], [-3.4, 4.7, 4.3], 0.6);
  k.quad(hue.scarlet, f(3.5, 1, -4.3), f(3.5, 1, 4.3), f(3.5, 4.8, 4.3), f(3.5, 4.8, -4.3));
  const fiddler = (s: Parameters<typeof person>[0], p: Frame, z: number, top: string) => {
    person(s, p, 0, z, { top, y: 0, hair: hue.scarlet });
    s.pillar(p, 0, 1.75, z, 0.2, 0.3, hue.red, 0.05, 7);
    s.ball(p, -0.3, 1.3, z + 0.1, 0.2, hue.ochre, 0.12, 6, 3);
    s.beam(p, [-0.3, 1.32, z + 0.2], [-0.45, 1.36, z + 0.7], 0.07, hue.bark);
  };
  k.moving(shifted(f, 0.6, 1.05, 0), (s, p) => { for (let i = 0; i < 3; i++) fiddler(s, p, -2 + i * 2, [hue.petrol, hue.cream, hue.gold][i]); }, (band, t) => { band.rotation.x = 0.045 * Math.sin(6 * t); });
  // Dancers turn round each other in front of the band.
  k.moving(shifted(f, -1.9, 1.05, 1), (s, p) => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; person(s, (x, y, z) => p(x, y, z), 0.8 * Math.cos(a), 0.8 * Math.sin(a), { top: [hue.scarlet, hue.cream, hue.gold, hue.petrol][i], cheer: true }); } }, (dance, t) => { dance.rotation.y = t * 1.1; dance.position.y = Math.abs(Math.sin(t * 5)) * 0.12; });
}

export const valleySights: Sight[] = [
  { name: 'Buck at the forest edge', at: 7670, clear: [open(1, 10, 22)], build: (k) => herd(k, { kind: 'deer', count: 4, x: 13 }) },
  { name: 'Log cabin', at: 7790, clear: [open(-1, 13, 25)], build: (k) => { logCabin(k, k.ground(0, -17, 0.15)); logStack(k, k.ground(-11, -12.5, 0.2)); } },
  {
    name: 'Timber yard', at: 7910, clear: [open(1, 17, 25)],
    build(k) {
      for (const d of [-11, 0, 11]) logStack(k, k.ground(d, 14.5, -0.15), { tiers: d ? 3 : 4 });
      const f = k.ground(-19, 11);
      k.pillar(f, 0, -0.4, 0, 0.75, 1.1, hue.bark, 0.65, 8);
      k.pillar(f, 0, 0.7, 0, 0.6, 0.03, '#dd9855', 0.6, 8);
      k.beam(f, [0.1, 0.8, 0], [-1, 1.9, 0], 0.12, hue.plank);
      k.box(f, 0.1, 0.65, 0, 0.6, 0.4, 0.14, hue.gold);
      person(k, k.ground(-15, 10.5), 0, 0, { top: hue.scarlet, cheer: true });
    },
  },
  { name: 'Timber tractor', at: 8030, clear: [open(-1, 13, 20)], build: (k) => tractor(k, k.ground(-3, -12.8, 0.35), (f) => logStack(k, f, { tiers: 2, length: 5.6 })) },
  { name: 'Woodpecker', at: 8150, clear: [open(1, 9, 22)], build: (k) => { woodpecker(k, -5, 10.8); herd(k, { kind: 'deer', count: 2, x: 14, along: 6 }); } },
  { name: 'Sawmill', at: 8270, clear: [open(-1, 14, 28, 25)], build: (k) => { sawmill(k, k.ground(0, -18.5, 0.1)); logStack(k, k.ground(-15, -13, 0.2)); } },
  { name: 'Lumberjacks’ fire', at: 8400, clear: [open(1, 10, 23)], build: (k) => camp(k, { x: 14, tents: [hue.petrol], people: 4 }) },
  { name: 'Forest chapel', at: 8520, clear: [open(-1, 9, 24, 28)], build: (k) => { forestChapel(k, k.ground(0, -16.5, 0.2)); fence(k, { from: -10, to: 8, x: -10, tint: '#8b5a3c' }); } },
  {
    name: 'Hay by the red gate', at: 8640, clear: [open(1, 16, 30)],
    build(k) { fence(k, { from: -14, to: 14, x: 9.6 }); bales(k, 0, 13, 9); for (const d of [-6, -4]) person(k, k.ground(d, 11.5), 0, 0, { top: d < -5 ? hue.scarlet : hue.petrol, cheer: d < -5 }); },
  },
  {
    name: 'Red barn', at: 8760, clear: [open(-1, 14, 32, 20)],
    build(k) {
      barn(k, k.ground(0, -20, 0.12));
      const silo = k.ground(11, -21);
      k.pillar(silo, 0, -2, 0, 2.6, 13, hue.cream, 2.6, 12);
      for (const y of [2, 5, 8]) k.pillar(silo, 0, y, 0, 2.66, 0.25, hue.stone, 2.66, 12, false);
      k.pillar(silo, 0, 11, 0, 2.8, 2.2, hue.petrol, 0.1, 12);
      fence(k, { from: -18, to: 16, x: -9.6 });
    },
  },
  { name: 'Cattle at the fence', at: 8880, clear: [open(1, 13, 26)], build: (k) => { cattle(k, 13); fence(k, { from: -16, to: 14, x: 9.4, tint: '#8b5a3c' }); } },
  { name: 'Washing day', at: 9000, clear: [open(-1, 18, 27)], build: (k) => { houseRow(k, { count: 2, x: -18, first: 1, along: 6 }); washing(k, -14, -11); } },
  { name: 'Balloons over the fjord', at: 9130, clear: [open(1, 24, 90, 45)], build: (k) => { balloon(k, { x: 40, up: 7, scale: 0.95 }); balloon(k, { x: 76, up: 20, along: 34, scale: 0.8, a: hue.gold, b: hue.petrol, mark: hue.red }); } },
  {
    name: 'Hay tractor', at: 9250, clear: [open(-1, 13, 20)],
    build(k) {
      tractor(k, k.ground(-3, -12.8, 0.35), (f) => { for (let i = 0; i < 6; i++) k.box(f, (i % 2) * 1.3 - 0.65, i > 3 ? 0.95 : 0, -1.8 + ((i >> 1) % 2) * 2.6 + (i > 3 ? 1.2 : 0), 1.25, 0.9, 2.3, i % 3 ? '#e6b95c' : '#f0c86d'); });
      sheep(k, 4, -20, 6);
    },
  },
  {
    name: 'Viewing deck', at: 9370, clear: [open(1, 10, 90, 35)],
    build(k) {
      const f = k.ground(0, 14);
      for (const x of [-3.2, 3.2]) for (const z of [-4, 4]) k.beam(f, [x, -5, z], [x, 0.4, z], 0.3, hue.bark);
      k.box(f, 0, 0.3, 0, 7, 0.3, 9, hue.plank);
      for (const v of [-4.4, 4.4]) k.beam(f, [-3.4, 1.35, v], [3.4, 1.35, v], 0.12, hue.cream);
      k.beam(f, [3.4, 1.35, -4.4], [3.4, 1.35, 4.4], 0.12, hue.cream);
      for (let i = 0; i <= 6; i++) k.beam(f, [3.4, 0.5, -4.4 + i * 1.466], [3.4, 1.35, -4.4 + i * 1.466], 0.09, hue.cream);
      k.box(f, 0.4, 1, -1.5, 1, 0.12, 2.4, hue.wood);
      for (let i = 0; i < 4; i++) person(k, f, 2, -2.5 + i * 1.7, { top: [hue.scarlet, hue.gold, hue.petrol, hue.cream][i], y: 0.6, cheer: i % 2 === 0 });
      flag(k, f, 3.2, 4.2);
      balloon(k, { x: 66, up: 9, along: 30, scale: 0.9, a: hue.petrol, b: hue.gold, mark: hue.red });
    },
  },
  { name: 'Windmill', at: 9500, clear: [open(-1, 14, 32, 30)], build: (k) => { windmill(k, k.ground(0, -21, 0.35)); bales(k, -8, -14, 4); fence(k, { from: -18, to: 14, x: -9.6 }); } },
  {
    name: 'Boathouse on the bank', at: 9630, clear: [open(1, 10, 45)],
    build(k) { house(k, k.ground(4, 16), { w: 6, depth: 7, h: 3.2, wall: hue.red }); for (const d of [-9, -13]) { const f = k.ground(d, 13, 0.5); for (const u of [-1, 1]) k.box(f, u, 0, 0, 0.2, 0.7, 1.5, hue.bark); hull(k, (x, y, z) => f(x, 1.5 - y, z), { length: 5.4, beam: 1.7, side: 0.6, draught: 0.2, tint: d < -10 ? hue.petrol : hue.scarlet }); } },
  },
  {
    name: 'Dragon waypost', at: 9760, clear: [open(-1, 6, 16)],
    build(k) {
      cairn(k, k.ground(4, -11.5), 1.1);
      const f = k.ground(-4, -10.5);
      k.box(f, 0, -0.5, 0, 0.6, 4.2, 0.6, hue.wood);
      for (const y of [0.6, 1.8, 3]) k.box(f, 0, y, 0, 0.68, 0.25, 0.68, y > 1 && y < 2 ? hue.gold : hue.red);
      k.beam(f, [0, 3.6, 0], [-0.3, 4.6, 0.3], 0.6, hue.plank, 0.5);
      k.beam(f, [-0.2, 4.7, 0.2], [-0.2, 4.4, 1.7], 0.55, hue.plank, 0.25);
      for (const v of [-0.22, 0.22]) { k.beam(f, [-0.2 + v, 4.9, 0.1], [-0.2 + v * 2, 5.6, -0.6], 0.18, hue.gold, 0.03); k.glow(() => k.box(f, -0.2 + v * 1.25, 4.72, 0.7, 0.06, 0.16, 0.2, hue.light)); }
      for (let i = 0; i < 4; i++) k.poly(f, i % 2 ? hue.gold : hue.scarlet, [[0.2, 3.4 - i * 0.3, 0], [0.2, 3.2 - i * 0.3, 0], [2 - i * 0.2, 2.9 - i * 0.5, -0.4]]);
    },
  },
  { name: 'Twin balloons', at: 9880, clear: [open(-1, 24, 100, 45)], build: (k) => { balloon(k, { x: -46, up: 6, scale: 0.9, a: hue.gold, b: hue.cream, mark: hue.red }); balloon(k, { x: -80, up: 19, along: 30, scale: 0.8, a: hue.petrol, b: hue.gold, mark: hue.cream }); } },
  { name: 'Viking longhouse', at: 9990, clear: [open(1, 12, 28, 25)], build: (k) => { longhouse(k, k.ground(0, 18.5, -0.15)); for (const d of [-11, -14]) campfire(k, k.ground(d, d < -12 ? 11 : 14.5)); person(k, k.ground(-12.5, 9.8), 0, 0, { top: hue.ochre, cheer: true }); } },
  { name: 'Shield field', at: 10080, clear: [open(1, 10, 20)], build: (k) => { for (let i = 0; i < 4; i++) { const f = k.ground(-9 + i * 6, 11.5); k.beam(f, [0, -0.4, -0.1], [0, 2.6, -0.1], 0.14, hue.wood); diamond(k, f, 0, 1, 0, 1.6, 1.8, [hue.red, hue.petrol, hue.gold, hue.navy][i], i === 2 ? hue.red : hue.cream); flag(k, f, 0.9, -2, { h: 5.2, race: i % 2 === 0 }); } } },
  { name: 'Dragon ship', at: 10170, clear: [open(-1, 26, 85, 60)], build: (k) => { dragonShip(k, -37); gulls(k, k.afloat(8, -40, 0, 19), 6, 11); } },
  { name: 'Rune stones', at: 10290, clear: [open(1, 9, 19)], build: (k) => standingStones(k, 12.5) },
  { name: 'Regatta', at: 10410, clear: [open(-1, 26, 95, 35)], build: (k) => { sail(k, { x: -34, main: hue.scarlet, jib: hue.cream }); sail(k, { x: -62, along: 24, scale: 1.5, main: hue.cream, jib: hue.scarlet }); geese(k, { count: 7, height: 15, heading: -1, span: 1.8 }); } },
  { name: 'Headland beacon', at: 10520, clear: [open(1, 9, 24, 28)], build: (k) => lighthouse(k, k.ground(0, 16), { h: 14, body: '#8a7c80', belt: hue.red, islet: 0 }) },
  { name: 'Farewell balloon', at: 10650, clear: [open(-1, 20, 90, 40)], build: (k) => { balloon(k, { x: -46, up: 5, a: hue.red, b: hue.cream }); gulls(k, k.afloat(-10, -30, 0, 11), 4, 6); buoys(k, -26, 4); } },
  { name: 'White fawn', at: 10780, clear: [open(1, 9, 22)], build: (k) => herd(k, { kind: 'deer', count: 4, x: 13, fawns: 2 }) },
  { name: 'Last ferry', at: 10910, clear: [open(-1, 24, 95, 55)], build: (k) => { ferry(k, -42); gulls(k, k.afloat(-6, -42, 0, 17), 7, 12); } },
  { name: 'Smokehouse', at: 11040, clear: [open(1, 20, 28)], build: (k) => { houseRow(k, { count: 2, x: 18, first: 0, along: 8 }); fishRacks(k, -14, 12.5, 3); } },
  { name: 'Home sail', at: 11105, clear: [open(-1, 14, 80, 30)], build: (k) => { sail(k, { x: -46, along: 8, main: hue.gold, scale: 1.2 }); skerry(k, -8, -50, { r: 6, pines: 3 }); } },
  { name: 'Fishermen on the jetty', at: 11170, clear: [open(-1, 14, 80, 30)], build: (k) => { jetty(k, { along: 0, from: 17, to: 34, side: -1 }); for (const z of [-0.7, 0.7]) { const f = k.afloat(z, -33.5, 0, 0.94); person(k, f, 0, 0, { top: z < 0 ? hue.scarlet : hue.ochre }); k.beam(f, [0.2, 1.1, 0], [3.4, 2.6, z], 0.05, hue.bark); } sail(k, { x: -46, along: 20 }); } },
  { name: 'Harbour market', at: 11300, clear: [open(1, 22, 28)], build: (k) => { stalls(k, { count: 4, x: 11.5, along: -6 }); houseRow(k, { count: 3, x: 20, first: 3 }); } },
  { name: 'Orchard by the lake', at: 11365, clear: [open(-1, 12, 20)], build: (k) => orchard(k, { along: 0, x: -12, rows: 1, perRow: 5, fruit: hue.gold }) },
  { name: 'Teal houses', at: 11430, clear: [open(-1, 18, 25)], build: (k) => { houseRow(k, { count: 2, x: -14.5, first: 2 }); fans(k, { count: 7, side: -1, along: -8 }); } },
  { name: 'Dance on the green', at: 11550, clear: [open(1, 12, 24, 22)], build: (k) => { danceStage(k); fans(k, { count: 6, side: 1, along: -12, x: 7.5 }); } },
  { name: 'Floating sauna', at: 11670, clear: [open(-1, 14, 60, 30)], build: (k) => { sauna(k, -40); jetty(k, { along: 0, from: 17, to: 35, side: -1 }); } },
  { name: 'Ochre row', at: 11780, clear: [open(1, 22, 27)], build: (k) => { houseRow(k, { count: 3, x: 17, first: 1 }); fans(k, { count: 9, side: 1, along: -4 }); } },
  { name: 'Red houses before home', at: 11870, clear: [open(-1, 16, 25)], build: (k) => { houseRow(k, { count: 2, x: -14.5, first: 0 }); fans(k, { count: 9, side: -1, along: -4 }); } },
  { name: 'Finish corridor', at: 11925, clear: [[-20, 18, -13, 13]], build: (k) => { fans(k, { count: 11, side: -1, along: 6 }); fans(k, { count: 11, side: 1 }); } },
  { name: 'Home street', at: 11962, clear: [[-16, 16, -13, 26]], build: (k) => { streetBunting(k, 0, bunting); fans(k, { count: 8, side: 1, along: 8 }); fans(k, { count: 8, side: -1, along: 9 }); houseRow(k, { count: 1, x: 17, first: 2, along: 14 }); } },
];
