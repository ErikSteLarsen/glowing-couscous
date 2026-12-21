import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, dentils, drum, hipped, letters, opening, place, row, taper, type Opening } from './drammen-old-town-parts';

const PLASTER = '#dfd8c6', JOINT = '#cdc5b1', RED = '#a8392f', AWNING = '#ddd0ae', SLATE = '#51565b';
const sash: Opening = { w: 1.25, h: 2.2, trim: '#ece6d8', edge: 0.16, fill: '#46525a', bars: RED, grid: [1, 1], sill: '#ece6d8' };

/** A rounded canvas awning over a window. */
function awning(k: Shapes, f: Frame, x: number, top: number) {
  const steps = [[0, 0], [0.42, -0.12], [0.72, -0.42], [0.86, -0.95]] as const;
  for (let i = 1; i < steps.length; i++) {
    const [a, b] = steps[i - 1], [c, d] = steps[i];
    k.quad(AWNING, f(x - 0.85, top + b, a + 0.1), f(x + 0.85, top + b, a + 0.1), f(x + 0.85, top + d, c + 0.1), f(x - 0.85, top + d, c + 0.1), 1 - i * 0.04);
    for (const s of [-0.85, 0.85]) k.face(AWNING, 0.85, f(x + s, top - 0.95, 0.1), f(x + s, top + b, a + 0.1), f(x + s, top + d, c + 0.1));
  }
}

/** The station of 1866: three floors of pale plaster with red sashes. */
export const stationOld: Landmark = {
  name: 'Drammen stasjon',
  at: [14.7, 89.9],
  base: 2.6,
  replaces: [134395837],
  reach: 28,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.44, 0.898), w = 51.8, d = 14.1, high = 13;
    k.box(f, 0, -3, 0.1, w, high + 3, d, PLASTER);
    for (const [x, span] of [[-22.7, 6.8], [22.7, 6.8], [0, 12]] as const) k.box(f, x, -3, 0.1, span, high + 3, d + 0.9, PLASTER);
    k.box(f, 0, -3, 0.1, w + 0.2, 3.7, d + 1.1, '#aca496');
    hipped(k, f, 0, high, 0.1, w, d + 0.6, 3.6, SLATE, 0.9);
    for (const [i, side] of around(f, w, d, 0, 0.1).entries()) {
      if (i % 2) {
        for (const y of [0.9, 5, 9]) row(k, side.f, [-4, 0, 4], y, { ...sash, arch: 'round', h: 2.5 });
        continue;
      }
      for (const y of [4.3, 8.4]) k.box(side.f, 0, y, 0.25, w, 0.3, 0.75, JOINT);
      for (let y = 1.2; y < 4; y += 0.55) k.box(side.f, 0, y, 0.24, w, 0.05, 0.5, JOINT);
      dentils(k, place(side.f, 0, 0.45), w, high - 0.45, JOINT, 1.1, 0.4);
      for (const s of [-25.6, -19.6, -5.7, 5.7, 19.6, 25.6]) k.box(side.f, s, 0.7, 0.46, 0.5, high - 0.8, 0.14, JOINT);
      for (const [floor, y] of [0.95, 5, 9.1].entries()) {
        for (const x of [-24.3, -21.1, -3.4, 0, 3.4, 21.1, 24.3]) {
          const door = floor === 0 && [-21.1, 0, 21.1].includes(x);
          opening(k, side.f, x, door ? 0.2 : y, { ...sash, w: door ? 1.6 : 1.3, h: door ? 3.3 : 2.6, arch: 'round', fill: door ? '#8f2f28' : sash.fill, out: 0.45 });
        }
        for (const s of [-1, 1]) for (const i2 of [0, 1, 2, 3]) {
          const x = s * (8.4 + i2 * 2.95);
          opening(k, side.f, x, y, sash);
          if (i === 0) awning(k, side.f, x, y + 2.35);
        }
        if (i === 0) for (const x of [-24.3, 3.4, 24.3]) awning(k, place(side.f, 0, 0.45), x, y + 2.7);
      }
    }
    k.box(f, 10, 15.6, 1, 17, 1, 4, '#8d9294');
    for (const x of [-16, -4, 16]) k.box(f, x, 14.5, -2, 1, 3.2, 0.8, '#b0a795');
  },
};

/** The station hall of the 1970s: concrete vaults, a silver canopy and the office block beside it. */
export const stationHall: Landmark = {
  name: 'Drammen stasjon, hallen',
  at: [50.7, 118.5],
  base: 2.3,
  replaces: [134395844],
  reach: 34,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.617, 0.787), concrete = '#beb6a6', glass = '#5a6c73', frame = '#a2432f';
    k.box(f, -7.2, -3, -5.4, 22, 9.6, 18.6, concrete);
    const vaults = 7, step = 22 / vaults;
    for (let i = 0; i < vaults; i++) {
      const x = -18.2 + (i + 0.5) * step, point = (j: number, r: number, z: number) => f(x - Math.cos((j * Math.PI) / 6) * r, 7.1 + Math.sin((j * Math.PI) / 6) * r * 1.1, z);
      for (let j = 0; j < 6; j++) {
        k.quad('#4a4e50', point(j, step / 2, 4.8), point(j + 1, step / 2, 4.8), point(j + 1, step / 2, -15.4), point(j, step / 2, -15.4));
        for (const z of [4.8, -15.4]) {
          k.quad('#d6d0c3', point(j, step / 2, z), point(j + 1, step / 2, z), point(j + 1, step / 2 - 0.28, z), point(j, step / 2 - 0.28, z));
          k.face(glass, 1, f(x, 7.1, z * 0.985), point(j, step / 2 - 0.28, z * 0.985), point(j + 1, step / 2 - 0.28, z * 0.985));
        }
      }
    }
    for (const s of [1, -1]) {
      const side = place(f, -7.2, s > 0 ? 3.95 : -14.75, 0, s);
      k.box(side, 0, s > 0 ? 4.6 : 0.8, 0.06, 21.6, s > 0 ? 2.3 : 6, 0.14, glass);
      for (let i = 0; i <= 14; i++) k.box(side, -10.8 + (i * 21.6) / 14, s > 0 ? 4.6 : 0.8, 0.14, 0.12, s > 0 ? 2.3 : 6, 0.12, frame);
      for (const y of s > 0 ? [4.6, 5.7, 6.8] : [0.8, 2.3, 3.8, 5.3, 6.8]) k.box(side, 0, y, 0.14, 21.6, 0.1, 0.12, frame);
    }
    // Glass front under a canopy with a fat, rounded silver rim.
    k.box(f, 1, 0, 6.6, 40, 3.8, 6, '#5f7178');
    for (let x = -18; x <= 20; x += 2) k.box(f, x, 0, 9.65, 0.12, 3.8, 0.12, '#c4c9ca');
    const rim = [[-19, 2.2], [-20.2, 5.9], [-22.3, 8.7], [-22.8, 11.3], [-21, 14], [-17, 14.6], [-13.7, 12.5], [-4, 12.2], [8, 12.2], [20.1, 12.1], [23.1, 9.9], [25.8, 3.9], [23.8, -0.5]] as const;
    k.poly(f, '#c9cdcc', rim.map(([x, z]) => [x, 4.6, z] as const));
    k.poly(f, '#a7adac', rim.map(([x, z]) => [x, 3.95, z] as const));
    for (let i = 1; i < rim.length; i++) for (const [y, t, tint] of [[3.95, 0.5, '#b4babb'], [4.3, 0.75, '#ccd1d1'], [4.6, 0.5, '#dde0df']] as const) k.beam(f, [rim[i - 1][0], y, rim[i - 1][1]], [rim[i][0], y, rim[i][1]], t, tint);
    drum(k, f, -17.5, 0, 10.2, 2.7, 3.8, '#87989d', 2.7, 12);
    letters(k, f, 'DRAMMEN STASJON', -11, 5.4, 11.6, 0.95, '#f3f4f1');
    k.box(f, -11, 5.1, 11.4, 16, 0.12, 0.12, '#8d9395');

    const b = place(f, 11.7, -2.8), w = 12.6, d = 20.8, high = 17.8;
    k.box(b, 0, -3, 0, w, high + 3, d, '#b5ad9d');
    k.box(b, 0, high, 0, w + 0.2, 0.4, d + 0.2, '#8d8779');
    k.box(b, 0, high, 0.5, 7, 2.4, 8, '#4d4c48');
    for (const side of around(b, w, d)) {
      const n = Math.floor((side.width - 3) / 2);
      for (const y of [6.6, 9.4, 12.2, 15]) for (let i = 0; i < n; i++) opening(k, side.f, (i - (n - 1) / 2) * 2, y, { w: 1.75, h: 1.45, trim: frame, edge: 0.12, bars: frame, grid: [1, 0] });
      for (let x = -side.width / 2 + 0.6; x < side.width / 2; x += 1.2) k.box(side.f, x, 5.6, 0.02, 0.06, high - 5.8, 0.1, '#a49c8c');
    }
    // The bust of Schwartz, who brought the railway to town.
    const bust = place(ground, 25.3, 15.5, -0.8, 0.3);
    k.box(bust, 0, -2, 0, 0.75, 4.1, 0.75, '#2f2c30');
    taper(k, bust, 0, 2.1, 0, 0.8, 0.45, 0.5, 0.35, 0.3, '#6f9f8a');
    k.ball(bust, 0, 2.85, 0, 0.26, '#6f9f8a', 0.34, 6, 4);
  },
};
