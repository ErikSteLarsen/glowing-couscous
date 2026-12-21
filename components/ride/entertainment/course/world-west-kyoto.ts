import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import { beside, CHALK, cue, end, front, IRON, panel, passer, pick, placeIn, plant, rail, shift, stretches, strip, wallRun } from './world-west-parts';

const TIMBER = '#54392f', DARK = '#3a2b29', TILES = '#59676b', TILES_LIGHT = '#74827f', PLASTER = '#ece2cb', MOSS = ['#6f8a4e', '#587a4c', '#88985a'], STONE = '#9a9c90';
const LANTERN = '#ffd79a';

/** A broad tiled roof with hollow slopes and lifted corners. The eaves are a rectangle, `w` across and `depth` along the road. */
function sweptRoof(k: Shapes, f: Frame, x: number, y: number, z: number, w: number, depth: number, h: number, o: { top?: number; lift?: number; tint?: string; thick?: number; ridge?: number } = {}) {
  const { top = 0.1, lift = 0.7, tint = TILES, thick = 0.32, ridge = 0 } = o, steps = 8;
  // t runs from the eave to the top. The slope is flat at the eave and steeper towards the top.
  const at = (sx: number, sz: number, u: number, t: number, drop = 0) => {
    const shrink = 1 - t * (1 - top), corner = Math.abs(u) ** 4 * lift * (1 - t) ** 2, rise = h * (0.45 * t + 0.55 * t * t);
    const [px, pz] = sx ? [sx * w / 2 * shrink, u * (depth / 2 * shrink + ridge * t)] : [u * w / 2 * shrink, sz * (depth / 2 * shrink + ridge * t)];
    return f(x + px, y + rise + corner - drop, z + pz);
  };
  for (const [sx, sz, light] of [[-1, 0, 1.08], [1, 0, 0.88], [0, 1, 1], [0, -1, 0.92]] as const) for (let i = 0; i < steps; i++) {
    const [a, b] = [-1 + (2 * i) / steps, -1 + (2 * (i + 1)) / steps];
    for (const [low, high] of [[0, 0.35], [0.35, 0.7], [0.7, 1]]) k.quad(tint, at(sx, sz, a, low), at(sx, sz, b, low), at(sx, sz, b, high), at(sx, sz, a, high), light * (i % 2 ? 1 : 0.93) * (0.96 + low * 0.12));
    k.quad(TILES_LIGHT, at(sx, sz, a, 0), at(sx, sz, b, 0), at(sx, sz, b, 0, thick), at(sx, sz, a, 0, thick), 0.8);
    // The pale underside with its rafters.
    k.quad(i % 2 ? '#c9b290' : '#a98a68', at(sx, sz, a, 0, thick), at(sx, sz, b, 0, thick), at(sx, sz, b * 0.62, 0.02, thick - 0.15), at(sx, sz, a * 0.62, 0.02, thick - 0.15), 0.9);
  }
}
function lattice(k: Shapes, g: Frame, u: number, y: number, w: number, h: number, back = '#8f7a5a', lit = false) {
  const pane = () => panel(k, g, u, y, 0.05, w, h, lit ? '#f3c07c' : back);
  if (lit) k.glow(pane);
  else pane();
  const bars = Math.round(w / 0.24);
  for (let i = 0; i <= bars; i++) k.box(g, u - w / 2 + (i * w) / bars, y, 0.1, 0.075, h, 0.08, DARK);
  for (const v of [0, 0.55, 1]) k.box(g, u, y + v * h - 0.05, 0.12, w + 0.1, 0.1, 0.12, TIMBER);
}
/** A narrow timber town house: lattice below, plaster and a slatted window above, two tiled eaves. */
function machiya(k: Kit, f: Frame, o: { w: number; h?: number; depth?: number; curtain?: string; lit?: boolean; wall?: string } ) {
  const { w, h = 5.4, depth = 8, curtain, lit = k.random() < 0.55, wall = pick(k, [PLASTER, '#d8c3a0', '#c8a883', '#e4d9c4']) } = o, face = front(f);
  k.box(f, depth / 2, -3, 0, depth, 3.25, w, STONE);
  k.box(f, depth / 2, 0.25, 0, depth, h - 0.25, w, wall);
  k.box(f, depth / 2 - 0.05, 0.25, 0, depth, 2.65, w + 0.04, TIMBER);
  for (const v of [-1, 1]) k.box(face, v * (w / 2 - 0.1), 0.2, 0.04, 0.2, h - 0.2, 0.2, DARK);
  const doorWide = Math.min(1.8, w * 0.28), door = w / 2 - doorWide / 2 - 0.35;
  panel(k, face, door, 0.25, 0.04, doorWide, 2.25, '#2c2524');
  lattice(k, face, -doorWide / 2 - 0.1, 0.55, w - doorWide - 1, 1.95, '#8f7a5a', lit);
  if (curtain) for (const v of [-1, 1]) k.box(face, door + v * doorWide * 0.24, 1.45, 0.28, doorWide * 0.45, 1, 0.04, curtain);
  lattice(k, face, 0, 3.75, w * 0.62, h - 4.35, '#cdb996');
  // The lower eave over the street.
  k.quad(TILES, f(-1.3, 2.85, -w / 2), f(-1.3, 2.85, w / 2), f(0.1, 3.5, w / 2), f(0.1, 3.5, -w / 2));
  k.box(f, -1.26, 2.72, 0, 0.12, 0.14, w, TILES_LIGHT);
  for (let i = 0; i <= Math.round(w / 0.55); i++) { const z = -w / 2 + (i * w) / Math.round(w / 0.55); k.beam(f, [-1.3, 2.9, z], [0.1, 3.55, z], 0.09, TILES_LIGHT); }
  const rise = depth * 0.26;
  k.roof(f, depth / 2, h, 0, depth + 1, rise, w + 0.05, TILES, wall, 'z');
  for (let i = 0; i <= Math.round(w / 0.55); i++) { const z = -w / 2 + (i * w) / Math.round(w / 0.55); k.beam(f, [-1.05, h - 0.2, z], [depth / 2, h + rise + 0.05, z], 0.1, TILES_LIGHT); }
  k.box(f, depth / 2, h + rise - 0.05, 0, 0.5, 0.35, w + 0.4, TILES_LIGHT);
  for (const u of [1.6, 4, 6.4]) k.box(end(f, w / 2), u, 0.2, 0.02, 0.16, h, 0.1, DARK);
  k.box(end(f, w / 2), depth / 2, 3, 0.02, depth, 0.16, 0.1, DARK);
}
function machiyaRow(k: Kit, from: number, to: number, x: number) {
  for (let i = 0, d = from; d < to; i++) {
    const w = 6 + k.random() * 2.6;
    machiya(k, beside(k, d + w / 2, x), { w, h: 5.1 + (i % 3) * 0.45, curtain: i % 2 ? pick(k, ['#2f4767', '#7a3d35', '#d7cdb4']) : undefined });
    d += w + 0.15;
  }
}
function stoneLantern(k: Shapes, f: Frame, h = 2) {
  k.pillar(f, 0, -0.3, 0, 0.42, 0.5, STONE, 0.36, 6);
  k.pillar(f, 0, 0.2, 0, 0.15, h * 0.5, STONE, 0.15, 6);
  k.pillar(f, 0, h * 0.5 + 0.2, 0, 0.2, 0.16, STONE, 0.4, 6);
  k.pillar(f, 0, h * 0.5 + 0.36, 0, 0.27, 0.42, '#b4b4a6', 0.27, 6);
  k.glow(() => k.box(f, 0, h * 0.5 + 0.44, 0, 0.5, 0.24, 0.2, LANTERN));
  k.pillar(f, 0, h * 0.5 + 0.78, 0, 0.58, 0.34, STONE, 0.08, 6);
  k.ball(f, 0, h * 0.5 + 1.2, 0, 0.1, STONE, 0.14, 5, 3);
}
/** A pruned garden pine: a crooked trunk with flat pads of needles. */
function cloudPine(k: Shapes, f: Frame, h: number, seed = 0) {
  const lean = (t: number): [number, number, number] => [Math.sin(t * 5 + seed) * h * 0.09, t * h - 0.3, Math.cos(t * 4 + seed * 2) * h * 0.08];
  for (let i = 0; i < 6; i++) k.beam(f, lean(i / 6), lean((i + 1) / 6), 0.07 * h * (1 - i * 0.12), '#5d4438', 0.07 * h * (0.88 - i * 0.12));
  for (const [i, [t, out, r]] of ([[0.42, 0.26, 0.2], [0.56, -0.25, 0.21], [0.7, 0.2, 0.18], [0.83, -0.13, 0.16], [1, 0, 0.17]] as const).entries()) {
    const root = lean(t), a = seed + i * 1.1, tip: [number, number, number] = [root[0] + Math.cos(a) * out * h, root[1] + 0.03 * h, root[2] + Math.sin(a) * out * h];
    k.beam(f, root, tip, 0.035 * h, '#5d4438', 0.02 * h);
    for (const [n, [dx, dz, size]] of [[0, 0, 1], [0.6, 0.35, 0.68], [-0.55, 0.4, 0.62], [0.1, -0.65, 0.6]].entries()) k.ball(f, tip[0] + dx * r * h, tip[1] + 0.03 * h - n * 0.05, tip[2] + dz * r * h, r * h * size, ['#2f5a48', '#3b6850', '#497657', '#345f4b'][n], 0.055 * h, 8, 4);
  }
}
/** Stands of tall bamboo. */
function bamboo(k: Kit, from: number, to: number, near: number, far: number, count: number) {
  for (let i = 0; i < count; i++) {
    const f = beside(k, from + k.random() * (to - from), near + (far - near) * k.random()), h = 9 + k.random() * 4, lean = (k.random() - 0.5) * 2.4, tint = pick(k, ['#7d9a55', '#93a95f', '#6a8a52']);
    k.pillar(f, 0, -0.4, 0, 0.1, h * 0.55, tint, 0.09, 5, false);
    k.beam(f, [0, h * 0.55 - 0.4, 0], [lean, h, lean * 0.4], 0.16, tint, 0.05);
    for (let n = 0; n < 9; n++) {
      const t = 0.5 + n * 0.055, a = n * 2.4 + i, x = lean * Math.max(0, t - 0.5) * 2, r = 1.15 - n * 0.05;
      k.poly(f, ['#6d9150', '#86a85b', '#577c49'][n % 3], [[x, t * h, 0], [x + Math.cos(a) * r, t * h + 0.35, Math.sin(a) * r], [x + Math.cos(a + 0.5) * r * 1.25, t * h - 0.5, Math.sin(a + 0.5) * r * 1.25]]);
    }
  }
}
function bambooFence(k: Kit, from: number, to: number, x: number) {
  for (const y of [0.25, 0.6, 0.95]) rail(k, from, to, x, y, 0.07, '#b59a62', 3);
  for (let d = from; d <= to; d += 0.75) k.box(beside(k, d, x), 0, -0.2, 0, 0.08, 1.35, 0.08, d === from ? DARK : '#a88c56');
}
function mossGround(k: Kit, from: number, to: number, metre: number) {
  for (const side of [-1, 1]) {
    // A stone gutter and a raked gravel path beside the verge.
    rail(k, from, to, side * 5.3, 0.1, 0.26, '#b0b0a2');
    rail(k, from, to, side * 6.1, 0.1, 0.26, '#b0b0a2');
    strip(k, from, to, side * 5.4, side * 6, '#5f7672', 0.1);
    strip(k, from, to, side * 6.2, side * 8.3, '#c9c5b2', 0.12);
    // Clipped hedges and split-bamboo fences take turns behind the path.
    for (let d = from; d < to - 9; d += 13) {
      if (k.random() < 0.45) wallRun(k, d, d + 8, side * 9.1, 0.75, '#4a7350', '#5d8759', { thick: 0.8 });
      else if (k.random() < 0.7) bambooFence(k, d, d + 9, side * 9);
    }
    for (let i = 0; i < 34; i++) {
      const f = beside(k, from + k.random() * (to - from), side * (9.8 + k.random() * 16)), r = 0.4 + k.random() * 0.9;
      k.ball(f, 0, 0, 0, r, pick(k, MOSS), r * 0.5, 8, 4);
      if (i % 3 === 0) k.ball(f, r, 0, 0.6, r * 0.55, pick(k, ['#8b918a', '#a2a69b', '#767d79']), r * 0.5, 6, 3);
    }
    for (let i = 0; i < 9; i++) {
      const f = beside(k, from + k.random() * (to - from), side * (11 + k.random() * 12)), r = 0.8 + k.random() * 0.5;
      k.ball(f, 0, 0.55, 0, r, pick(k, ['#41694a', '#4f7850', '#3a6150']), r * 0.75, 9, 5);
    }
  }
  if (Math.round(metre) % 200 < 100) stoneLantern(k, beside(k, 0, 9.9));
  else stoneLantern(k, beside(k, 10, -9.9));
}
function timberShop(k: Kit) {
  const f = beside(k, 0, 13.4);
  machiya(k, f, { w: 10, h: 6, lit: true, wall: PLASTER });
  for (const v of [-1, 1]) k.moving(placeIn(f, -1.15, 2.7, 3.7 + v * 0.62), (s, o) => {
    s.box(o, 0, -1.25, 0, 0.05, 1.25, 1.15, '#2f4767');
    s.pillar((x, y, z) => o(-0.04 - y, -0.62 + x, z), 0, 0, 0, 0.27, 0.02, CHALK, 0.27, 10);
  }, (object, seconds) => { object.rotation.z = 0.1 * Math.sin(seconds * 1.6 + v); });
  machiyaRow(k, 6, 40, 13.6);
  machiyaRow(k, -40, -6, 13.6);
  machiyaRow(k, -44, 46, -13.4);
  for (const [d, x] of [[-20, 10.6], [14, -10.4], [30, 10.8]]) passer(k, beside(k, d, x));
}
function cycleShelter(k: Kit) {
  const f = beside(k, 0, -12.5);
  for (const z of [-3.6, 0, 3.6]) { k.box(f, 0.2, -0.3, z, 0.16, 3, 0.16, TIMBER); k.box(f, 3, -0.3, z, 0.16, 2.5, 0.16, TIMBER); }
  k.quad(TILES, f(-0.6, 2.95, -4.2), f(-0.6, 2.95, 4.2), f(3.6, 2.2, 4.2), f(3.6, 2.2, -4.2));
  k.box(f, -0.6, 2.78, 0, 0.14, 0.2, 8.4, TIMBER);
  for (const [i, z] of [-2.6, -1.3, 0, 1.4, 2.7].entries()) {
    const g = shift(f, 1.6, 0, z), tint = ['#355468', '#a8452f', '#d9c7a3', '#4f7a5e', '#2f3a45'][i];
    for (const u of [-0.55, 0.55]) for (let n = 0; n < 10; n++) { const p = (a: number): [number, number, number] => [u + Math.cos(a) * 0.34, 0.36 + Math.sin(a) * 0.34, 0]; k.beam(g, p((n * Math.PI) / 5), p(((n + 1) * Math.PI) / 5), 0.045, '#2a2c30'); }
    for (const [a, b] of [[[-0.55, 0.36], [0, 0.34]], [[0, 0.34], [0.38, 0.86]], [[-0.17, 0.84], [0.38, 0.86]], [[-0.17, 0.84], [0, 0.34]], [[-0.17, 0.84], [-0.55, 0.36]], [[0.36, 0.98], [0.55, 0.36]], [[-0.2, 0.84], [-0.22, 1]]]) k.beam(g, [a[0], a[1], 0], [b[0], b[1], 0], 0.055, tint);
    k.box(g, -0.24, 0.98, 0, 0.28, 0.06, 0.14, DARK);
    k.beam(g, [0.34, 1.02, -0.25], [0.34, 1.02, 0.25], 0.04, IRON);
  }
}
function templeWall(k: Kit, from: number, to: number, x: number) {
  wallRun(k, from, to, x, 2.1, PLASTER, TILES, { roofed: true, thick: 0.6 });
  wallRun(k, from, to, x - Math.sign(x) * 0.12, 0.45, STONE, STONE, { thick: 0.7 });
}
function templeGate(k: Kit) {
  const f = beside(k, 0, 22, 0.15);
  k.box(f, 0, -2, 0, 8.6, 2.5, 13, STONE);
  for (let i = 0; i < 3; i++) k.box(f, -4.8 - i * 0.45, -1, 0, 0.5, 1.4 - i * 0.18, 6, '#aeb0a4');
  for (const z of [-5.4, -2.3, 2.3, 5.4]) for (const x of [-3, 0, 3]) k.pillar(f, x, 0.5, z, 0.33, 4.8, '#6b3f33', 0.31, 8);
  for (const v of [-1, 1]) { k.box(f, 0, 0.5, v * 3.85, 0.2, 4.4, 2.6, PLASTER); lattice(k, front(f, -0.1), v * 3.85, 1.2, 2.2, 2, '#6d5a47'); }
  for (const y of [4.2, 5]) for (const x of [-3.1, 3.1]) k.box(f, x, y, 0, 0.36, 0.36, 12.4, '#6b3f33');
  for (const z of [-5.4, -2.3, 2.3, 5.4]) k.box(f, 0, 4.7, z, 7.6, 0.34, 0.34, '#6b3f33');
  for (let i = 0; i < 13; i++) for (const x of [-3.5, 3.5]) k.box(f, x, 5.35, -5.7 + i * 0.95, 0.5, 0.4, 0.4, PLASTER);
  // Great doors stand open.
  for (const v of [-1, 1]) k.box(f, 1.2, 0.6, v * 2, 2, 3.6, 0.14, '#4c332c');
  sweptRoof(k, f, 0, 5.7, 0, 11, 16, 4.2, { top: 0.06, ridge: 4.2, lift: 0.9 });
  k.box(f, 0, 9.75, 0, 0.7, 0.75, 9.8, TILES_LIGHT);
  for (const v of [-1, 1]) k.box(f, 0, 10.1, v * 4.9, 0.8, 0.95, 0.4, TILES);
  templeWall(k, -46, -8.5, 19); templeWall(k, 8.5, 44, 19);
  strip(k, -3, 3, 9, 17.5, '#c9c5b2', 0.16);
  for (const v of [-1, 1]) stoneLantern(k, beside(k, v * 4.8, 14.5), 2.6);
  passer(k, beside(k, 1.4, 14)); passer(k, beside(k, -0.2, 14.6));
}
function gardenPine(k: Kit) {
  cloudPine(k, beside(k, 0, -15), 7.4, 0.6);
  cloudPine(k, beside(k, -26, -14), 5, 2.2);
  cloudPine(k, beside(k, 24, -16), 5.8, 4);
  const f = beside(k, 0, -15);
  k.beam(f, [-1.6, -0.2, 1.6], [-0.4, 3.2, 0.6], 0.13, '#a78a62');
  for (const [d, x, r] of [[3.4, -12.4, 0.9], [4.6, -13.4, 1.3], [-4, -12.6, 1]]) k.ball(beside(k, d, x), 0, 0.1, 0, r, '#8b918a', r * 0.8, 7, 4);
  // Raked gravel round the stones.
  strip(k, -9, 9, -10.2, -12, '#d3cfbd', 0.16);
  templeWall(k, -46, 46, -20);
  bamboo(k, -40, 44, -24, -31, 60);
}
/** The five-storey pagoda of Tō-ji. */
function pagoda(k: Kit) {
  const f = shift(beside(k, 0, 30, 0.25), 0, 0, 0, 0, 0.78);
  k.box(f, 0, -3, 0, 17, 4.2, 17, '#cfcab8');
  k.box(f, 0, 1.2, 0, 17.5, 0.28, 17.5, '#e4dfcd');
  for (let i = 0; i < 5; i++) k.box(f, -8.9 - i * 0.42, -1.4, 0, 0.45, 2.5 - i * 0.26, 4.2, '#d8d2bf');
  let y = 1.48;
  for (let level = 0; level < 5; level++) {
    const wide = 9.4 - level * 0.85, eave = 16 - level * 1.25, tall = level ? 3 : 4.1, half = wide / 2;
    k.box(f, 0, y, 0, wide, tall, wide, '#5a3a31');
    for (const g of [front(f, -half), end(f, half), front(shift(f, 0, 0, 0, Math.PI), -half), end(shift(f, 0, 0, 0, Math.PI), half)]) {
      for (let i = 0; i < 4; i++) k.box(g, (i / 3 - 0.5) * (wide - 0.4), y, 0.06, 0.42, tall, 0.3, '#74463a');
      const bay = (wide - 0.4) / 3;
      panel(k, g, 0, y + 0.5, 0.05, bay - 0.6, tall - 1.4, '#3a2624');
      k.box(g, 0, y + 0.5, 0.06, 0.1, tall - 1.4, 0.08, '#74463a');
      for (const u of [-bay, bay]) lattice(k, g, u, y + 0.8, bay - 0.7, tall - 1.9, '#c9b48d');
      // Two tiers of brackets with pale ends carry the eaves.
      for (const [tier, out] of [0.35, 0.95].entries()) for (let i = 0; i < 7; i++) {
        const u = (i / 6 - 0.5) * (wide + out);
        k.box(g, u, y + tall - 0.75 + tier * 0.4, out / 2, 0.3, 0.34, out + 0.3, '#74463a');
        panel(k, g, u, y + tall - 0.72 + tier * 0.4, out + 0.17, 0.26, 0.26, PLASTER);
      }
      if (level) { k.box(g, 0, y + 0.55, 0.85, wide + 1.8, 0.1, 0.1, '#74463a'); k.box(g, 0, y, 0.5, wide + 1.8, 0.14, 1, '#5a3a31'); for (let i = 0; i < 7; i++) k.box(g, (i / 6 - 0.5) * (wide + 1.7), y, 0.85, 0.09, 0.62, 0.09, '#74463a'); }
    }
    y += tall;
    const last = level === 4;
    sweptRoof(k, f, 0, y, 0, eave, eave, last ? 3.4 : 2.1, { top: last ? 0.05 : (wide - 0.3) / eave, lift: 0.85, thick: 0.4 });
    y += last ? 3.3 : 1.85;
  }
  // The ringed bronze finial.
  const bronze = '#7f8a72';
  k.box(f, 0, y - 0.3, 0, 1.1, 0.7, 1.1, bronze);
  k.ball(f, 0, y + 0.6, 0, 0.6, bronze, 0.45, 8, 4);
  k.pillar(f, 0, y, 0, 0.12, 9.2, bronze, 0.05, 6);
  for (let i = 0; i < 9; i++) k.pillar(f, 0, y + 1.5 + i * 0.62, 0, 0.72 - i * 0.045, 0.16, i % 2 ? '#93a083' : bronze, 0.72 - i * 0.045, 9);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; k.poly(f, '#a5a873', [[0, y + 7.2, 0], [Math.cos(a) * 0.6, y + 7.5, Math.sin(a) * 0.6], [0, y + 8.6, 0]]); }
  k.ball(f, 0, y + 9.2, 0, 0.24, '#c9b56a', 0.34, 6, 4);
  templeWall(k, -46, -7, 15); templeWall(k, 9, 46, 15);
  strip(k, -5.5, 7, 9, 23, '#d0ccba', 0.18);
  for (const d of [-7, 8.5]) stoneLantern(k, beside(k, d, 13.4), 2.8);
  cloudPine(k, beside(k, 17, 19), 6.2, 1.4); cloudPine(k, beside(k, -18, 20), 5.6, 3.1);
  for (const [d, x, h] of [[26, 24, 7], [-30, 26, 6.4], [36, 21, 6]]) plant(k, d, x, 'maple', h, 0.1);
  // The garden beyond the pagoda.
  for (const [d, x, h] of [[54, 15, 5.4], [66, 19, 6.4], [80, 14, 4.8]]) cloudPine(k, beside(k, d, x), h, d);
  for (const [d, x, h] of [[58, 25, 7], [70, 27, 6], [76, 21, 6.6], [48, 28, 6.8]]) plant(k, d, x, 'maple', h, k.random());
  for (const d of [62, 73]) stoneLantern(k, beside(k, d, 12), 2.4);
  for (const d of [-2, 0.6, 3]) passer(k, beside(k, d, 13 + d));
}
function carpentersYard(k: Kit) {
  const f = beside(k, 0, -13.6);
  machiya(k, f, { w: 11, h: 6.2, wall: PLASTER });
 
  for (const z of [-8.4, -6.6]) { k.box(f, 0.6, 0.75, z, 1.8, 0.1, 0.14, TIMBER); for (const u of [-0.2, 1.4]) k.beam(f, [u, -0.1, z - 0.3], [u + 0.1, 0.8, z], 0.09, TIMBER); }
  for (let i = 0; i < 6; i++) k.box(f, 0 + i * 0.26, 0.86 + (i % 2) * 0.05, -7.5, 0.22, 0.07, 4.2, ['#c79d6c', '#d9b483', '#b98d5d'][i % 3]);
  for (let i = 0; i < 9; i++) k.beam(f, [0.4 + (i % 3) * 0.24, 0, 7.2 + Math.floor(i / 3) * 0.24], [1.6, 4 + (i % 3) * 0.3, 7.4 + Math.floor(i / 3) * 0.24], 0.14, i % 2 ? '#c79d6c' : '#b98d5d');
  passer(k, shift(f, -1, 0, -6), 1);
  machiyaRow(k, 10, 45, -13.6);
  machiyaRow(k, -46, -11, -13.6);
}
function gardenBridge(k: Kit) {
  // A shallow red bridge across a stepped pond close to the road.
  const pond = beside(k, 0, 17);
  const rim = (r: number, i: number): [number, number, number] => { const a = (i * Math.PI) / 10; const wobble = 1 + 0.12 * Math.sin(a * 3); return [Math.cos(a) * r * 0.52 * wobble, 0.22, Math.sin(a) * r * wobble]; };
  k.poly(pond, '#3f6f70', Array.from({ length: 20 }, (_, i) => rim(12.4, i)));
  k.poly(shift(pond, 0, 0.02, 0), '#5f8f8a', Array.from({ length: 20 }, (_, i) => rim(9, i)));
  for (let i = 0; i < 20; i++) { const [x, , z] = rim(12.8, i); k.ball(pond, x, 0.05, z, 0.75 + (i % 3) * 0.22, ['#8b918a', '#a2a69b', '#767d79'][i % 3], 0.55, 7, 4); }
  for (const [x, z] of [[2, 6], [-2.4, -6.5], [1.5, -8], [3.4, 5]]) k.pillar(pond, x, 0.24, z, 0.55, 0.04, '#6f9455', 0.55, 8);
  const red = '#b23f2f', arc = (t: number) => 0.6 + 1.5 * Math.sin(t * Math.PI), steps = 14, at = (t: number) => -7.4 + t * 14.8;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [i / steps, (i + 1) / steps];
    k.quad('#a9714e', pond(at(a), arc(a), -1.15), pond(at(b), arc(b), -1.15), pond(at(b), arc(b), 1.15), pond(at(a), arc(a), 1.15), i % 2 ? 1 : 0.9);
    for (const v of [-1.2, 1.2]) {
      k.beam(pond, [at(a), arc(a) - 0.14, v], [at(b), arc(b) - 0.14, v], 0.3, red);
      for (const y of [0.5, 1.02]) k.beam(pond, [at(a), arc(a) + y, v], [at(b), arc(b) + y, v], 0.11, red);
      if (i % 2 === 0) { k.box(pond, at(a), arc(a) - 0.2, v, 0.17, 1.4, 0.17, red); k.ball(pond, at(a), arc(a) + 1.3, v, 0.13, '#c9a35a', 0.17, 6, 4); }
    }
  }
  for (const t of [0.3, 0.7]) for (const v of [-1, 1]) k.box(pond, at(t), -0.4, v, 0.24, arc(t) + 0.3, 0.24, red, 0.85);
  cloudPine(k, beside(k, 13.5, 13), 5.4, 2.7); cloudPine(k, beside(k, -14.5, 14.5), 4.8, 0.3);
  plant(k, -10, 25, 'maple', 6.5, 0.1); plant(k, 9, 26, 'maple', 7, 0.35);
  stoneLantern(k, beside(k, 11, 12), 2.2);
  machiyaRow(k, -42, 20, -13.4);
}
function teaHouse(k: Kit) {
  const f = beside(k, 0, -13.4);
  machiya(k, f, { w: 7, h: 5.2, lit: true, wall: '#d8c3a0' });
  for (const z of [-2.3, -0.6, 1.1]) { k.beam(f, [-1.1, 2.75, z], [-1.1, 2.4, z], 0.03, IRON); k.glow(() => k.pillar(f, -1.1, 1.75, z, 0.2, 0.62, '#ffca80', 0.2, 8)); for (const y of [1.7, 2.36]) k.pillar(f, -1.1, y, z, 0.17, 0.07, DARK, 0.17, 8); }
  k.box(f, -1.5, 0.35, -0.5, 0.75, 0.1, 4.6, '#a8453a');
  for (const z of [-2.4, 1.4]) k.box(f, -1.5, -0.2, z, 0.6, 0.6, 0.1, TIMBER);
  passer(k, shift(f, -2.6, 0, 1.6), 1.4);
  machiyaRow(k, -46, -4, -13.6); machiyaRow(k, 4, 22, -13.6);
  bamboo(k, -46, -6, 13, 22, 46); bamboo(k, 8, 34, 14, 24, 32);
}
function commuterTrain(s: Shapes, f: Frame) {
  for (const z of [0, 11.4]) {
    s.box(f, 0, 0.95, z, 2.7, 1, 10.8, '#c3c9c6');
    s.box(f, 0, 1.95, z, 2.7, 1.05, 10.8, '#aeb8b6');
    s.box(f, 0, 3, z, 2.6, 0.42, 10.8, '#d5d9d3');
    s.box(f, 0, 3.4, z, 2, 0.24, 9, '#99a3a1');
    s.box(f, 0, 1.55, z, 2.76, 0.2, 10.84, '#3f7a5e');
    s.box(f, 0, 0.55, z, 2.2, 0.42, 9.6, '#3a3f42');
    for (const v of [-3.3, 3.3]) for (const u of [-0.8, 0.8]) for (const w of [-0.75, 0.75]) s.pillar((x, y, d) => f(u + y, 0.42 + x, z + v + w + d), 0, -0.08, 0, 0.42, 0.16, '#2a2c30', 0.42, 8);
    for (const u of [-1.36, 1.36]) {
      for (const v of [-4.1, -1.4, 1.4, 4.1]) { s.box(f, u, 1.1, z + v, 0.06, 1.9, 1.15, '#dfe3dd'); s.box(f, u * 1.02, 2, z + v, 0.06, 0.8, 0.8, '#40565a'); }
      for (const v of [-2.75, 0, 2.75]) s.box(f, u * 1.01, 2, z + v, 0.06, 0.8, 1.2, '#40565a');
    }
  }
  s.box(f, 0, 1.9, 16.83, 2.1, 1, 0.06, '#33464a');
  s.glow(() => { for (const u of [-0.85, 0.85]) s.box(f, u, 1.25, 16.83, 0.3, 0.2, 0.08, '#ffe9b8'); });
}
function railway(k: Kit) {
  const x = 15;
  strip(k, -48, 50, 12.6, 17.4, '#9b958a', 0.2);
  for (const v of [-0.72, 0.72]) rail(k, -48, 50, x + v, 0.42, 0.13, '#6f7376');
  for (let d = -48; d < 50; d += 1.1) k.box(beside(k, d, x), 0, 0.2, 0, 2.5, 0.16, 0.26, '#6a5446');
  for (let d = -42; d < 50; d += 22) { const f = beside(k, d, 18.4); k.pillar(f, 0, -0.4, 0, 0.13, 6.6, '#7f8b8a', 0.1, 6); k.beam(f, [0, 5.7, 0], [-4, 5.9, 0], 0.09, '#7f8b8a'); }
  rail(k, -48, 50, x, 5.6, 0.04, IRON, 8);
  k.moving(beside(k, 4, x), commuterTrain, (object, _, gap) => { object.position.set(0, 0.35, 6 - 12 * cue(gap)); });
  // The long red rail that leads towards the coast.
  for (const y of [0.45, 0.85]) rail(k, 0, 50, 10.8, y, 0.12, '#b23f2f');
  for (let d = 0; d <= 50; d += 2.5) k.box(beside(k, d, 10.8), 0, -0.3, 0, 0.13, 1.25, 0.13, '#b23f2f');
  machiyaRow(k, -36, 20, -13.6);
}
/** A low torii gate at the side of a shrine path, square to the road. */
function shrinePath(k: Kit) {
  const f = beside(k, 0, -14.5, 0.35), red = '#b8472f';
  for (const z of [-2.5, 2.5]) { k.pillar(f, 0, -0.4, z, 0.36, 6, red, 0.28, 10); k.pillar(f, 0, -0.4, z, 0.46, 0.9, DARK, 0.42, 10); }
  k.box(f, 0, 4.2, 0, 0.3, 0.42, 6, red);
  for (const v of [-1, 1]) { k.beam(f, [0, 5.75, 0], [0, 6.05, v * 4.1], 0.5, red); k.beam(f, [0, 6.12, 0], [0, 6.45, v * 4.4], 0.42, DARK); }
  k.box(f, 0, 4.6, 0, 0.26, 1.1, 0.5, red);
  for (let i = 0; i < 12; i++) k.box(f, 1 + i * 1.1, -1 + i * 0.1, 0, 1.15, 1.1, 3, i % 2 ? '#aeb0a4' : '#a0a396');
  for (const z of [-3.6, 3.6]) stoneLantern(k, shift(f, -1, 0, z), 2.2);
}

export const kyotoSights: Sight[] = [
  ...stretches('Moss and gravel', 1802, 2702, mossGround, { clear: [-10, 10] }),
  { name: 'Old street', at: 1950, clear: [[-48, 46, 0, 24], [-44, -12, -24, 0], [16, 44, -24, 0]], build: (k) => { machiyaRow(k, -48, 44, 13.6); machiyaRow(k, -42, -14, -13.6); machiyaRow(k, 14, 42, -13.6); } },
  { name: 'Upper street', at: 2250, clear: [[-44, 26, 0, 24], [-30, 56, -24, 0]], build: (k) => { machiyaRow(k, -42, 18, 13.6); machiyaRow(k, -28, 52, -13.6); } },
  { name: 'Timber shop', at: 1860, clear: [[-48, 48, -24, 24]], build: timberShop },
  { name: 'Cycle shelter', at: 1960, clear: [[-10, 10, -20, 0]], build: cycleShelter },
  { name: 'Shrine path', at: 2010, clear: [[-10, 10, -34, 0]], build: shrinePath },
  { name: 'Temple gate', at: 2060, clear: [[-48, 48, 0, 34]], build: templeGate },
  { name: 'Garden pine', at: 2160, clear: [[-48, 48, -32, 0]], build: gardenPine },
  { name: 'Tō-ji pagoda', at: 2330, clear: [[-48, 84, 0, 42]], build: pagoda },
  { name: 'Carpenter’s yard', at: 2360, clear: [[-48, 48, -24, 0]], build: carpentersYard },
  { name: 'Garden bridge', at: 2460, clear: [[-44, 24, -24, 32]], build: gardenBridge },
  { name: 'Tea house', at: 2560, clear: [[-48, 36, -24, 25]], build: teaHouse },
  { name: 'Commuter train', at: 2650, clear: [[-50, 52, -24, 20]], build: railway },
];
