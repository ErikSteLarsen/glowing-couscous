import * as T from 'three';

/**
 * One ring of a body surface. A ring at the same place as the one before it only changes the colour;
 * `edge` starts a new piece of cloth or skin with its own shading.
 */
export type Ring = { at: number; tint: number | T.Color; lift?: number; edge?: boolean };

/** A soft bump: 1 in the middle, fading out over about `width`. */
export const bell = (distance: number, width: number) => Math.exp(-((distance / width) ** 2));

/** Smooth curve through rows of [position, ...values], flat beyond both ends. */
export function profile(keys: number[][]) {
  const slopes = keys.map((_, i) => {
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i + 1)];
    return a.map((value, c) => (b[c] - value) / (b[0] - a[0]));
  });
  return (at: number, column: number) => {
    let i = 0;
    while (i < keys.length - 2 && at > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0];
    const u = T.MathUtils.clamp((at - a[0]) / h, 0, 1), v = 1 - u;
    return a[column] * v * v * (1 + 2 * u) + b[column] * u * u * (3 - 2 * u)
      + h * u * v * (v * slopes[i][column] - u * slopes[i + 1][column]);
  };
}

/** Rings evenly spaced between two places, both included. */
export function rings(from: number, to: number, count: number, tint: number, lift = 0): Ring[] {
  return Array.from({ length: count }, (_, i) => ({ at: from + (to - from) * i / (count - 1), tint, lift }));
}

/**
 * Closed rings joined into one smooth skin. Move its points, then call `shade`: the normals follow the
 * rings, also across a colour change, so a bending joint keeps its soft light without any facets.
 */
export function skin(list: Ring[], columns: number, mirrored: boolean) {
  const geometry = new T.BufferGeometry();
  const count = list.length * columns;
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const normal = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const colors = new Float32Array(count * 3), index: number[] = [];
  const before: number[] = [], after: number[] = [];
  const twin = (row: number) => !list[row].edge && list[row].at === list[row - 1]?.at;
  const tint = new T.Color();
  list.forEach((ring, row) => {
    tint.set(ring.tint);
    for (let i = 0; i < columns; i++) tint.toArray(colors, (row * columns + i) * 3);
    let a = row, b = row;
    while (a > 0 && twin(a)) a--;
    before.push(list[a].edge || !a ? a : a - 1);
    while (b + 1 < list.length && twin(b + 1)) b++;
    after.push(b + 1 < list.length && !list[b + 1].edge ? b + 1 : b);
    if (!row || ring.edge || twin(row)) return;
    for (let i = 0; i < columns; i++) {
      const c = (row - 1) * columns, j = (i + 1) % columns;
      const corners = [c + i, c + j, c + i + columns, c + j, c + j + columns, c + i + columns];
      index.push(...(mirrored ? corners.reverse() : corners));
    }
  });
  geometry.setIndex(index);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  const p = position.array, n = normal.array, sign = mirrored ? -1 : 1;

  /** Normals of the rings from `from` up to, but not including, `to`. */
  function shade(from = 0, to = list.length) {
    for (let row = from; row < to; row++) {
      const a = before[row] * columns, b = after[row] * columns;
      for (let i = 0; i < columns; i++) {
        const k = (row * columns + i) * 3, u = (a + i) * 3, v = (b + i) * 3;
        const l = (row * columns + (i + columns - 1) % columns) * 3, r = (row * columns + (i + 1) % columns) * 3;
        const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2];
        const bx = p[v] - p[u], by = p[v + 1] - p[u + 1], bz = p[v + 2] - p[u + 2];
        const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
        const scale = sign / (Math.hypot(x, y, z) || 1);
        n[k] = x * scale;
        n[k + 1] = y * scale;
        n[k + 2] = z * scale;
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  }
  return { mesh, list, columns, position, normal, shade };
}
export type Skin = ReturnType<typeof skin>;

/** A ring of points on another surface: place, outward normal and the direction the new skin leaves in. */
export type Seam = { points: T.Vector3[]; normals: T.Vector3[]; leave: T.Vector3[] };

/**
 * Grows a skin from a seam into a limb: ring 0 lies on the seam and ring `last` is already placed on
 * the limb. Every column follows one curve that starts along the first surface and ends along the limb,
 * so the light runs across the joint without a crease however far it folds.
 */
export function bridge(
  surface: Skin, last: number, seam: Seam, arrive: T.Vector3[],
  options: { tension: number[]; swell: number[]; limit?: number },
) {
  const { position, normal, columns } = surface;
  const p = position.array, n = normal.array;
  for (let i = 0; i < columns; i++) {
    const a = seam.points[i], t = seam.leave[i], out = seam.normals[i], s = arrive[i];
    const e = (last * columns + i) * 3;
    // Where limb and trunk fold together the curve goes straight across, so the cloth fills the crease.
    const open = T.MathUtils.smoothstep(t.dot(s), -1, -0.1);
    const chord = Math.hypot(p[e] - a.x, p[e + 1] - a.y, p[e + 2] - a.z) * options.tension[i] * open;
    // Swell halfway between the two surfaces: down over the seat when the hip is folded.
    let bx = out.x + n[e], by = out.y + n[e + 1], bz = out.z + n[e + 2];
    const size = options.swell[i] / Math.max(0.5, Math.hypot(bx, by, bz));
    bx *= size; by *= size; bz *= size;
    for (let row = 0; row < last; row++) {
      const u = row / last, v = 1 - u, k = (row * columns + i) * 3;
      const h0 = v * v * (1 + 2 * u), h1 = 1 - h0, g0 = u * v * v * chord, g1 = -u * u * v * chord;
      const swell = 16 * u * u * v * v;
      p[k] = h0 * a.x + h1 * p[e] + g0 * t.x + g1 * s.x + swell * bx;
      p[k + 1] = h0 * a.y + h1 * p[e + 1] + g0 * t.y + g1 * s.y + swell * by;
      p[k + 2] = h0 * a.z + h1 * p[e + 2] + g0 * t.z + g1 * s.z + swell * bz;
      // Rings stay in order along the limb, also where the thigh folds against the belly. The seam itself stays put.
      if (options.limit !== undefined) {
        const cap = options.limit - 0.0015 * (last - row);
        p[k + 1] = Math.min(p[k + 1], cap + Math.max(0, a.y - options.limit + 0.0015 * last) * v * v);
      }
    }
  }
  surface.shade(1, last);
  for (let i = 0; i < columns; i++) seam.normals[i].toArray(n, i * 3);
}
