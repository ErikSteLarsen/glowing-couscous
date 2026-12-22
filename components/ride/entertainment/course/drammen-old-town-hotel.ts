import type { Landmark } from './drammen-landmark';
import { bays, opening, place, prism, row, span, type Opening, type Spot } from './drammen-old-town-parts';

const BRICK = '#80604e', METAL = '#4a4c50', BAND = '#a8907b';
const room: Opening = { w: 1.7, h: 1.5, trim: '#4b3d36', edge: 0.1, bars: '#4b3d36', grid: [1, 0], sill: BAND };

/** One brick wing: four floors and a sloping metal attic, with windows on the sides that show. */
const wings: readonly { plan: readonly Spot[]; high: number; sides: readonly number[] }[] = [
  { plan: [[-25.4, -13.7], [-24.1, -10.6], [5.5, -9.8], [12.2, -9.3], [5, -26.4], [2.4, -27.5], [-24.6, -16.2]], high: 11.8, sides: [0, 3, 5] },
  { plan: [[-19.2, 12.8], [-17.4, 17.4], [-14.7, 23.6], [14.6, 23.6], [17.5, 16.7], [17, 12.8]], high: 11.3, sides: [0, 1, 2, 3, 5] },
  { plan: [[17, -20.2], [17, 14.6], [19.3, 15.5], [28.7, 9.7], [27.2, 2.7], [20.6, -21]], high: 11.6, sides: [0, 2, 3, 4] },
];

/** The brown brick hotel between the station and the river. No name on it. */
export const brickHotel: Landmark = {
  name: 'Teglhotellet ved stasjonen',
  at: [-132.4, 109.6],
  base: 1.1,
  replaces: [111633149],
  reach: 34,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.738, 0.675);
    prism(k, f, [[-2, -11], [-2, 13.5], [17.5, 13.5], [17.5, -8]], -3, 11.6, '#75808a', METAL);
    prism(k, f, [[-24, -11], [-19.6, 13.2], [-1.8, 13.2], [-1.8, -11]], -3, 5, BRICK, METAL);
    for (const { plan, high, sides } of wings) {
      const middle = [0, 1].map((axis) => plan.reduce((sum, spot) => sum + spot[axis], 0) / plan.length);
      const attic = plan.map(([x, z]) => [middle[0] + (x - middle[0]) * 0.95, middle[1] + (z - middle[1]) * 0.86] as const);
      prism(k, f, plan, -3, high, BRICK, METAL);
      for (let i = 0; i < plan.length; i++) {
        const j = (i + 1) % plan.length, [a, b, c, d] = [plan[i], plan[j], attic[j], attic[i]];
        k.quad(METAL, f(a[0], high, a[1]), f(b[0], high, b[1]), f(c[0], high + 3, c[1]), f(d[0], high + 3, d[1]));
      }
      k.poly(f, METAL, attic.map(([x, z]) => [x, high + 3, z] as const));
      for (const i of sides) {
        const { f: g, width } = span(f, plan[i], plan[(i + 1) % plan.length]), xs = bays(Math.max(1, Math.round(width / 3.2)), width);
        k.box(g, 0, 3.3, 0.02, width, 0.3, 0.14, BAND);
        k.box(g, 0, high - 0.2, 0.02, width + 0.2, 0.3, 0.5, METAL);
        row(k, g, xs, 0.5, { ...room, w: 2.3, h: 2.5 });
        for (const y of [4.2, 6.8, 9.4]) row(k, g, xs, y, room);
      }
    }
    const { f: hall } = span(f, [17, -20.2], [12.2, -9.3]);
    k.box(hall, 0, 0, -1, 11.6, 4.8, 2, '#3c454b');
    k.box(hall, 0, 4.8, -0.4, 12, 0.4, 3.6, METAL);
    for (const x of bays(4, 11)) opening(k, hall, x, 0.3, { w: 2.3, h: 4, fill: '#7f979f', bars: '#2b3033', grid: [1, 1], out: 0.05 });
  },
};
