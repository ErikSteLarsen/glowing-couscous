import type { Frame, Shapes } from '../kit';
import { band, bays, clock, cross, dentils, drum, hipped, letters, opening, place, prism, row, taper, type Opening, type Spot } from '../drammen-old-town-parts';
import type { Landmark } from '../town-landmark';

// Lillehammer kirke: red brick, pale grey slate, a dark spire over four clock gables at the west end.
const BRICK = '#b5705a', DEEP = '#985644', PALE = '#d9d3c6', SLATE = '#a4abb0', LEAD = '#3b4048', PLINTH = '#cdcbc3';
const church: Opening = { w: 1.35, h: 3.9, arch: 'round', trim: PALE, edge: 0.2, fill: '#35424c', bars: '#6f787c', grid: [1, 3], sill: PALE };
const lancet: Opening = { w: 0.75, h: 2.9, arch: 'point', trim: PALE, edge: 0.16, fill: '#2b2a2c' };

/** A steep roof whose ridge runs along x, between brick gables with pale copings. */
function gabled(k: Shapes, f: Frame, x0: number, x1: number, half: number, eaves: number, ridge: number, ends: readonly number[] = [x0, x1]) {
  const drop = ((ridge - eaves) * 0.45) / half;
  for (const s of [-1, 1]) k.quad(SLATE, f(x0, ridge, 0), f(x1, ridge, 0), f(x1, eaves - drop, s * (half + 0.45)), f(x0, eaves - drop, s * (half + 0.45)), s > 0 ? 1 : 0.9);
  k.beam(f, [x0, ridge + 0.05, 0], [x1, ridge + 0.05, 0], 0.25, LEAD);
  for (const x of ends) {
    k.poly(f, BRICK, [[x, eaves, -half], [x, eaves, half], [x, ridge, 0]]);
    for (const s of [-1, 1]) k.beam(f, [x, eaves + 0.1, s * (half + 0.3)], [x, ridge + 0.35, 0], 0.42, PALE);
  }
}
/** A stepped buttress against a wall frame. */
function buttress(k: Shapes, f: Frame, x: number, h: number) {
  k.box(f, x, -1, 0.3, 0.65, h * 0.6 + 1, 0.6, BRICK, 0.96);
  k.box(f, x, h * 0.6, 0.18, 0.55, h * 0.4, 0.36, BRICK, 0.96);
  k.box(f, x, h * 0.6, 0.34, 0.75, 0.2, 0.7, PALE);
  k.box(f, x, h, 0.2, 0.7, 0.3, 0.5, PALE);
}
function pinnacle(k: Shapes, f: Frame, x: number, z: number, from: number, to: number) {
  k.box(f, x, from, z, 0.8, to - from, 0.8, BRICK);
  k.box(f, x, to, z, 1, 0.25, 1, PALE);
  taper(k, f, x, to + 0.25, z, 0.9, 0.9, 0.9, 0, 0, LEAD);
}

function tower(k: Shapes, f: Frame) {
  const w = 7.2, t = place(f, -16.7, 0);
  k.box(t, 0, -3, 0, w, 25.8, w, BRICK);
  for (const [y, h, out] of [[0, 1, 0.3], [9.4, 0.4, 0.5], [17.2, 0.35, 0.5], [22.5, 0.35, 0.6]] as const) k.box(t, 0, y, 0, w + out, h, w + out, PALE);
  for (const [i, [ox, oz]] of ([[-1, 0], [0, 1], [1, 0], [0, -1]] as const).entries()) {
    const side = place(t, (ox * w) / 2, (oz * w) / 2, ox, oz);
    for (const s of [-1, 1]) k.box(side, s * (w / 2 - 0.35), 0, 0.2, 0.75, 22.5, 0.4, BRICK, 0.93);
    // The tall blind panel with its small windows, under a corbelled frieze.
    k.quad(DEEP, side(-2.1, 10.4, 0.07), side(2.1, 10.4, 0.07), side(2.1, 16, 0.07), side(-2.1, 16, 0.07));
    for (const x of [-0.7, 0.7]) k.box(side, x, 10.4, 0.14, 0.3, 5.6, 0.2, BRICK);
    row(k, side, [-1.4, 0, 1.4], 12.6, { w: 0.6, h: 1.7, arch: 'round', trim: PALE, edge: 0.1, fill: '#2f333a', out: 0.05 });
    dentils(k, side, w - 1.4, 16.45, PALE, 0.75, 0.3);
    row(k, side, [-1.7, -0.55, 0.55, 1.7], 17.9, lancet);
    // A steep gable with the clock on every face.
    k.poly(side, BRICK, [[-w / 2, 22.8, 0.02], [w / 2, 22.8, 0.02], [0, 28, 0.02]]);
    for (const s of [-1, 1]) {
      k.beam(side, [s * (w / 2 + 0.2), 22.7, 0.2], [0, 28.3, 0.2], 0.4, PALE);
      k.quad(LEAD, side(s * (w / 2 + 0.2), 22.9, 0.1), side(0, 28.4, 0.1), side(0, 28.4, -w / 2), side(s * (w / 2 + 0.2), 22.9, 0));
    }
    clock(k, side, 0, 24.7, 0.95);
    k.ball(side, 0, 28.6, 0.1, 0.25, LEAD, 0.45, 5, 3);
    if (i === 0) {
      opening(k, side, 0, 0, { w: 3.3, h: 6, arch: 'point', trim: DEEP, edge: 0.7, fill: BRICK, out: 0.1 });
      opening(k, side, 0, 0, { w: 2.5, h: 5, arch: 'point', trim: PALE, edge: 0.14, fill: '#4e2f24', bars: '#2f1c16', grid: [3, 1], out: 0.2 });
    }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) pinnacle(k, t, x * 3.45, z * 3.45, 22.5, 24.2);
  // The spire: eight slate sides, broad at the foot.
  drum(k, t, 0, 23, 0, 3.5, 6, LEAD, 2.45);
  drum(k, t, 0, 29, 0, 2.45, 23, LEAD, 0.14);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    k.beam(t, [Math.cos(a) * 2.47, 29, Math.sin(a) * 2.47], [Math.cos(a) * 0.14, 52, Math.sin(a) * 0.14], 0.12, '#59606a', 0.05);
  }
  k.ball(t, 0, 52.3, 0, 0.45, LEAD);
  k.beam(t, [0, 52.3, 0], [0, 55.5, 0], 0.14, LEAD);
  k.box(t, 0.35, 53.8, 0, 1.3, 0.35, 0.08, LEAD);
  cross(k, t, 0, 54.8, 0, 0.9, LEAD);
  // Low stair wings on both sides of the tower.
  for (const s of [-1, 1]) {
    k.box(f, -16.7, -3, s * 4.95, 6.6, 10.6, 2.7, BRICK);
    k.box(f, -16.7, 0, s * 4.95, 6.8, 1, 2.9, PLINTH);
    k.box(f, -16.7, 7.4, s * 4.95, 6.9, 0.35, 3, PALE);
    k.quad(SLATE, f(-20.1, 7.7, s * 6.5), f(-13.3, 7.7, s * 6.5), f(-13.3, 10, s * 3.6), f(-20.1, 10, s * 3.6));
    for (const x of [-20, -13.4]) k.poly(f, BRICK, [[x, 7.6, s * 3.6], [x, 7.6, s * 6.3], [x, 9.9, s * 3.6]]);
    const west = place(f, -20, s * 4.95, -1, 0), flank = place(f, -16.7, s * 6.3, 0, s);
    opening(k, west, 0, 2, { ...church, w: 0.7, h: 2 });
    opening(k, west, 0, 5.2, { ...church, w: 0.7, h: 1.5, grid: [0, 1] });
    row(k, flank, [-1.5, 1.5], 2, { ...church, w: 0.8, h: 2.2 });
    row(k, flank, [-1.5, 1.5], 5.1, { ...church, w: 0.6, h: 1.4, grid: [0, 1] });
  }
}

const kirke: Landmark = {
  name: 'Lillehammer kirke',
  at: [-125, 397.1],
  base: 184.2,
  replaces: [125454938],
  reach: 24,
  build(k, ground) {
    // x runs along the nave towards the choir (east-north-east), z to the south.
    const f = place(ground, 0, 0, 0.2742, 0.9616);
    const half = 8.75, eaves = 7.7, ridge = 15.8;
    k.box(f, -0.4, -3, 0, 26, eaves + 3, half * 2, BRICK);
    k.box(f, -0.4, -3, 0, 26.3, 3.9, half * 2 + 0.3, PLINTH);
    gabled(k, f, -13.4, 12.6, half, eaves, ridge);
    for (const s of [-1, 1]) {
      const side = place(f, -0.4, s * half, 0, s), x = (u: number) => u * s;
      k.box(side, 0, eaves - 0.55, 0.12, 26, 0.3, 0.25, PALE);
      dentils(k, side, 26, eaves - 0.95, DEEP, 0.8, 0.32);
      for (const u of [-5.9, -2.1, 1.7, 5.5, 9.3]) opening(k, side, x(u), 2.2, church);
      for (const u of [-7.8, -4, -0.2, 3.6, 7.4, 11.2, 12.8]) buttress(k, side, x(u), eaves - 1.3);
      // The gabled bay next to the tower, with its big pointed window.
      const bay = place(side, x(-10.4), 0.35);
      k.box(bay, 0, -3, -0.2, 4.4, eaves + 3.4, 0.4, BRICK);
      k.poly(bay, BRICK, [[-2.2, eaves + 0.4, 0], [2.2, eaves + 0.4, 0], [0, eaves + 4.2, 0]]);
      for (const t of [-1, 1]) {
        k.beam(bay, [t * 2.45, eaves + 0.2, 0.15], [0, eaves + 4.5, 0.15], 0.38, PALE);
        k.quad(SLATE, bay(t * 2.45, eaves + 0.3, 0), bay(0, eaves + 4.5, 0), bay(0, eaves + 4.5, -4.4), bay(t * 2.45, eaves + 0.3, -1));
        buttress(k, bay, t * 2.3, eaves - 0.6);
      }
      opening(k, bay, 0, 5.1, { ...church, w: 1.9, h: 4.6, arch: 'point', grid: [2, 2] });
      row(k, bay, [-0.75, 0.75], 1.5, { ...church, w: 0.8, h: 2 });
      pinnacle(k, f, 12.6, s * (half - 0.1), eaves - 0.5, 11.2);
    }
    // The choir: lower than the nave, closed by a five-sided apse.
    const apse: Spot[] = [[12.4, -4.6], [17.8, -4.6], [20.6, -1.7], [20.6, 1.7], [17.8, 4.6], [12.4, 4.6]];
    prism(k, f, apse, -3, 8.3, BRICK);
    band(k, f, apse, -0.3, 1.2, PLINTH);
    band(k, f, apse, 7.7, 0.35, PALE, 0.2);
    for (let i = 0; i + 1 < apse.length; i++) {
      const [a, b] = [apse[i], apse[i + 1]];
      k.face(SLATE, i % 2 ? 0.92 : 1, f(a[0], 8.2, a[1] * 1.08), f(b[0] + (b[0] > 13 ? 0.3 : 0), 8.2, b[1] * 1.08), f(15.6, 12.4, 0));
      k.beam(f, [b[0], 8.25, b[1] * 1.08], [15.6, 12.45, 0], 0.16, LEAD);
    }
    k.quad(SLATE, f(12.4, 8.2, -5), f(12.4, 12.4, 0), f(15.6, 12.4, 0), f(12.4, 8.2, -5));
    k.quad(SLATE, f(12.4, 8.2, 5), f(12.4, 12.4, 0), f(15.6, 12.4, 0), f(12.4, 8.2, 5));
    opening(k, place(f, 20.6, 0, 1, 0), 0, 3, { ...church, w: 1.2, h: 3.4 });
    for (const s of [-1, 1]) {
      opening(k, place(f, 19.2, s * 3.15, 0.72, s * 0.7), 0, 3, { ...church, w: 1.1, h: 3.2 });
      opening(k, place(f, 15.2, s * 4.6, 0, s), -0.3, 5.2, { ...church, w: 1.4, h: 1.9, grid: [1, 0] });
      // Sacristy and porch in the corners beside the choir.
      const annex: Spot[] = [[12.6, 4.5 * s], [19, 4.5 * s], [19, 6.2 * s], [16.3, 8.9 * s], [12.6, 8.9 * s]];
      prism(k, f, annex, -3, 4, BRICK);
      band(k, f, annex, -0.3, 1, PLINTH);
      band(k, f, annex, 3.7, 0.3, PALE, 0.25);
      for (let i = 0; i < annex.length; i++) {
        const [a, b] = [annex[i], annex[(i + 1) % annex.length]];
        k.face(SLATE, i % 2 ? 0.9 : 1, f(a[0], 4.05, a[1]), f(b[0], 4.05, b[1]), f(14.6, 6, 5.6 * s));
      }
      const front = place(f, 14.6, s * 8.9, 0, s);
      opening(k, front, -0.9, 0.2, { w: 1, h: 2.5, arch: 'round', trim: PALE, edge: 0.16, fill: '#4e2f24' });
      opening(k, front, 0.9, 1.3, { ...church, w: 0.9, h: 1.6, grid: [1, 0] });
    }
    tower(k, f);
  },
};

// Kulturhuset Banken: ochre stone and red brick, two pedimented fronts and a copper dome.
const OCHRE = '#d3b47a', LIGHT = '#e2ca98', SHADOW = '#ac915f', RED = '#a45d55', COPPER = '#67a393', PATINA = '#4d8576', TIN = '#6b4a44', IRON = '#2c2e31';
const sash: Opening = { w: 1.25, h: 2.3, trim: OCHRE, edge: 0.2, fill: '#2c3a40', bars: '#4b5a52', grid: [1, 1], sill: LIGHT };

/** A level stripe on a wall frame. */
function stripe(k: Shapes, f: Frame, w: number, y: number, h: number, tint: string, out = 0.06) {
  k.quad(tint, f(-w / 2, y, out), f(w / 2, y, out), f(w / 2, y + h, out), f(-w / 2, y + h, out));
}
/** The cornice with its blocks under a flat eave. */
function cornice(k: Shapes, f: Frame, w: number, top: number) {
  k.box(f, 0, top - 0.75, 0.1, w + 0.1, 0.3, 0.25, LIGHT);
  dentils(k, f, w, top - 0.45, OCHRE, 0.65, 0.25);
  k.box(f, 0, top - 0.2, 0.3, w + 0.5, 0.35, 0.65, LIGHT);
}
/** The two storeys of the long wings: striped below, plain brick above. */
function wingFront(k: Shapes, f: Frame, w: number, xs: readonly number[], door?: number) {
  stripe(k, f, w, -0.2, 1.5, OCHRE);
  for (let y = 1.85; y < 4.6; y += 0.7) stripe(k, f, w, y, 0.28, OCHRE);
  k.box(f, 0, 4.75, 0.08, w, 0.55, 0.2, OCHRE);
  stripe(k, f, w, 8.05, 0.22, OCHRE);
  cornice(k, f, w, 9.5);
  for (const [i, x] of xs.entries()) {
    if (x === door) {
      opening(k, f, x, 0, { w: 1.5, h: 3.5, trim: OCHRE, edge: 0.45, fill: '#4a2f22', bars: '#2d1d16', grid: [1, 1] });
      k.box(f, x, 3.95, 0.14, 2.6, 0.8, 0.2, LIGHT);
      letters(k, f, 'BANKEN', x, 4.12, 0.28, 0.42, '#3a2c20');
    } else opening(k, f, x, 1.7, { ...sash, h: 2.6 });
    opening(k, f, x, 5.75, sash);
    // Pediments over the upper windows, pointed and round by turns.
    k.box(f, x, 8.15, 0.16, 2, 0.14, 0.3, LIGHT);
    const crown = i % 3 === 1 ? [[-0.95, 8.29], [0.95, 8.29], [0.7, 8.7], [0.3, 8.9], [-0.3, 8.9], [-0.7, 8.7]] : [[-0.95, 8.29], [0.95, 8.29], [0, 9]];
    k.poly(f, LIGHT, crown.map(([u, v]) => [x + u, v, 0.14] as const));
  }
  for (const s of [-1, 1]) k.beam(f, [s * (w / 2 - 0.25), 0, 0.16], [s * (w / 2 - 0.25), 8.8, 0.16], 0.13, IRON);
}
/** One of the two pedimented fronts of the corner hall. */
function front(k: Shapes, f: Frame, w: number) {
  k.quad(OCHRE, f(-w / 2, -0.5, 0.04), f(w / 2, -0.5, 0.04), f(w / 2, 12.7, 0.04), f(-w / 2, 12.7, 0.04));
  for (let y = 0.9; y < 5; y += 0.55) stripe(k, f, w, y, 0.09, SHADOW);
  k.box(f, 0, 5.1, 0.18, w + 0.3, 0.55, 0.45, LIGHT);
  const xs = bays(3, w - 1.2);
  row(k, f, xs, 1.7, { ...sash, w: 1.45, h: 2.7 });
  row(k, f, xs, 6.4, { w: 1.4, h: 4.1, arch: 'round', trim: LIGHT, edge: 0.3, fill: '#2b373e', bars: '#55625a', grid: [1, 2], sill: LIGHT, out: 0.04 });
  for (const x of bays(4, ((w - 0.8) * 4) / 3)) {
    // The banded piers of the ground floor carry the columns.
    k.box(f, x, -0.5, 0.14, 1, 5.6, 0.24, OCHRE);
    for (let y = 0.9; y < 5; y += 0.55) k.box(f, x, y, 0.16, 1.04, 0.09, 0.24, SHADOW);
    k.box(f, x, 5.65, 0.22, 0.7, 5.6, 0.35, LIGHT);
    k.box(f, x, 11.05, 0.28, 1, 0.45, 0.5, LIGHT);
    k.box(f, x, 5.65, 0.28, 0.95, 0.4, 0.5, OCHRE);
  }
  cornice(k, f, w, 12.6);
  k.poly(f, OCHRE, [[-w / 2, 12.7, 0.3], [w / 2, 12.7, 0.3], [0, 15.4, 0.3]]);
  k.poly(f, SHADOW, [[-w / 2 + 1.5, 13.05, 0.37], [w / 2 - 1.5, 13.05, 0.37], [0, 14.6, 0.37]]);
  for (const s of [-1, 1]) {
    k.beam(f, [s * (w / 2 + 0.3), 12.75, 0.45], [0, 15.6, 0.45], 0.4, LIGHT);
    k.quad(TIN, f(s * (w / 2 + 0.4), 12.95, 0.6), f(0, 15.85, 0.6), f(0, 15.85, -4), f(s * (w / 2 + 0.4), 12.95, -4));
  }
}
/** The red brick corners between the two fronts. */
function corner(k: Shapes, f: Frame, w: number) {
  stripe(k, f, w, -0.5, 5.6, OCHRE, 0.04);
  for (let y = 0.9; y < 5; y += 0.55) stripe(k, f, w, y, 0.09, SHADOW);
  k.box(f, 0, 5.1, 0.14, w, 0.55, 0.3, LIGHT);
  stripe(k, f, w, 8.3, 0.35, OCHRE);
  stripe(k, f, w, 10.2, 1.5, OCHRE);
  stripe(k, f, w - 0.8, 10.45, 0.9, LIGHT, 0.09);
  cornice(k, f, w, 12.6);
  if (w < 4) return;
  // One window below and the small carved tablet with its gable above.
  opening(k, f, 0, 1.7, { ...sash, w: 1.45, h: 2.7, out: 0.1 });
  k.box(f, 0, 7.4, 0.14, 1.2, 0.8, 0.2, LIGHT);
  k.poly(f, LIGHT, [[-0.85, 8.65, 0.2], [0.85, 8.65, 0.2], [0, 9.35, 0.2]]);
}

function dome(k: Shapes, f: Frame) {
  drum(k, f, 0, 12.6, 0, 6.4, 3, PATINA);
  drum(k, f, 0, 15.5, 0, 6.7, 0.4, COPPER);
  const profile = [[15.9, 6.3], [17.6, 5.95], [19, 5.1], [20.1, 3.9], [20.8, 2.55]] as const;
  for (let i = 0; i + 1 < profile.length; i++) drum(k, f, 0, profile[i][0], 0, profile[i][1], profile[i + 1][0] - profile[i][0], COPPER, profile[i + 1][1], 16);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    for (let j = 0; j + 1 < profile.length; j++) {
      const [y, r] = profile[j], [y2, r2] = profile[j + 1];
      k.beam(f, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * r2, y2, Math.sin(a) * r2], 0.2, PATINA);
    }
    const b = (i * Math.PI) / 4, eye = place(f, Math.cos(b) * 6.05, Math.sin(b) * 6.05, Math.cos(b), Math.sin(b));
    k.box(eye, 0, 16.5, -0.45, 1.25, 1.25, 0.9, PATINA);
    opening(k, eye, 0, 16.65, { w: 0.7, h: 0.95, arch: 'round', trim: COPPER, edge: 0.18, fill: '#27333a' });
  }
  k.box(f, 0, 20.8, 0, 4.8, 0.35, 4.8, PATINA);
  k.box(f, 0, 21.15, 0, 3.4, 0.9, 3.4, COPPER);
  k.box(f, 0, 22.05, 0, 4.1, 0.3, 4.1, PATINA);
  // The onion knob and the vane dated 1895.
  drum(k, f, 0, 22.35, 0, 0.75, 0.45, COPPER, 1.05);
  drum(k, f, 0, 22.8, 0, 1.05, 0.6, COPPER, 0.35);
  k.ball(f, 0, 23.7, 0, 0.45, PATINA);
  k.beam(f, [0, 23.8, 0], [0, 28, 0], 0.12, IRON);
  k.ball(f, 0, 24.9, 0, 0.25, IRON);
  k.box(f, 0.3, 26.4, 0, 1.7, 0.14, 0.06, IRON);
  k.box(f, 0.65, 26.6, 0, 0.9, 0.5, 0.05, IRON);
}

const banken: Landmark = {
  name: 'Kulturhuset Banken',
  at: [-65.8, 186.3],
  base: 180.5,
  replaces: [124127599],
  reach: 29,
  build(k, ground) {
    // x runs east-north-east up Bankgata, z south along the long wing.
    const f = place(ground, 0, 0, 0.289, 0.957);
    const hall: Spot[] = [[-8.9, -17.8], [3.1, -17.8], [3.1, -15.3], [8, -15.3], [8, -2.5], [-13.2, -2.5], [-13.2, -15.3], [-8.9, -15.3]];
    prism(k, f, hall, -3, 12.7, RED, TIN);
    band(k, f, hall, -3, 3.8, '#9b857a', 0.14);
    front(k, place(f, -2.9, -17.8, 0, -1), 12);
    front(k, place(f, -13.2, -8.9, -1, 0), 12.8);
    opening(k, place(f, -2.9, -17.8, 0, -1), 0, 0, { w: 1.6, h: 3.9, trim: OCHRE, edge: 0.3, fill: '#3b2a22', out: 0.12 });
    corner(k, place(f, -11.05, -15.3, 0, -1), 4.3);
    corner(k, place(f, -8.9, -16.55, -1, 0), 2.5);
    corner(k, place(f, 3.1, -16.55, 1, 0), 2.5);
    corner(k, place(f, 5.55, -15.3, 0, -1), 4.9);
    corner(k, place(f, -12.75, -2.5, 0, 1), 0.9);
    dome(k, place(f, -2.9, -9.2));

    // The long wing along the square, and the plainer wing up the hill.
    k.box(f, -4.35, -3, 10.6, 15.9, 12.5, 26.2, RED);
    hipped(k, f, -4.35, 9.55, 10.6, 15.9, 26.2, 1.5, TIN, 0.4);
    k.box(f, 15.05, -3, -8.6, 14.1, 12.5, 12.2, RED);
    hipped(k, f, 15.05, 9.55, -8.6, 14.1, 12.2, 1.6, TIN, 0.4);
    wingFront(k, place(f, -12.3, 10.6, -1, 0), 26.2, [-11, -8.1, -5.2, -0.9, 2.5, 5.9, 10.6], -8.1);
    wingFront(k, place(f, -4.35, 23.7, 0, 1), 15.9, [-4.6, 4.6]);
    const yard = place(f, 3.6, 10.6, 1, 0), north = place(f, 15.05, -14.7, 0, -1), east = place(f, 22.1, -8.6, 1, 0);
    cornice(k, yard, 26.2, 9.5);
    row(k, yard, bays(6, 25), 1.8, sash);
    row(k, yard, bays(6, 25), 5.8, sash);
    for (const [side, w, n] of [[north, 14.1, 4], [east, 12.2, 3]] as const) {
      stripe(k, side, w, -0.5, 2, OCHRE);
      for (const y of [4.3, 7]) stripe(k, side, w, y, 0.4, OCHRE);
      cornice(k, side, w, 9.5);
      for (const [y, h] of [[1.9, 1.7], [5.1, 1.6], [7.7, 0.95]] as const) row(k, side, bays(n, w - 1), y, { ...sash, w: 1.05, h, grid: [1, 0] });
    }
    for (const [x, z] of [[-4.2, -2], [1, -3.5], [4.6, -1.8]]) {
      k.box(north, x, 9.5, z, 0.85, 3.4, 0.85, RED);
      k.box(north, x, 12.9, z, 1, 0.25, 1, IRON);
    }
    // The black iron stair up to the hall's side door.
    const rise = (x: number) => 0.3 + ((20 - x) / 12) * 3.9;
    k.beam(f, [20, rise(20), -15.8], [8, rise(8), -15.8], 0.3, IRON);
    k.beam(f, [20, rise(20) + 1, -16.3], [8, rise(8) + 1, -16.3], 0.1, IRON);
    for (let x = 8; x <= 20; x += 1) {
      k.beam(f, [x, rise(x), -16.3], [x, rise(x) + 1, -16.3], 0.07, IRON);
      k.box(f, x, rise(x), -15.75, 0.9, 0.1, 1.1, '#44474a');
    }
    k.box(f, 6.3, 4.1, -15.9, 3.4, 0.2, 1.2, IRON);
    k.box(f, 6.3, 5.1, -16.45, 3.4, 0.08, 0.08, IRON);
    opening(k, place(f, 5.55, -15.3, 0, -1), -0.8, 4.3, { w: 1.2, h: 2.4, trim: OCHRE, edge: 0.18, fill: '#3b2a22', out: 0.1 });
  },
};

export const landmarks: readonly Landmark[] = [kirke, banken];
