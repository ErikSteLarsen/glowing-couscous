import { Vector3 } from 'three';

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
