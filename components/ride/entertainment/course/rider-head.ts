import * as THREE from 'three';
import { indices, vertices } from './portrait';
import { femalePortrait } from './portrait-female';
import { wordmark } from './wordmark';

const tint = (hex: number) => new THREE.Color(hex);
const neckSkin = tint(0xc47d59), trim = tint(0x10131b), black = tint(0x171a22), white = tint(0xffffff);

// Coloured triangles collected in head space, in metres.
function surface() {
  const positions: number[] = [], colors: number[] = [], index: number[] = [];
  return {
    count: () => positions.length / 3,
    vertex(x: number, y: number, z: number, color: THREE.Color) {
      positions.push(x, y, z);
      colors.push(color.r, color.g, color.b);
    },
    triangle(...corners: [number, number, number]) {
      index.push(...corners);
    },
    // Join consecutive rows of equal length into a smooth sheet.
    sheet(start: number, rows: number, columns: number) {
      for (let i = 0; i < rows - 1; i++) {
        for (let j = 0; j < columns - 1; j++) {
          const a = start + i * columns + j, b = a + columns;
          index.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

function decode(data: string): DataView {
  const bytes = atob(data);
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
  return new DataView(buffer.buffer);
}

/** The face, ears and upper neck, from the packed head in portrait.ts. */
export function face(female: boolean): THREE.Mesh {
  const skin = surface();
  const records = decode(vertices), triangles = decode(indices);
  const morph = female ? decode(femalePortrait) : null;
  const color = new THREE.Color();
  for (let i = 0; i < records.byteLength; i += 9) {
    const offset = i / 9 * 6;
    const colors = morph ?? records;
    const rgb = morph ? offset + 3 : i + 6;
    color.setRGB(colors.getUint8(rgb) / 255, colors.getUint8(rgb + 1) / 255, colors.getUint8(rgb + 2) / 255, THREE.SRGBColorSpace);
    const coordinate = (axis: number) =>
      (records.getInt16(i + 2 * axis, true) + 6 * (morph?.getInt8(offset + axis) ?? 0)) / 100000;
    skin.vertex(coordinate(0), coordinate(1), coordinate(2), color);
  }
  for (let i = 0; i < triangles.byteLength; i += 6) {
    skin.triangle(triangles.getUint16(i, true), triangles.getUint16(i + 2, true), triangles.getUint16(i + 4, true));
  }
  const mesh = new THREE.Mesh(skin.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 }));
  mesh.castShadow = true;
  return mesh;
}

/** Smooth neck in body space, rounded off inside the head so every head angle joins cleanly. */
export function neck(): THREE.Mesh {
  const outline = [[0.064, 0.565], [0.06, 0.6], [0.056, 0.64], [0.053, 0.675], [0.046, 0.7], [0.03, 0.718], [0, 0.726]];
  const geometry = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 28);
  const position = geometry.getAttribute('position');
  // Deepen it towards the jaw, so the throat stays covered when the rider looks up the road.
  for (let i = 0; i < position.count; i++) {
    const climb = position.getY(i) - 0.565;
    position.setZ(i, position.getZ(i) * (1 + climb * 3.2) - climb * 0.24);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: neckSkin, roughness: 0.76 }));
  mesh.castShadow = true;
  return mesh;
}

// Helmet sections from brow to tail, in millimetres: half width, crown height, lower edge, distance behind the face.
const sections = [
  [0, 38, 21, -146], [27, 50, 20, -144], [51, 71, 17, -135], [75, 98, 13, -112], [93, 121, 5, -70], [102, 133, -20, -20], [103, 134, -46, 30],
  [93, 125, -42, 80], [72, 108, -14, 130], [46, 86, 10, 180], [22, 63, 26, 222], [0, 43, 40, 234],
];
const crown = new THREE.CatmullRomCurve3(sections.map(([w, top, , z]) => new THREE.Vector3(w, top, z)), false, 'catmullrom');
const rim = new THREE.CatmullRomCurve3(sections.map(([w, , edge, z]) => new THREE.Vector3(w, edge, z)), false, 'catmullrom');

// A point on the shell: u runs from brow to tail, v from the left edge over the crown to the right edge.
function shellPoint(u: number, v: number, lift = 0): THREE.Vector3 {
  const { x: half, y: top, z } = crown.getPoint(u);
  const edge = rim.getPoint(u).y;
  const waist = edge + (top - edge) * 0.36;
  const side = v < 0.5 ? -1 : 1, climb = Math.min(v, 1 - v) / 0.5;
  let x = half, y = waist;
  if (climb < 0.3) {
    const drop = 1 - climb / 0.3;
    x = half * (1 - 0.09 * drop * drop);
    y = waist + (edge - waist) * drop;
  } else {
    const angle = (climb - 0.3) / 0.7 * Math.PI / 2;
    x = half * Math.cos(angle) ** 0.88;
    y = waist + (top - waist) * Math.sin(angle) ** 0.94;
  }
  return new THREE.Vector3(side * (x + lift), y, z).multiplyScalar(0.001);
}

/** Long-tailed aero shell, black at the brow and painted at the tail. */
export function helmet(accent: THREE.Color): THREE.Mesh {
  const shell = surface();
  const rows = 44, columns = 41;
  const color = new THREE.Color();
  // Rows sit closer together where the brow and tail round off.
  const along = (row: number) => (1 - Math.cos(Math.PI * row / (rows - 1))) / 2;
  for (let i = 0; i < rows; i++) {
    const u = along(i);
    for (let j = 0; j < columns; j++) {
      const point = shellPoint(u, j / (columns - 1));
      color.lerpColors(black, accent, THREE.MathUtils.smoothstep(point.z - point.y * 0.5, -0.02, 0.17));
      shell.vertex(point.x, point.y, point.z, color);
    }
  }
  shell.sheet(0, rows, columns);
  // Turn the lower edge inwards, and close the tail behind the head.
  const lining = shell.count();
  for (let i = 0; i < rows; i++) {
    const u = along(i);
    const left = shellPoint(u, 0), right = shellPoint(u, 1);
    const inner = 0.86 * (1 - THREE.MathUtils.smoothstep(left.z, 0.06, 0.12));
    shell.vertex(right.x, right.y, right.z, trim);
    shell.vertex(right.x * inner, right.y + 0.014 * inner, right.z, trim);
    shell.vertex(left.x * inner, left.y + 0.014 * inner, left.z, trim);
    shell.vertex(left.x, left.y, left.z, trim);
  }
  for (let i = 0; i < rows - 1; i++) {
    const a = lining + i * 4, b = a + 4;
    const closed = shellPoint(along(i), 0).z > 0.1;
    for (const j of closed ? [0, 1, 2] : [0, 2]) {
      shell.triangle(a + j, b + j, a + j + 1);
      shell.triangle(b + j, b + j + 1, a + j + 1);
    }
  }
  // Slim intakes at the brow and exhausts above the tail, laid onto the surface.
  for (const side of [-1, 1]) {
    for (const [from, to, v, width] of [[0.25, 0.365, 0.13, 0.016], [0.69, 0.855, 0.1, 0.018]]) {
      const start = shell.count(), steps = 20;
      for (let i = 0; i <= steps; i++) {
        const spread = width * Math.sin(Math.PI * i / steps) ** 0.6;
        for (const offset of [-spread, -spread / 2, 0, spread / 2, spread]) {
          const point = shellPoint(from + (to - from) * i / steps, 0.5 + side * (v + offset), 0.6);
          shell.vertex(point.x, point.y + 0.0008, point.z, trim);
        }
      }
      shell.sheet(start, steps + 1, 5);
    }
    const letters = wordmark(), flat = letters.getAttribute('position'), order = letters.getIndex()!;
    const start = shell.count();
    for (let i = 0; i < flat.count; i++) {
      const letterX = (flat.getX(i) + flat.getY(i) * 0.2 - 31) * -side;
      const climb = 0.085 + flat.getY(i) * 0.0085;
      const point = shellPoint(0.6 + letterX * 0.0047, side < 0 ? climb : 1 - climb, 1.3);
      shell.vertex(point.x, point.y, point.z, accent.r > 0.7 ? trim : white);
    }
    for (let i = 0; i < order.count; i += 3) shell.triangle(start + order.getX(i), start + order.getX(i + 1), start + order.getX(i + 2));
    letters.dispose();
  }
  const mesh = new THREE.Mesh(shell.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, side: THREE.DoubleSide }));
  mesh.castShadow = true;
  return mesh;
}

/** Smoked shield tucked under the brow and swept back to the straps. */
export function visor(): THREE.Mesh {
  // Height fraction and setback in millimetres. Round the last few mm into the rim.
  const profile = [[0, 0], [0.25, 1], [0.5, 3], [0.75, 6], [0.9, 8], [0.95, 9], [0.98, 10.5], [1, 13]];
  const columns = 65, colors: number[] = [];
  const geometry = new THREE.PlaneGeometry(1, 1, columns - 1, profile.length - 1);
  const positions = geometry.getAttribute('position');
  const smoke = tint(0x393e46);
  for (const [i, [t, setback]] of profile.entries()) {
    const edge = i === profile.length - 1;
    const color = edge ? trim : smoke;
    for (let j = 0; j < columns; j++) {
      const along = j / (columns - 1) * 2 - 1;
      const u = Math.abs(along);
      const top = shellPoint(u * 0.448, along < 0 ? 0 : 1);
      const taper = 1 - u ** 14;
      // Rise from 70 mm below the head origin and blend into the temple.
      const bottom = -0.07 + 0.275 * (top.z + 0.146);
      const y = THREE.MathUtils.lerp(top.y + 0.002, bottom, t * taper);
      const bend = setback * 0.001 * taper;
      positions.setXYZ(i * columns + j, top.x * (1 - 0.06 * t * taper), y, top.z + bend);
      colors.push(color.r, color.g, color.b, edge ? 0.9 : 0.84 - 0.24 * t);
    }
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const material = new THREE.MeshPhongMaterial({
    vertexColors: true, shininess: 90, specular: 0x99aabb,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  material.forceSinglePass = true;
  return new THREE.Mesh(geometry, material);
}
