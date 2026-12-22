import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, band, bays, dentils, drum, grow, hipped, letters, opening, place, pole, prism, row, span, walls, type Opening, type Spot, type Wall } from './drammen-old-town-parts';
import { squareFrame } from './drammen-old-town-square';

const YELLOW = '#ead08a', TAUPE = '#c4aa90', SASH = '#46594f', ROOF = '#3f444b', AWNING = '#2c5a48';
const arched: Opening = { w: 1.75, h: 3.3, arch: 'round', trim: TAUPE, edge: 0.32, bars: SASH, grid: [0, 1] };
const tall: Opening = { w: 1.15, h: 2.4, trim: TAUPE, edge: 0.2, bars: SASH, grid: [1, 1], sill: TAUPE };

/** The two lower floors that run all the way round the exchange. */
function lowerFloors(k: Shapes, f: Frame, w: number, xs: readonly number[], shade = false) {
  k.box(f, 0, -3, 0.06, w, 3.6, 0.3, '#9d9088');
  k.box(f, 0, 4.45, 0.06, w, 0.35, 0.36, TAUPE);
  row(k, f, xs, 0.75, arched);
  row(k, f, xs, 5.5, tall);
  for (const x of xs) k.box(f, x, 8.15, 0.16, 1.7, 0.2, 0.36, TAUPE);
  if (shade) for (const x of xs.slice(-3)) k.quad(AWNING, f(x - 0.8, 8, 0.2), f(x + 0.8, 8, 0.2), f(x + 0.8, 7.2, 1), f(x - 0.8, 7.2, 1));
}
function cornice(k: Shapes, f: Frame, w: number, y: number) {
  k.box(f, 0, y - 0.65, 0.05, w, 0.3, 0.3, TAUPE);
  dentils(k, f, w, y - 0.35, TAUPE, 1.15, 0.45);
}
function lowFront(k: Shapes, { f, width }: Wall, count: number, shade = false) {
  lowerFloors(k, f, width, bays(count, width), shade);
  cornice(k, f, width, 9.5);
}
/** A slim tower on the front with an arched and a square window above the others. */
function risalit(k: Shapes, f: Frame, x: number, eaves: number) {
  const g = place(f, x, 0.45);
  k.box(g, 0, -3, -1.6, 3.9, eaves + 3, 3.2, YELLOW);
  lowerFloors(k, g, 3.9, [0]);
  for (const s of [-1, 1]) k.box(g, s * 1.8, 0.6, 0.05, 0.35, eaves - 1, 0.25, TAUPE);
  opening(k, g, 0, 8.7, { ...tall, h: 1.6, arch: 'round' });
  row(k, g, [-0.42, 0.42], eaves - 2.3, { ...tall, w: 0.62, h: 1.35, sill: undefined, edge: 0.14, grid: [0, 1] });
  cornice(k, g, 3.9, eaves);
  hipped(k, g, 0, eaves, -1.6, 3.9, 3.2, 0.9, ROOF, 0.4);
}
/** A tall front with a row of little attic windows between two risalits. */
function tallFront(k: Shapes, f: Frame, w: number, count: number) {
  const xs = bays(count, w - 8.4);
  lowerFloors(k, f, w, xs);
  row(k, f, xs, 9.85, { ...tall, w: 0.7, h: 1.25, arch: 'round', sill: undefined, grid: [1, 0] });
  letters(k, f, 'DRAMMENS BØRS', 0, 8.75, 0.16, 0.62, '#3b332c');
  cornice(k, f, w, 11.8);
  for (const s of [-1, 1]) risalit(k, f, s * (w / 2 - 2), 13);
}

const BORS = [148, -202] as const;
export const borsen: Landmark = {
  name: 'Drammens Børs',
  at: BORS,
  base: 2.4,
  replaces: [991419281, 991419285, 139886486, 139886480, 139886485],
  reach: 56,
  build(k, ground) {
    const f = squareFrame(ground, BORS);
    const low: Spot[] = [[16.4, -206.9], [16.5, -203.5], [18.8, -201.1], [44.6, -200.6], [44.6, -213], [28, -217.3], [15.2, -217.3]];
    prism(k, f, low, -3, 9.5, YELLOW);
    hipped(k, f, 31, 9.5, -207, 27.6, 12.6, 3.6, ROOF, 0.4);
    k.box(f, 21.6, -3, -231.2, 13.8, 14.8, 28, YELLOW);
    hipped(k, f, 21.6, 11.8, -231.2, 13.8, 28, 4.2, ROOF);
    k.box(f, 54.8, -3, -206.4, 20.4, 14.8, 12.6, YELLOW);
    hipped(k, f, 54.8, 11.8, -206.4, 20.4, 12.6, 4.3, ROOF);
    prism(k, f, [[65, -199.3], [83.4, -198.2], [88.6, -198.6], [89, -203.5], [87.4, -227], [75, -227], [74, -211], [65, -211.4]], -3, 11.2, YELLOW);
    hipped(k, f, 74, 11.2, -205, 17.8, 12.3, 3.9, ROOF, 0.35);
    hipped(k, f, 81.6, 11.2, -217, 12, 20, 3.6, ROOF, 0.3);
    prism(k, f, [[12.6, -255.6], [12.4, -259.3], [14.3, -261.7], [63.8, -268.4], [65.4, -257.1], [64.5, -254], [28, -248], [28, -245], [13.4, -245.2]], -3, 9.5, YELLOW, ROOF);
    prism(k, f, [[28, -249], [64.5, -255], [75.5, -257.8], [76, -227], [62, -211], [28, -217]], -3, 9, '#cbbd98', '#7b7f80');
    const roofline: Spot[] = [[12.8, -246], [12.6, -259], [14.5, -261.4], [63.6, -268], [64.6, -256.4], [27, -250]];
    prism(k, f, grow(roofline, 0.4), 9.4, 9.7, ROOF);
    k.quad(ROOF, f(12.3, 9.7, -261.8), f(64, 9.7, -268.5), f(61, 13.2, -261.8), f(17, 13.2, -255.6));
    k.quad(ROOF, f(27, 9.7, -249.6), f(65, 9.7, -256), f(61, 13.2, -261.8), f(17, 13.2, -255.6));
    k.face(ROOF, 1, f(12.3, 9.7, -261.8), f(17, 13.2, -255.6), f(12.4, 9.7, -245.4), f(12.4, 9.7, -245.4), f(17, 13.2, -255.6), f(27, 9.7, -245.4), f(64, 9.7, -268.5), f(61, 13.2, -261.8), f(65, 9.7, -256));

    const quay = span(f, [18.8, -201.1], [44.6, -200.6]), tail = span(f, [65, -199.3], [81.7, -198.3]);
    lowFront(k, quay, 10, true);
    tallFront(k, place(f, 54.8, -200.1), 20.4, 5);
    lowerFloors(k, tail.f, tail.width, bays(7, tail.width));
    for (const x of bays(7, tail.width)) row(k, tail.f, [x - 0.5, x + 0.5], 8.55, { ...tall, w: 0.72, h: 1.55, arch: 'round', edge: 0.14, sill: undefined, grid: [0, 1] });
    cornice(k, tail.f, tail.width, 11.2);
    // The three-storey corner tower towards the old department store.
    const corner = place(f, 85.4, -201.8, 0.02, 1);
    k.box(corner, 0, -3, 0, 7.4, 16.4, 7, YELLOW);
    hipped(k, corner, 0, 13.4, 0, 7.4, 7, 4, ROOF, 0.6);
    for (const [i, side] of around(corner, 7.4, 7).entries()) {
      cornice(k, side.f, side.width, 13.4);
      if (i > 1) continue;
      lowerFloors(k, side.f, side.width, [-1.7, 1.7]);
      for (const x of [-1.7, 1.7]) {
        row(k, side.f, [x - 0.5, x + 0.5], 8.55, { ...tall, w: 0.72, h: 1.55, arch: 'round', edge: 0.14, sill: undefined });
        opening(k, side.f, x, 10.75, { ...tall, w: 1.2, h: 1.7, arch: 'round', edge: 0.3 });
      }
    }
    const alley = span(f, [88.8, -205.4], [87.4, -227]);
    lowerFloors(k, alley.f, alley.width, bays(7, alley.width));
    tallFront(k, place(f, 14.7, -231.2, -1, 0), 28, 7);
    lowFront(k, span(f, [15.2, -217.3], [16.4, -206.9]), 4);
    lowFront(k, span(f, [12.6, -258], [13.4, -245.2]), 5);
    // Rounded gable windows on the two cut corners by the square.
    for (const [x, z, ox, oz] of [[17.4, -202.2, -1, 1], [13.2, -260.6, -1, -1]] as const) {
      const g = place(f, x, z, ox, oz);
      k.box(g, 0, -3, -0.4, 3.2, 14.2, 1.6, YELLOW);
      opening(k, g, 0, 0.7, { ...arched, out: 0.4 });
      opening(k, g, 0, 5.5, { ...tall, out: 0.4 });
      opening(k, g, 0, 8.6, { ...tall, w: 1.2, h: 1.7, arch: 'round', edge: 0.35, out: 0.4 });
      k.box(g, 0, 11.1, -0.4, 3.7, 0.35, 2.1, TAUPE);
    }
    lowFront(k, span(f, [63.8, -268.4], [15, -261.8]), 13);
    const balcony = place(f, 13.7, -219.2, -1, 0);
    k.box(balcony, 0, 4.7, 0, 3.6, 0.25, 1.4, TAUPE);
    k.box(balcony, 0, 5, 0.6, 3.6, 0.8, 0.14, '#d9c9b0');
    for (const [x, z] of [[26, -209], [50, -209], [60, -209], [22, -240]] as const) k.box(f, x, 11, z, 1.3, 5.6, 0.9, '#b9a58a');
    pole(k, f, 16.6, 12, -219, 6);
    pole(k, f, 40, 11, -208, 7);
  },
};

const PAVILION = [127.3, -137.7] as const;
/** The restaurant on the quay with its swept black tent of a roof. */
export const quayPavilion: Landmark = {
  name: 'Skutebrygga',
  at: PAVILION,
  base: 1.3,
  replaces: [126301740],
  reach: 20,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.504, 0.864), w = 28.6, d = 15.2, peak = [-1.8, 0] as const;
    k.box(f, 0, -3, 0, w + 5, 3.2, d + 4, '#8d7a66');
    k.box(f, 0, 0, 0, w - 5, 3.2, d - 4.6, '#39434a');
    for (const side of around(f, w - 5, d - 4.6)) for (const x of bays(Math.round(side.width / 2.1), side.width)) {
      opening(k, side.f, x, 0.5, { w: 1.7, h: 2.3, fill: '#7f949b', trim: '#3b2a26', edge: 0.12 });
    }
    k.box(f, 0, 0, 0, w - 4.6, 0.75, d - 4.2, '#6d3331');
    const steps = 6;
    const ring = (t: number, u: number, v: number) => {
      const s = 1 - t;
      return f(peak[0] * t + (u * s * w) / 2, 3.3 + 5.6 * (0.24 * t + 0.76 * t ** 2.6), peak[1] * t + (v * s * d) / 2);
    };
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    corners.forEach(([u, v], i) => {
      const [p, q] = corners[(i + 1) % 4];
      for (let j = 0; j < steps; j++) k.quad('#33383d', ring(j / steps, u, v), ring(j / steps, p, q), ring((j + 1) / steps, p, q), ring((j + 1) / steps, u, v), i % 2 ? 0.92 : 1);
    });
    for (const side of around(f, w, d)) k.box(side.f, 0, 3, -0.08, side.width, 0.35, 0.22, '#4f8a63');
    for (const x of [-13.4, -9, -4.5, 0, 4.5, 9, 13.4]) for (const z of [-6.8, 6.8]) k.pillar(f, x, 0, z, 0.1, 3.2, '#4a5257', 0.1, 6);
    for (const x of [-10, -5, 0, 5, 10]) {
      k.pillar(f, x, 0, 8.3, 0.05, 1.2, '#d9d6cc', 0.05, 5);
      k.pillar(f, x, 1.2, 8.3, 0.22, 1.7, '#f4f1e8', 0.04, 6);
    }
  },
};

const CAPJON = [70.8, -293.5] as const;
export const capjon: Landmark = {
  name: 'Capjongården',
  at: CAPJON,
  base: 3.5,
  replaces: [420706517],
  reach: 27,
  build(k, ground) {
    const f = squareFrame(ground, CAPJON), cream = '#eee6d8', red = '#a65645', trim = '#dcd1bf';
    const plan: Spot[] = [[-87, -278.1], [-56.5, -276.5], [-54.6, -276.9], [-53.6, -278.6], [-55.1, -306.4], [-55.4, -310.9], [-66.7, -309.9], [-87, -309.5]];
    prism(k, f, plan, -3, 13.3, cream, '#7a7f80');
    band(k, f, plan, 4.5, 0.35, trim, 0.14);
    band(k, f, plan, 12, 0.35, trim, 0.2);
    band(k, f, plan, 13, 0.5, trim, 0.55);
    const [south, , , east] = walls(f, plan), window: Opening = { w: 1.05, h: 2.3, trim, edge: 0.22, bars: '#3f3a36', grid: [1, 1], sill: trim };
    for (const [side, count, turn] of [[south, 11, 1], [east, 11, 1]] as const) {
      const xs = bays(count, side.width - 1.4);
      k.box(side.f, turn * 0.4, 4.9, 0.03, side.width * 0.6, 7, 0.14, red);
      for (const y of [5.7, 9]) {
        row(k, side.f, xs, y, { ...window, out: 0.1 });
        for (const x of xs) k.box(side.f, x, y + 2.55, 0.2, 1.6, 0.18, 0.4, trim);
      }
      row(k, side.f, xs, 0.8, { ...window, w: 1.7, h: 2.9, arch: 'round', edge: 0.18 });
      dentils(k, place(side.f, 0, 0.1), side.width, 12.4, trim, 0.75, 0.34);
    }
    drum(k, f, -56.6, 13.4, -279, 2.1, 1.1, '#5a4f49', 2.1, 12);
    pole(k, f, -56.6, 14.4, -279, 7);
    k.box(f, -72, 13.3, -295, 18, 2.4, 14, '#8d989c');
  },
};

const ROSTOCK = [51, -242] as const;
/** The 1936 functionalist corner with its ribbon windows, and its younger neighbour by the river. */
export const rostock: Landmark = {
  name: 'Rostockgården',
  at: ROSTOCK,
  base: 3,
  replaces: [991419264, 420707662],
  reach: 34,
  build(k, ground) {
    const f = squareFrame(ground, ROSTOCK), wall = '#85898a', pane = '#46545d', frame = '#c9cccb';
    const old: Spot[] = [[-77.5, -253.1], [-62.7, -245.4], [-51.5, -243.4], [-52.4, -258.6], [-53.1, -261.1], [-54.8, -262.9], [-57.2, -263.6], [-77.4, -264.5]];
    const young: Spot[] = [[-76.5, -223.3], [-76.4, -209.5], [-50.4, -208.4], [-49.7, -209.3], [-51.5, -243.4], [-62.7, -245.4], [-63.3, -252.6], [-77.3, -253.1]];
    for (const [plan, high, tint] of [[old, 14, wall], [young, 16.4, '#6f7376']] as const) {
      prism(k, f, plan, -3, high, tint, '#6a6d6d');
      band(k, f, plan, high - 0.3, 0.45, '#5d6163', 0.15);
      band(k, f, plan, 0.6, 2.9, pane, 0.05);
      for (let y = 5; y < high - 2; y += 3.35) {
        band(k, f, plan, y, 1.7, pane, 0.06);
        for (const side of walls(f, plan)) if (side.width > 3) for (const x of bays(Math.round(side.width / 1.7), side.width)) k.box(side.f, x, y, 0.05, 0.12, 1.7, 0.16, frame);
      }
    }
    k.box(f, -64, 16.4, -226, 14, 2.4, 18, '#7b8082');
  },
};
