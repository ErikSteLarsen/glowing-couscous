import { breakfastBits, clockBits, deskBits, kilnBits, lanternBoat, moonBits, orchestraBits, quayBits, seaBits, type Trinket } from './delivery-ground-worlds';
import { posed } from './delivery-land-and-sea-tools';
import { chain, plate, type Spot } from './delivery-toolbox';
import type { Sight } from './land';

/** A stretch of one world to fill: a thing every `step` metres, between `near` and `far` metres out on each side. */
type Stretch = { from: number; to: number; step: number; build: Trinket; left?: readonly [near: number, far: number]; right?: readonly [near: number, far: number] };

const stretches: Stretch[] = [
  { from: 20, to: 860, step: 24, build: deskBits },
  { from: 205, to: 300, step: 14, build: deskBits },
  { from: 930, to: 1780, step: 26, build: seaBits },
  { from: 1445, to: 1665, step: 14, build: seaBits },
  { from: 1815, to: 2690, step: 26, build: breakfastBits },
  { from: 2610, to: 2695, step: 13, build: breakfastBits },
  { from: 2720, to: 3590, step: 26, build: orchestraBits },
  { from: 3240, to: 3465, step: 13, build: orchestraBits },
  { from: 3615, to: 4485, step: 15, build: kilnBits, left: [10, 15], right: [10, 19] },
  { from: 5425, to: 6295, step: 24, build: moonBits },
  { from: 5855, to: 6065, step: 13, build: moonBits },
  { from: 6310, to: 7190, step: 15, build: quayBits, right: [9.8, 12.5] },
  { from: 7225, to: 8085, step: 28, build: clockBits },
  { from: 7995, to: 8095, step: 13, build: clockBits },
];

/** Whether something 3 m around this spot would stand where another sight already is. */
const taken = (sights: readonly Sight[], at: number, x: number) => sights.some((sight) => sight.clear?.some(([before, after, left, right]) =>
  at + 3 > sight.at + before && at - 3 < sight.at + after && x + 3 > left && x - 3 < right));

function scatter(sights: Sight[], { from, to, step, build, left = [10.5, 16], right = [10.5, 16] }: Stretch) {
  for (let n = 0, at = from; at < to; n++, at += step) {
    // The sides take turns, and the other one is tried when something already stands there.
    for (const side of [n % 2 ? 1 : -1, n % 2 ? -1 : 1]) {
      const [near, far] = side < 0 ? left : right;
      const x = side * (near + (far - near) * ((n * 0.618) % 1));
      if (taken(sights, at, x)) continue;
      const scale = 1.15 + 0.3 * ((n * 0.37) % 1);
      sights.push({
        name: 'Little things', at, clear: [[-3.5, 3.5, x - 3.5, x + 3.5]],
        build: (k) => build(k, posed(k.ground(0, x, -0.25 * side), [0, 0, 0], { scale }), n),
      });
      break;
    }
  }
}

/**
 * Where Pip has just been: a silvery trail wandering off the shoulder, ending at a peg with a little
 * tangerine shell and a dropped stamp. It turns up in every world, so the courier can be followed round.
 */
const trail = (at: number, side: -1 | 1): Sight => ({
  name: 'Pip went this way', at, clear: [[-2, 17, side < 0 ? -18 : 8, side < 0 ? -8 : 18]],
  build(k) {
    const point = (i: number, edge: number) => k.ground(i * 1.2, side * (9 + i * 0.42 + 1.1 * Math.sin(i * 0.9) + edge), 0, 0.1)(0, 0, 0);
    for (let i = 0; i < 12; i++) {
      const width = (n: number) => 0.2 + n * 0.055;
      k.quad(i % 2 ? '#c9fbe4' : '#a9f0d2', point(i, -width(i)), point(i, width(i)), point(i + 1, width(i + 1)), point(i + 1, -width(i + 1)));
    }
    const peg = k.ground(15.4, side * 15, -0.25 * side);
    k.beam(peg, [0, -0.4, 0], [0, 1.6, 0], 0.22, '#8a5a44');
    plate(k, peg, [0, 2.4, 0], 1, 0.4, '#ff7544', 11);
    const spiral: Spot[] = Array.from({ length: 12 }, (_, i) => [(0.08 + i * 0.07) * Math.cos(i * 0.9), 2.4 + (0.08 + i * 0.07) * Math.sin(i * 0.9), 0.26]);
    chain(k, peg, spiral, 0.1, '#fff1ca', 0.18);
    k.pillar(peg, 0, 3.35, 0, 0.45, 0.35, '#3655cb', 0.35, 8);
    k.box(peg, -0.5, 3.35, 0, 0.5, 0.08, 0.55, '#2c46ab');
    const stamp = k.ground(12, side * 12.2, 0.4);
    k.box(stamp, 0, -0.1, 0, 1.3, 0.24, 1.6, '#fff1ca');
    k.box(stamp, 0, 0.14, 0, 0.9, 0.04, 1.2, '#3655cb');
  },
});

const trails: ReadonlyArray<readonly [at: number, side: -1 | 1]> = [
  [110, 1], [610, -1], [1240, -1], [1720, 1], [2240, 1], [2905, 1], [3150, -1], [3700, -1], [4220, 1],
  [5420, -1], [5960, 1], [6385, 1], [6975, 1], [7430, -1], [8060, -1], [8550, -1],
];

/** Small boats with lanterns on the harbour canal. */
const boats = [6345, 6520, 6610, 6745, 6880, 7095].map((at, n): Sight => ({
  name: 'Lantern boat', at, clear: [[-5, 5, 24, 36]], build: (k) => lanternBoat(k, 0, 26 + (n % 3) * 3, n),
}));

/** The landmarks and fringe of the map, with the small things on the ground between them. */
export function withGroundLife(sights: readonly Sight[]): Sight[] {
  const all = [...sights];
  // Boats and Pip's trail take their places first, so the scattered things keep out of them.
  all.push(...boats.filter((boat) => !taken(sights, boat.at, 30)), ...trails.map(([at, side]) => trail(at, side)));
  for (const stretch of stretches) scatter(all, stretch);
  return all;
}
