import * as T from 'three';
import type { Frame, layer } from './kit';
import { STATIONS, type Land } from './land';

/** Metres a bank reaches out from a wall, and how far up the wall it starts. */
const REACH = 1.2, HEIGHT = 0.2;
/** Longest piece of a bank, so that it follows the land. */
const PIECE = 6;
/** How dark the ground is right against a wall. */
const SHADE = 0.7;

/** Points round a footprint, from -1 to 1 both ways. */
const CIRCLE = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
function rectangle(w: number, depth: number): number[][] {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  return corners.flatMap(([a, b], i) => {
    const [c, e] = corners[(i + 1) % 4], pieces = Math.ceil((a === c ? depth : w) / PIECE);
    return Array.from({ length: pieces }, (_, n) => [a + ((c - a) * n) / pieces, b + ((e - b) * n) / pieces]);
  });
}

/**
 * Earth banked up against the foot of a building, so its walls grow out of the land instead of cutting into it.
 * It takes the colour of the ground around it and is part of the ground, so it adds no draw call.
 * Returns whether the building stands on open land; on paving, water or another thing it is left as it is.
 */
export function banks({ ground, land, origin, soil }: {
  ground: ReturnType<typeof layer>;
  land: Land;
  origin: T.Vector3;
  soil: (d: number, side: number, x: number, station: number) => T.Color;
}) {
  const sea = land.level - origin.y;
  /** A point of the bank `up` metres above the land under `p`, with the colour of the land there. */
  function rest(p: T.Vector3, metre: number, up: number, shade: number) {
    const { d, x, side } = land.locate(p.clone().add(origin), metre), r = Math.abs(x);
    const far = Math.max(1, STATIONS.findIndex((station) => station >= r)), near = STATIONS[far - 1];
    const station = far - 1 + (r - near) / (STATIONS[far] - near), level = land.ground(d, x).y - origin.y;
    return { point: new T.Vector3(p.x, level + up, p.z), level, r, tint: soil(d, side, r, station).multiplyScalar(shade) };
  }

  /** `metre` is near the building; `x`, `z`, `w` and `depth` are its footprint in the frame, from `y` up to `y + h`. Round ones fill it as a circle. */
  return function bank(f: Frame, metre: number, x: number, y: number, z: number, w: number, h: number, depth: number, round = false) {
    const { here } = land.areaAt(metre), foot = f(x, y, z), top = f(x, y + h, z);
    if (here.bridge || (here.kerb && here.left.grass?.length === 0 && here.right.grass?.length === 0)) return false;
    // Only things that stand upright.
    if (Math.hypot(top.x - foot.x, top.z - foot.z) > 0.01 || top.y < foot.y) return false;
    const ring = round ? CIRCLE : rectangle(w, depth);
    const inner = ring.map(([a, b]) => rest(f(x + (a * w) / 2, y, z + (b * depth) / 2), metre, HEIGHT, SHADE));
    if (inner.some(({ level, r }) => r < 5 || level < sea + 0.3 || foot.y > level + 0.3)) return false;
    // A foundation shows just above the ground at its lowest corner. Less than that is something buried.
    if (top.y < Math.min(...inner.map(({ level }) => level)) + 0.25) return false;
    const outer = ring.map(([a, b]) => rest(f(x + a * (w / 2 + REACH), y, z + b * (depth / 2 + REACH)), metre, 0.02, 1));
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      for (const { point, tint } of [inner[i], outer[i], outer[j], inner[i], outer[j], inner[j]]) {
        ground.vertices.push(point.x, point.y, point.z);
        ground.colors.push(tint.r, tint.g, tint.b);
      }
    }
    return true;
  };
}
