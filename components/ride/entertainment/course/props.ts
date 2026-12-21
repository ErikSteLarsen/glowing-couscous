import type { Frame, Shapes } from './kit';

/** A timber or painted house. The front, with the door, faces the road. */
export function house(k: Shapes, f: Frame, o: { x?: number; z?: number; w?: number; depth?: number; h?: number; wall: string; roof?: string; trim?: string; ridge?: 'x' | 'z'; lit?: boolean }) {
  const { x = 0, z = 0, w = 6, depth = 6, h = 3.2, wall, roof = '#2b3a48', trim = '#ffe7c3', ridge = 'z', lit = true } = o;
  k.box(f, x, -3, z, w + 0.2, 3.4, depth + 0.2, '#6b6068');
  k.box(f, x, 0.4, z, w, h, depth, wall);
  k.roof(f, x, 0.4 + h, z, w + 0.5, Math.min(w, depth) * 0.42, depth + 0.5, roof, wall, ridge);
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.box(f, x + (u * w) / 2, 0.4, z + (v * depth) / 2, 0.2, h, 0.2, trim);
  const front = x - w / 2 - 0.03;
  k.box(f, front, 0.4, z, 0.08, 2.15, 1.15, trim);
  k.box(f, front - 0.03, 0.4, z, 0.08, 2, 0.9, '#34333b');
  const pane = (px: number, pz: number, y: number, pw: number, pd: number) => {
    const draw = () => k.box(f, px, y, pz, pw, 1.1, pd, lit ? '#f9a94f' : '#8fb4bd');
    if (lit) k.glow(draw);
    else draw();
  };
  const storeys = Math.max(1, Math.floor(h / 2.7));
  for (let s = 0; s < storeys; s++) {
    const y = 1.35 + s * 2.7;
    for (const v of [-1, 1]) {
      k.box(f, front, y - 0.1, z + v * depth * 0.31, 0.07, 1.3, 1.15, trim);
      pane(front - 0.03, z + v * depth * 0.31, y, 0.08, 0.92);
      // The gable or side that the approaching rider sees.
      k.box(f, x + v * w * 0.24, y - 0.1, z + depth / 2 + 0.03, 1.15, 1.3, 0.07, trim);
      pane(x + v * w * 0.24, z + depth / 2 + 0.06, y, 0.92, 0.08);
    }
  }
  k.box(f, x + w * 0.2, 0.4 + h, z + depth * 0.18, 0.7, Math.min(w, depth) * 0.42 + 0.7, 0.7, '#4b3d40');
}

/** A standing person about 1.75 m tall facing the road, arms up when cheering. */
export function person(k: Shapes, f: Frame, x: number, z: number, o: { top: string; legs?: string; skin?: string; hair?: string; cheer?: boolean; scale?: number; y?: number }) {
  const { top, legs = '#2c3448', skin = '#e0a37e', hair = '#3a2a28', cheer, scale: s = 1, y = 0 } = o;
  for (const v of [-0.1, 0.1]) k.beam(f, [x, y, z + v * s], [x, y + 0.85 * s, z + v * s * 0.8], 0.15 * s, legs);
  k.box(f, x, y + 0.82 * s, z, 0.26 * s, 0.6 * s, 0.42 * s, top);
  for (const v of [-1, 1]) k.beam(f, [x, y + 1.36 * s, z + v * 0.23 * s], cheer ? [x - 0.1 * s, y + 1.95 * s, z + v * 0.42 * s] : [x - 0.08 * s, y + 0.85 * s, z + v * 0.32 * s], 0.11 * s, top);
  k.ball(f, x, y + 1.6 * s, z, 0.14 * s, skin, 0.17 * s, 6, 4);
  k.ball(f, x + 0.03 * s, y + 1.67 * s, z, 0.15 * s, hair, 0.13 * s, 6, 3);
}

/** Bunting on a rope that sags between two points. */
export function bunting(k: Shapes, f: Frame, a: readonly [number, number, number], b: readonly [number, number, number], sag = 0.6, tints = ['#ff8050', '#ffbe54', '#fff3ce', '#3a7ca5']) {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.55));
  const at = (i: number): [number, number, number] => {
    const t = i / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  };
  for (let i = 0; i < n; i++) {
    const p = at(i), q = at(i + 1);
    k.beam(f, p, q, 0.03, '#514a48');
    k.poly(f, tints[i % tints.length], [p, q, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.42, (p[2] + q[2]) / 2]]);
  }
}
