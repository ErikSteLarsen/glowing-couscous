import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Millimetres from the pedal spindle. Each row runs from outsole to upper.
const last = [
  [0, -89, 19, 0, -77, 44],
  [23, -83, 15, 17, -70, 47],
  [40, -67, 10, 29, -57, 52],
  [50, -40, 6, 36, -36, 55],
  [54, -10, 5, 38, -10, 60],
  [52, 16, 5, 37, 16, 68],
  [47, 42, 8, 34, 42, 80],
  [42, 68, 13, 29, 72, 91],
  [40, 92, 16, 39, 92, 86],
  [42, 122, 15, 42, 122, 80],
  [43, 146, 13, 38, 148, 85],
  [37, 169, 13, 29, 167, 94],
  [22, 184, 14, 16, 177, 97],
  [0, 189, 15, 0, 180, 98],
];

/** Height gained when the cleat rolls onto the toe or heel. */
export function soleRise(pitch: number) {
  const sin = Math.sin(pitch), cos = Math.cos(pitch);
  let height = 22 * Math.abs(sin) + 2 * cos;
  for (const [, z, base] of last) height = Math.max(height, z * sin - base * cos);
  return (height - 2) / 1000;
}

/** Road shoe with a carbon sole, two dials and a dark collar. */
export function cyclingShoe(group: THREE.Group, side: number, upper: number): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  function add(g: THREE.BufferGeometry, tint: number) {
    const color = new THREE.Color(tint);
    const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    parts.push(g.setAttribute('color', colors).deleteAttribute('uv'));
  }

  function surface(tint: number, rows: THREE.Vector3[][]) {
    const g = new THREE.BufferGeometry().setFromPoints(rows.flat());
    const indices = [], n = rows[0].length;
    for (let i = n; i < rows.length * n; i++) {
      const j = i % n === 0 ? i + n - 1 : i - 1;
      indices.push(j - n, j, i, j - n, i, i - n);
    }
    g.setIndex(indices);
    g.computeVertexNormals();
    add(g, tint);
  }

  const outline = last.concat(last.slice(1, -1).reverse().map(([x, z, b, u, v, h]) => [-x, z, b, -u, v, h]));
  const rim = (t: number, scale: number, lift: number) => outline.map(([x, z, b, u, v, h]) =>
    new THREE.Vector3(THREE.MathUtils.lerp(x, u, t) * scale, THREE.MathUtils.lerp(b, h, t) + lift, THREE.MathUtils.lerp(z, v, t)));
  const top = rim(1, 1, 0);
  const centre = top.map((p) => new THREE.Vector3(0, p.y + (p.z > 75 ? -18 : Math.min(5, Math.abs(p.x) / 4)), p.z));
  surface(0x23272d, [rim(0, 0, 0), rim(0, 0.9, 0), rim(0, 1, 4), rim(0, 1, 10)]);
  surface(upper, [rim(0, 1, 10), rim(0.35, 1.08, 6), rim(0.75, 1.08, 2), top, centre]);

  // Toe perforations.
  for (const sign of [-1, 1]) {
    for (const z of [-52, -41, -30, -19]) {
      for (const x of [7, 17, 27]) {
        const y = 53.9 + (z + 40) * 0.16 + 5 * (1 - x / 36);
        add(new THREE.SphereGeometry(1.9, 7, 4).translate(sign * x, y, z), 0x737880);
      }
    }
  }

  // Crossed cables over the tongue.
  for (const [x, h, z] of [[44, 65, 6], [39, 81, 44]]) {
    for (const sign of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * x, h - 8, z),
        new THREE.Vector3(side * 32, h + 2 + sign * 2.6, z + sign * 7),
        new THREE.Vector3(0, h + 6, z),
        new THREE.Vector3(-side * 31, h + 1 - sign * 4, z - sign * 10),
        new THREE.Vector3(-side * 39, h - 11, z - sign * 10),
      ]);
      add(new THREE.TubeGeometry(path, 16, 1.25, 5), upper === 0xffffff ? 0x90959b : 0xd2d6dd);
    }
  }

  const heel = rim(0.35, 1.08, 6).slice(8, 19);
  const edge = rim(0, 1, 10);
  heel.unshift(edge[7]);
  heel.push(edge[19]);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(heel, false, 'catmullrom', 0.2), 36, 1, 5), upper === 0xffffff ? 0xbac0c6 : 0x737b88);
  const collar = top.slice(7, 20);
  const opening = (scale: number, lift: number) => collar.map((p) =>
    new THREE.Vector3(p.x * scale, p.y + lift, 122 + (p.z - 122) * scale));
  surface(0x464950, [opening(1.04, -5), opening(1.025, 3), opening(0.81, 2), opening(0.72, -13)]);
  add(new THREE.BoxGeometry(17, 34, 4).rotateX(-0.15).translate(0, 81, 183), 0xbfc3c8);
  add(new THREE.BoxGeometry(52, 12, 44).translate(0, 4, 0), 0x383b40);

  for (const [x, y, z] of [[43, 56, 6], [38, 72, 44]]) {
    const axis = new THREE.Vector3(side * 0.8, 0.6, 0);
    function dial(r: number, offset: number, tint: number) {
      const p = new THREE.Vector3(side * x, y, z).addScaledVector(axis, offset);
      add(new THREE.CylinderGeometry(r, r + 0.5, 4, 20).rotateZ(-side * 0.927).translate(p.x, p.y, p.z), tint);
    }
    dial(13, 0, 0xbec2c6);
    dial(10, 3, 0x292c31);
    dial(5, 4, 0x969ca3);
  }

  const geometry = mergeGeometries(parts).scale(0.001, 0.001, 0.001);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}
