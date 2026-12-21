import type { Frame, Shapes } from './kit';

const INK = '#20213e', CREAM = '#fff1ca';

/** The letter with the red heart seal, 2.8 m wide, its face towards the approaching rider. */
export function letter(k: Shapes, f: Frame, x: number, y: number, z: number, scale = 1) {
  const s = scale, front = z + 0.13 * s;
  k.box(f, x, y, z, 2.8 * s, 1.8 * s, 0.22 * s, '#79daff');
  for (const side of [-1, 1]) {
    k.beam(f, [x + 1.35 * side * s, y + 1.72 * s, front], [x, y + 0.85 * s, front], 0.09 * s, '#3655cb');
    k.beam(f, [x + 1.35 * side * s, y + 0.08 * s, front], [x + 0.4 * side * s, y + 0.8 * s, front], 0.06 * s, '#58b3e6');
    k.ball(f, x + 0.19 * side * s, y + 0.98 * s, front + 0.02 * s, 0.26 * s, '#ff395d', 0.26 * s, 6, 3);
  }
  k.poly(f, '#ff395d', [[x - 0.44 * s, y + 0.92 * s, front + 0.2 * s], [x + 0.44 * s, y + 0.92 * s, front + 0.2 * s], [x, y + 0.36 * s, front + 0.2 * s]]);
}

/** Pip the snail courier, 4.8 m long and 3.6 m high, side-on to the rider and heading for the road. */
export function pip(k: Shapes, f: Frame, o: { x?: number; y?: number; z?: number; scale?: number; carrying?: boolean; cap?: boolean } = {}) {
  const { x = 0, y = 0, z = 0, scale: s = 1, carrying = true, cap = true } = o;
  const at = (u: number, v: number, w: number) => [x + u * s, y + v * s, z + w * s] as const;
  k.ball(f, ...at(-0.3, 0.42, 0), 1.7 * s, '#82e1ad', 0.42 * s, 9, 4);
  k.beam(f, at(0.8, 0.32, 0), at(2.7, 0.08, 0), 0.75 * s, '#82e1ad', 0.12 * s);
  k.beam(f, at(-1.4, 0.4, 0), at(-2, 1.75, 0), 0.85 * s, '#82e1ad', 0.7 * s);
  k.ball(f, ...at(-2.05, 1.95, 0), 0.62 * s, '#97ebbd', 0.56 * s, 8, 5);
  for (const side of [-1, 1]) {
    k.beam(f, at(-2.1, 2.3, 0.2 * side), at(-2.4, 3.25, 0.5 * side), 0.13 * s, '#82e1ad');
    k.ball(f, ...at(-2.42, 3.32, 0.52 * side), 0.25 * s, CREAM, 0.25 * s, 7, 4);
    k.ball(f, ...at(-2.55, 3.34, 0.6 * side + 0.06), 0.14 * s, INK, 0.14 * s, 6, 3);
  }
  if (cap) {
    k.pillar(f, ...at(-2, 2.38, 0), 0.6 * s, 0.4 * s, '#3655cb', 0.48 * s, 8);
    k.box(f, ...at(-2.55, 2.36, 0), 0.6 * s, 0.09 * s, 0.8 * s, '#2c46ab');
  }
  k.ball(f, ...at(0.3, 1.85, 0), 1.65 * s, '#ff7544', 1.65 * s, 11, 7);
  k.pillar(f, ...at(0.3, 0.45, 0), 1.15 * s, 0.5 * s, '#d95a36', 1.35 * s, 9, false);
  // The spiral wraps outwards over the side of the shell that the rider sees.
  const turn = (i: number) => {
    const angle = i * 0.92, r = 0.14 + i * 0.125;
    return at(0.3 + r * Math.cos(angle), 1.9 + r * Math.sin(angle), Math.sqrt(Math.max(0.1, 1.68 ** 2 - r * r)) + 0.02);
  };
  for (let i = 0; i < 9; i++) k.beam(f, turn(i), turn(i + 1), (0.12 + i * 0.012) * s, CREAM);
  if (carrying) letter(k, f, ...at(-2.9, 0.35, 0.95), 0.72 * s);
}
