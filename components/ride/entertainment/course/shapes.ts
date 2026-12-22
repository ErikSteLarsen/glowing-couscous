import * as THREE from 'three';
import { profile } from './rider-skin';
import { wordmark } from './wordmark';

const V = THREE.Vector3;
const up = new V(0, 1, 0);
const tau = Math.PI * 2;

export type Point = [number, number, number];
/** A cross section on the way along a tube: its middle, width and depth. */
export type Section = [x: number, y: number, z: number, width: number, depth: number];

export type Enamel = { base: THREE.Color; accent: THREE.Color };
// Airbrushed spots in bike space (metres). Narrower across the bike to separate the two sides.
const spots: [x: number, y: number, z: number, radius: number, strength: number][] = [
  [-0.004, 0.847, 0.295, 0.043, 0.94],
  [0.025, 0.465, -0.117, 0.053, 1],
  [-0.023, 0.585, -0.19, 0.061, 0.94],
  [0.02, 0.764, -0.044, 0.053, 0.72],
  [-0.015, 0.74, 0.13, 0.042, 0.8],
  [0.023, 0.76, -0.402, 0.041, 0.85],
  [0.043, 0.535, -0.444, 0.05, 0.94],
  [-0.045, 0.415, -0.48, 0.032, 0.65],
  [0.013, 0.625, 0.221, 0.057, 0.85],
  [-0.024, 0.39, 0.14, 0.046, 0.8],
  [0.042, 0.5, 0.354, 0.067, 1],
  [-0.046, 0.46, 0.39, 0.047, 0.94],
  [0.04, 0.309, 0.31, 0.042, 0.75],
  [-0.05, 0.32, 0.39, 0.04, 0.86],
  [-0.029, 0.58, 0.27, 0.034, 0.79],
  [0.015, 0.52, -0.128, 0.029, 0.55],
  [-0.023, 0.42, -0.092, 0.035, 0.81],
  [0.024, 0.61, -0.275, 0.046, 0.76],
  [-0.02, 0.78, -0.22, 0.061, 0.9],
  [-0.022, 0.68, 0.17, 0.048, 0.68],
  [0.02, 0.37, 0.08, 0.04, 0.76],
];

function frameSpot(x: number, y: number, z: number) {
  let amount = 0;
  for (const [cx, cy, cz, r, strength] of spots) {
    const distanceSq = ((x - cx) * 2.4) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
    amount += strength * Math.exp(-distanceSq / (r * r));
  }
  return Math.min(1, amount);
}

type Paint = number | Enamel;

/** Bakes a rigid part into one draw call, including the colour changes. */
export function part(parent: THREE.Object3D, draw: (tools: ReturnType<typeof shapes>) => void,
  material: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true })) {
  const positions: number[] = [], colors: number[] = [], normals: number[] = [];
  const color = new THREE.Color();
  draw(shapes((geometry, tint) => {
    const vertices = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    if (typeof tint === 'number') color.setHex(tint);
    // Compute the airbrush once per indexed vertex, before expanding the triangles.
    const coverage = typeof tint === 'object'
      ? Array.from({ length: vertices.count }, (_, i) => frameSpot(vertices.getX(i), vertices.getY(i), vertices.getZ(i)))
      : null;
    for (let i = 0; i < (geometry.index?.count ?? vertices.count); i++) {
      const j = geometry.index?.getX(i) ?? i;
      const x = vertices.getX(j), y = vertices.getY(j), z = vertices.getZ(j);
      positions.push(x, y, z);
      normals.push(normal.getX(j), normal.getY(j), normal.getZ(j));
      if (typeof tint === 'object') color.lerpColors(tint.base, tint.accent, coverage![j]);
      colors.push(color.r, color.g, color.b);
    }
    geometry.dispose();
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Rounds the corners of a line, `bend` metres to each side of a corner. */
function rounded(points: Point[], bend: number) {
  const corners = points.map((p) => new V(...p));
  const path = [corners[0]];
  for (let i = 1; i < corners.length - 1; i++) {
    const corner = corners[i];
    const [from, to] = [corners[i - 1], corners[i + 1]].map((next) =>
      corner.clone().lerp(next, Math.min(0.5, bend / corner.distanceTo(next))));
    path.push(...new THREE.QuadraticBezierCurve3(from, corner, to).getPoints(6));
  }
  return [...path, corners.at(-1)!];
}

/** A closed surface through oval rings, with soft ends. */
function hull(path: THREE.Vector3[], sizes: [width: number, depth: number][], columns: number) {
  const positions: number[] = [], index: number[] = [];
  const tangents = path.map((_, i) => path[Math.min(path.length - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize());
  const across = new V(1, 0, 0), deep = new V(), center = new V(), p = new V();
  if (Math.abs(tangents[0].x) > 0.9) across.set(0, 0, 1);
  function ring(i: number, scale: number, out: number) {
    const t = tangents[i], [width, depth] = sizes[i];
    // Carry the section along the tube so it never twists.
    across.addScaledVector(t, -across.dot(t)).normalize();
    deep.crossVectors(t, across);
    center.copy(path[i]).addScaledVector(t, out);
    for (let c = 0; c < columns; c++) {
      const angle = c * tau / columns;
      p.copy(center).addScaledVector(across, width / 2 * scale * Math.cos(angle)).addScaledVector(deep, depth / 2 * scale * Math.sin(angle));
      positions.push(p.x, p.y, p.z);
    }
  }
  const end = path.length - 1, soft = [0.01, 0.5, 0.86];
  const cap = (i: number) => 0.35 * Math.min(...sizes[i]);
  for (const scale of soft) ring(0, scale, -cap(0) * Math.sqrt(1 - scale * scale));
  path.forEach((_, i) => ring(i, 1, 0));
  for (const scale of soft.toReversed()) ring(end, scale, cap(end) * Math.sqrt(1 - scale * scale));
  const rows = positions.length / 3 / columns;
  for (let row = 0; row < rows - 1; row++) for (let c = 0; c < columns; c++) {
    const a = row * columns + c, b = row * columns + (c + 1) % columns;
    index.push(a, b, a + columns, b, b + columns, a + columns);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)).setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function shapes(add: (geometry: THREE.BufferGeometry, tint: Paint) => void) {
  function oval(tint: number, center: Point, size: Point, tilt = 0) {
    add(new THREE.SphereGeometry(1, 20, 12).scale(...size).rotateX(tilt).translate(...center), tint);
  }
  /** A straight round bar with flat ends. */
  function tube(tint: number, a: Point, b: Point, width: number, end = width, sides = 16) {
    const axis = new V(...b).sub(new V(...a));
    const center = new V(...a).addScaledVector(axis, 0.5);
    const geometry = new THREE.CylinderGeometry(end, width, axis.length(), sides);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()));
    add(geometry.translate(center.x, center.y, center.z), tint);
  }
  /** A round bar bent through the points. */
  function bar(tint: number, points: Point[], radius: number, bend: number, sides = 12) {
    const path = rounded(points, bend);
    add(hull(path, path.map(() => [radius * 2, radius * 2]), sides), tint);
  }
  /** One flowing tube through oval sections. */
  function loft(tint: Paint, sections: Section[], columns = 18) {
    let along = 0;
    const keys = sections.map((section, i) => {
      const [x, y, z] = sections[Math.max(0, i - 1)];
      along += Math.hypot(section[0] - x, section[1] - y, section[2] - z);
      return [along, ...section];
    });
    const at = profile(keys), steps = Math.max(6, Math.ceil(along / (typeof tint === 'object' ? 0.016 : 0.026)));
    const rows = Array.from({ length: steps + 1 }, (_, i) => along * i / steps);
    add(hull(rows.map((s) => new V(at(s, 1), at(s, 2), at(s, 3))), rows.map((s) => [at(s, 4), at(s, 5)]), columns), tint);
  }
  // Revolve a radial cross section around the axle.
  function band(tint: number, ...points: [radius: number, offset: number][]) {
    add(new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), 72).rotateZ(-Math.PI / 2), tint);
  }
  // The wordmark, wrapped three times onto each face.
  function tempo(side: number, color: number) {
    const letters = wordmark();
    const pos = letters.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const angle = (pos.getX(i) + y * 0.14 - 31) * 0.021;
      const r = 0.249 + y * 0.0061;
      pos.setXYZ(i, 0.017, r * Math.cos(angle), -r * Math.sin(angle));
    }
    letters.computeVertexNormals();
    if (side < 0) letters.rotateY(Math.PI);
    for (let n = 0; n < 3; n++) add(letters.clone().rotateX((n - 0.19) * tau / 3), color);
    letters.dispose();
  }
  return { oval, tube, bar, loft, band, tempo };
}
