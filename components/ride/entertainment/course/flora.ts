import { Vector3 } from 'three';
import type { TreeKind } from './land';

type Face = (tint: string, shade: number, ...points: Vector3[]) => void;
const { sin, cos, PI } = Math;

export function crown(face: Face, root: Vector3, h: number, distance: number, tints: string[]) {
  // Reuse seeded dimensions so detail never advances the section's placement sequence.
  const phase = h * 17;
  const near = distance < 15;
  const sides = near ? 8 : 5;
  const tiers = near ? 4 : 3;
  const width = h * (0.19 + 0.018 * sin(phase));
  const lean = h * 0.037 * cos(phase);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = 0.15 + (near ? 0.45 : 0.37) * t;
    const apex = y + (near ? 0.41 : 0.49);
    const tip = new Vector3(root.x + lean * apex, root.y + h * apex, root.z);
    const tint = tints[Math.round(t * 2)];
    const branch = (j: number) => {
      const angle = phase + i * 0.49 + (j * PI * 2) / sides;
      const drop = sin(angle * 3 + i);
      const r = width * (1 - 0.37 * t) * (1 + 0.13 * drop);
      const edge = y - (near ? 0.024 : 0.014) * drop;
      return new Vector3(root.x + lean * y + r * cos(angle), root.y + h * edge, root.z + r * sin(angle));
    };
    let previous = branch(0);
    for (let j = 1; j <= sides; j++) {
      const next = branch(j);
      face(tint, 0.82 + 0.14 * t - 0.29 * ((previous.x + next.x) / 2 - root.x) / width, previous, tip, next);
      previous = next;
    }
  }
}

export function boulder(face: Face, base: Vector3, size: number) {
  const phase = size * 21;
  const peak = new Vector3(base.x + size * 0.2, base.y + size * (1 + 0.18 * cos(phase)), base.z);
  const point = (i: number, upper: boolean) => {
    const a = phase + (i * PI * 2) / 7;
    const r = size * ((upper ? 0.66 : 1.04) + 0.07 * sin(3 * a) + 0.05 * cos(5 * a + phase));
    // The skirt reaches below the slope on the downhill side.
    const y = upper ? 0.68 + 0.1 * cos(2 * a) : -0.75;
    return new Vector3(base.x + r * cos(a), base.y + size * y, base.z + r * sin(a) * (1 + 0.16 * sin(phase)));
  };
  let low = point(0, false), high = point(0, true);
  for (let i = 1; i <= 7; i++) {
    const a = point(i, false), b = point(i, true);
    face('#71626a', 0.86, low, high, a);
    face('#79696c', 0.94, a, high, b);
    face('#95807c', 0.9, high, peak, b);
    low = a;
    high = b;
  }
}

const PINES = [['#122f39', '#174049', '#255456'], ['#1b3d43', '#275455', '#3d6860'], ['#a44624', '#c96026', '#f49a37']];
const LEAVES = {
  birch: ['#d99a2b', '#efb93f', '#c9a63c', '#9aa348'],
  maple: ['#b5452a', '#d2622b', '#e08434', '#8d3a30'],
  poplar: ['#5f7f4a', '#7d9450', '#c0a03e', '#4f7350'],
  bush: ['#4b6a4a', '#7a7a3e', '#b06a34', '#5c5a48'],
  oak: ['#3f7a45', '#528c46', '#6a9e4a', '#47834f'],
  willow: ['#86ad55', '#9dbd62', '#78a35a', '#a8c06c'],
  blossom: ['#f2a7bd', '#f7c4cf', '#e98fae', '#fbe0e0'],
  hedge: ['#3f7244', '#4f8248', '#5d8f4c', '#477a4b'],
};

// Sideways offset, height, width and half-height of each clump, as shares of the tree's height.
const ROUND = [[0, 0.68, 0.24, 0.3], [0.14, 0.58, 0.18, 0.19], [-0.15, 0.61, 0.17, 0.18]];
const SHRUB = [[0, 0.4, 0.6, 0.45], [0.5, 0.3, 0.4, 0.32]];
const CLUMPS = {
  birch: ROUND,
  maple: ROUND,
  poplar: [[0, 0.55, 0.12, 0.42]],
  oak: ROUND,
  blossom: ROUND,
  willow: [[0, 0.62, 0.27, 0.32], [0.16, 0.45, 0.16, 0.3], [-0.16, 0.45, 0.16, 0.3]],
  bush: SHRUB,
  hedge: SHRUB,
};

/** `tint` from 0 to 1 picks the colour. */
export function tree(face: Face, root: Vector3, kind: TreeKind, h: number, distance: number, tint: number) {
  root.y -= 0.35;
  const trunk = (r: number, height: number, color: string) => {
    const sides = distance < 15 ? 5 : 4;
    for (let i = 0; i < sides; i++) {
      const [a, b] = [i, i + 1].map((n) => (n * PI * 2) / sides);
      const p = (angle: number, radius: number, y: number) => new Vector3(root.x + cos(angle) * radius, root.y + y, root.z + sin(angle) * radius);
      face(color, 0.8 - 0.3 * cos((a + b) / 2), p(a, r, 0), p(b, r, 0), p(b, r * 0.6, height));
      face(color, 0.8 - 0.3 * cos((a + b) / 2), p(a, r, 0), p(b, r * 0.6, height), p(a, r * 0.6, height));
    }
  };
  if (kind === 'pine') {
    trunk(0.022 * h, h * 0.55, '#483637');
    const autumn = tint < 0.16;
    return crown(face, root, h, distance, autumn ? PINES[2] : PINES[Number(tint > 0.58)]);
  }
  if (CLUMPS[kind] !== SHRUB) trunk(0.02 * h, h * 0.6, kind === 'birch' ? '#d9d0c4' : '#4b3a37');
  const color = LEAVES[kind][Math.floor(tint * 4)];
  const phase = h * 17;
  // Overlapping clumps of leaves, each a lumpy ball lit from the low sun on the left.
  const clumps = CLUMPS[kind];
  const sides = distance < 25 ? 8 : 6, rings = distance < 25 ? 5 : 4;
  for (const [n, [off, up, wide, tall]] of clumps.entries()) {
    const cx = root.x + off * h * cos(phase), cy = root.y + up * h, cz = root.z + off * h * sin(phase);
    const at = (i: number, j: number) => {
      const a = ((i % sides) * PI * 2) / sides + j * 0.4 + phase, e = (j / rings) * PI;
      const r = h * wide * sin(e) * (1 + 0.14 * sin(a * 3 + j * 2 + n));
      return new Vector3(cx + r * cos(a), cy - h * tall * cos(e) * (1 + 0.06 * sin(a * 2)), cz + r * sin(a));
    };
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < sides; i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        const light = 0.72 + (0.3 * (j + 1)) / rings - (0.22 * ((a.x + c.x) / 2 - cx)) / (h * wide);
        face(color, light, a, b, c);
        face(color, light * 0.95, a, c, d);
      }
  }
}
