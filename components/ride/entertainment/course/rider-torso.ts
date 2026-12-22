import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { profile, rings, skin, type Ring, type Seam } from './rider-skin';

const { smoothstep, clamp } = T.MathUtils;

// Height above the hips, half width, depth in front and behind, before the spine curves (metres).
const male = profile([
  [0, 0.15, 0.107, 0.121], [0.05, 0.149, 0.109, 0.121], [0.1, 0.144, 0.11, 0.116], [0.15, 0.139, 0.109, 0.11],
  [0.2, 0.138, 0.107, 0.107], [0.27, 0.146, 0.112, 0.111], [0.335, 0.157, 0.118, 0.116], [0.4, 0.169, 0.121, 0.122],
  [0.45, 0.174, 0.115, 0.12], [0.49, 0.167, 0.102, 0.11], [0.52, 0.147, 0.09, 0.098], [0.545, 0.113, 0.078, 0.086],
  [0.565, 0.079, 0.0685, 0.07], [0.59, 0.071, 0.064, 0.066],
]);

function curve(y: number) {
  return 0.041 * Math.sin(Math.PI * clamp((y - 0.07) / 0.48, 0, 1));
}

/** The cut of the female jersey: a narrower waist, chest and shoulders over slightly wider hips. */
function jerseyWidth(y: number) {
  return 1.065 - 0.215 * smoothstep(y, 0.04, 0.205) + 0.044 * smoothstep(y, 0.205, 0.36);
}

const bell = (distance: number, width: number) => Math.exp(-((distance / width) ** 2));

/**
 * The whole trunk as one surface. `angle` runs from the spine over the right side to the chest.
 * `u` is the height in metres; below the hips it follows the seat round to the crotch at -0.2.
 */
export function trunk(female: boolean) {
  return (angle: number, u: number, out = new T.Vector3()) => {
    const sin = Math.sin(angle), cos = Math.cos(angle), y = Math.max(0, u);
    const under = clamp(-u / 0.2, 0, 1) * Math.PI / 2;
    const side = Math.abs(Math.atan2(sin, cos)), front = Math.PI - side;
    let depth = male(y, cos < 0 ? 2 : 3);
    if (cos > 0) {
      // A shallow spine between the long back muscles, and the shoulder blades under the jersey.
      depth -= 0.005 * bell(side, 0.2) * smoothstep(y, 0.08, 0.2) * (1 - smoothstep(y, 0.42, 0.52));
      depth += 0.006 * bell(side - 0.62, 0.32) * bell(y - 0.43, 0.06);
    } else {
      depth += (female ? 0 : 0.005) * bell(front - 0.55, 0.4) * bell(y - 0.405, 0.055);
      if (female) depth *= 1 + 0.16 * Math.sin(Math.PI * clamp((y - 0.2) / 0.218, 0, 1));
    }
    const width = male(y, 1) * (female ? jerseyWidth(y) : 1);
    const round = Math.cos(under);
    if (cos < 0) depth *= 1 - 0.22 * Math.sin(under);
    return out.set(
      width * round * Math.sign(sin) * Math.abs(sin) ** 0.92,
      u < 0 ? -0.095 * Math.sin(under) : u,
      depth * round * cos + curve(y),
    );
  };
}
type Trunk = ReturnType<typeof trunk>;

/** An oval opening on the trunk, `count` points round it. */
export function opening(shape: Trunk, side: number, count: number, size: { height: number; width: number; tall: number }, turn: (i: number) => [number, number]): Seam {
  const seam: Seam = { points: [], normals: [], leave: [] };
  const a = new T.Vector3(), b = new T.Vector3();
  const mirror = (v: T.Vector3) => v.set(v.x * side, v.y, v.z);
  for (let i = 0; i < count; i++) {
    const [across, along] = turn(i * 2 * Math.PI / count);
    const angle = Math.PI / 2 + size.width * across, u = size.height + size.tall * along;
    const point = shape(angle, u);
    const inward = shape(angle - 0.02 * size.width * across, u - 0.02 * size.tall * along).sub(point).normalize();
    a.subVectors(shape(angle + 0.01, u), shape(angle - 0.01, u, b));
    b.subVectors(shape(angle, u + 0.002), shape(angle, u - 0.002, new T.Vector3()));
    seam.points.push(mirror(point));
    seam.leave.push(mirror(inward));
    seam.normals.push(mirror(a.cross(b).normalize().clone()));
  }
  return seam;
}

// The groin slopes down to the front, so the hip folds there and the belly runs on above it.
export const hipHole = { height: -0.052, width: 1.4, tall: 0.137, tilt: 0.38 };
export const armHole = { height: 0.468, width: 0.86, tall: 0.07, tilt: 0 };

export type Kit = { yoke: number; collar: number; tab: number; hem: number; sleeveStripe: number; line: number; base: number; pocket: number; shorts: number; thighHem: number; socks: number };

/** Jersey, collar, pockets and the seat of the shorts. The sleeves and the shorts' legs grow out of it. */
export function torso(kit: Kit, female: boolean): T.Mesh {
  const shape = trunk(female);
  const base = new T.Color(kit.base), yoke = new T.Color(kit.yoke);
  const fade: Ring[] = rings(0.2, 0.32, 7, 0).map((ring, i) => ({ ...ring, tint: base.clone().lerp(yoke, i / 6) }));
  const list: Ring[] = [
    ...rings(-0.2, 0.1, 15, kit.shorts),
    // The jersey lies over the shorts.
    { at: 0.097, tint: kit.hem, lift: -0.001, edge: true }, { at: 0.0971, tint: kit.hem, lift: 0.002 },
    { at: 0.0972, tint: kit.hem, lift: 0.002, edge: true }, { at: 0.12, tint: kit.hem, lift: 0.0015 },
    { at: 0.12, tint: kit.base, lift: 0.0015 }, { at: 0.145, tint: kit.base }, { at: 0.172, tint: kit.base }, ...fade,
    { at: 0.32, tint: kit.line }, { at: 0.334, tint: kit.line }, ...rings(0.334, 0.562, 15, kit.yoke),
    { at: 0.555, tint: kit.collar, lift: -0.002, edge: true }, { at: 0.5551, tint: kit.collar, lift: 0.003 },
    { at: 0.5552, tint: kit.collar, lift: 0.003, edge: true }, { at: 0.57, tint: kit.collar, lift: 0.0025 }, { at: 0.588, tint: kit.collar, lift: 0.002 },
    { at: 0.588, tint: kit.collar, lift: 0.002, edge: true }, { at: 0.5881, tint: kit.collar, lift: -0.012 },
  ];
  const columns = 48;
  const surface = skin(list, columns, false);
  const { mesh, position } = surface;
  const p = new T.Vector3();
  list.forEach(({ at, lift = 0 }, row) => {
    for (let i = 0; i < columns; i++) {
      const angle = i * 2 * Math.PI / columns;
      shape(angle, at, p);
      p.x += lift * Math.sin(angle);
      p.z += lift * Math.cos(angle);
      // Tuck the hidden surface below the sleeves and the legs of the shorts.
      const across = Math.acos(Math.cos(angle)) - Math.PI / 2;
      for (const hole of [hipHole, armHole]) {
        const x = across / hole.width, y = (at - hole.height) / hole.tall + hole.tilt * Math.max(0, x);
        const inside = 1 - x * x - y * y;
        // Whole cells under the seam stay put, so the two skins never part there.
        const shrink = 1 - 0.3 * smoothstep(inside, 0.3, 0.9);
        p.set(p.x * shrink, p.y, curve(Math.max(0, at)) * (1 - shrink) + p.z * shrink);
      }
      position.setXYZ(row * columns + i, p.x, p.y, p.z);
    }
  });
  surface.shade();

  // Pocket seams and the reflective tab follow the back.
  const parts = [mesh.geometry];
  const onBack = (x: number, y: number, lift: number) => {
    let angle = Math.asin(clamp(x / 0.15, -1, 1));
    for (let i = 0; i < 6; i++) angle += (x - shape(angle, y, p).x) / 0.15;
    shape(angle, y, p);
    return new T.Vector3(p.x + lift * Math.sin(angle), y, p.z + lift * Math.cos(angle));
  };
  function piping(points: T.Vector3[], radius: number, tint: number) {
    const tube = new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length * 2, radius, 6).deleteAttribute('uv');
    // Close both ends to a point.
    const position = tube.getAttribute('position'), end = position.count - 7;
    for (let i = 0; i < 7; i++) {
      position.setXYZ(i, points[0].x, points[0].y, points[0].z);
      position.setXYZ(end + i, points.at(-1)!.x, points.at(-1)!.y, points.at(-1)!.z);
    }
    const color = new T.Color(tint), colors = new Float32Array(position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    parts.push(tube.setAttribute('color', new T.BufferAttribute(colors, 3)));
  }
  const cut = female ? 0.88 : 1;
  piping(Array.from({ length: 11 }, (_, i) => onBack((i - 5) * 0.0225 * cut, 0.229, 0.0005)), 0.0035, kit.pocket);
  for (const side of [-1, 1]) piping([0.229, 0.19, 0.15, 0.121].map((y) => onBack(side * 0.043, y, 0)), 0.0028, kit.pocket);
  piping([-0.02, -0.01, 0, 0.01, 0.02].map((x) => onBack(x, 0.156, 0.001)), 0.0055, kit.tab);
  mesh.geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return mesh;
}
