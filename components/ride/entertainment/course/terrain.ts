import { shoreline, type water } from './water';
import * as T from 'three';
import { elevationAt, gradientAt, headingAt, lapDistance, type VirtualCourse } from '@/lib/ride/virtual-course';
import { boulder, crown } from './flora';

const { sin, cos, PI } = Math;
type Point = T.Vector3;

// Integrate the horizontal projection of each metre of road once per loop.
export function roadPath(course: VirtualCourse) {
  const path = [new T.Vector3()];
  for (let d = 0; d < course.lengthM; d++) {
    const angle = headingAt(d + 0.5, course);
    const run = 1 / Math.hypot(1, gradientAt(d + 0.5, course));
    path.push(path[d].clone().add(new T.Vector3(sin(angle) * run, 0, -cos(angle) * run)));
  }
  return (d: number, side = 0, up = 0) => {
    const lap = Math.floor(d / course.lengthM);
    const s = lapDistance(d, course),
      i = Math.floor(s);
    const point = path[i]
      .clone()
      .lerp(path[i + 1], s - i)
      .addScaledVector(path[course.lengthM], lap);
    const angle = headingAt(d, course);
    return point.add(new T.Vector3(side * cos(angle), elevationAt(d, course) + up, side * sin(angle)));
  };
}

/** Coloured triangles that become one mesh, so a section takes few draw calls. */
function layer() {
  const vertices: number[] = [],
    colors: number[] = [];
  return {
    vertices,
    colors,
    mesh(castShadow: boolean) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
      mesh.castShadow = castShadow;
      // Self-shadowing at the low sun angle leaves fine stripes across the tree crowns.
      mesh.receiveShadow = !castShadow;
      return mesh;
    },
  };
}

export const SECTION = 100;
export function landscape(start: number, course: VirtualCourse, at: ReturnType<typeof roadPath>, lake: ReturnType<typeof water>) {
  const group = new T.Group();
  // Ground only receives shadows. Casting its own from a low sun would stripe the road.
  const ground = layer(),
    objects = layer();
  let paint = ground;
  let seed = lapDistance(start, course) + 71;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const palette = new Map<string, T.Color>();
  function face(tint: string, light: number, ...points: Point[]) {
    let color = palette.get(tint);
    if (!color) {
      color = new T.Color(tint);
      palette.set(tint, color);
    }
    for (const v of points) {
      paint.vertices.push(v.x, v.y, v.z);
      paint.colors.push(color.r * light, color.g * light, color.b * light);
    }
  }
  function quad(tint: string, a: Point, b: Point, c: Point, d: Point, shade = 1) {
    face(tint, shade, a, b, c, a, c, d);
  }
  function band(d: number, x: number, width: number, h: number, tint: string) {
    quad(tint, at(d, x, h), at(d, x + width, h), at(d + 1, x + width, h), at(d + 1, x, h));
  }
  function cone(base: Point, r: number, h: number, tint: string, top: number, sides = 6, cap = false) {
    const ring = (i: number, radius: number, y: number) => {
      const a = (i * PI * 2) / sides + 0.34;
      return new T.Vector3(base.x + cos(a) * radius, base.y + y, base.z + sin(a) * radius);
    };
    const center = cap ? base.clone().setY(base.y + h) : null;
    for (let i = 0; i < sides; i++) {
      const shade = 0.8 - 0.34 * cos(((i + 0.5) * PI * 2) / sides);
      const a = ring(i, top, h), b = ring(i + 1, top, h);
      quad(tint, ring(i, r, 0), ring(i + 1, r, 0), b, a, shade);
      if (center) face(tint, 1, center, b, a);
    }
  }
  function verge(d: number, side: number) {
    const r = Math.abs(side) - 3.5;
    const rise = side < 0 ? -0.36 : 0.34 + 0.22 * sin(d * 0.046) + 0.13 * cos(d * 0.099);
    return at(d, side, -0.06 + r * rise + (side < 0 ? 0.12 : 0.036) * sin(d * 0.7 + side) * Math.min(r, 2));
  }
  const shore = shoreline(start, SECTION, course, verge, face);
  function pine(d: number, x: number, h: number) {
    const root = x < 0 ? shore.pine(d, (-x - 7) / 7) : verge(d, x);
    root.y -= 0.35;
    cone(root, 0.022 * h, h * 0.55, '#483637', h * 0.014, x < 15 ? 5 : 4);
    const autumn = random() < 0.16;
    const tints = autumn
      ? ['#a44624', '#c96026', '#f49a37']
      : random() < 0.5
        ? ['#122f39', '#174049', '#255456']
        : ['#1b3d43', '#275455', '#3d6860'];
    crown(face, root, h, Math.abs(x), tints);
  }
  // Timber huts sit above the uphill verge, with the gable facing the road.
  function hut(d: number) {
    const origin = verge(d, 11.5);
    const yaw = -headingAt(d, course);
    const local = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyAxisAngle(new T.Vector3(0, 1, 0), yaw).add(origin);
    function board(x: number, y: number, z: number, w: number, h: number, tint: string) {
      quad(tint, local(x, y, z), local(x, y + h, z), local(x, y + h, z + w), local(x, y, z + w));
    }
    for (const side of [-1, 1]) {
      const z = side * 2.7;
      quad('#a83b2b', local(-3, -3, z), local(-3, 3, z), local(3, 3, z), local(3, -3, z));
      function trim(x: number, y: number, w: number, h: number, tint: string, offset: number) {
        const depth = z + side * offset;
        quad(tint, local(x, y, depth), local(x + w, y, depth), local(x + w, y + h, depth), local(x, y + h, depth));
      }
      trim(-3, -0.35, 0.16, 3.28, '#ffe7c3', 0.02);
      trim(2.84, -0.35, 0.16, 3.28, '#ffe7c3', 0.02);
      trim(-0.7, 1, 1.4, 1.25, '#ffe7c3', 0.02);
      for (const col of [-0.6, 0.04]) trim(col, 1.1, 0.56, 1.05, '#f9a44a', 0.04);
      trim(-0.6, 1.62, 1.2, 0.055, '#ffe7c3', 0.06);
      trim(-3, -3, 6, 2.65, '#615861', 0.02);
      quad('#403943', local(-3.5, 2.8, side * 3.15), local(-3.5, 2.62, side * 3.15), local(3.5, 2.62, side * 3.15), local(3.5, 2.8, side * 3.15));
      quad('#243341', local(-3.5, 5, 0), local(-3.5, 2.8, side * 3.15), local(3.5, 2.8, side * 3.15), local(3.5, 5, 0));
      quad('#ffe7c3', local(-3.51, 5, 0), local(-3.51, 2.8, side * 3.15), local(-3.51, 2.62, side * 3.15), local(-3.51, 4.82, 0));
      const x = side * 3;
      board(x, -3, -2.7, 5.4, 6, '#cf4833');
      face('#cf4833', 1, local(x, 3, -2.7), local(x, 5, 0), local(x, 3, 2.7));
      board(-3.02, -2, side * 2.59 - 0.09, 0.18, 5, '#ffedce');
      board(-3.01, -3, side < 0 ? -2.72 : 0.58, 2.14, 2.65, '#71626a');
      const start = side * 1.65 - 0.5;
      board(-3.02, 1, start, 1, 1.25, '#fff3ce');
      for (const col of [0, 0.42]) board(-3.04, 1.1, start + 0.1 + col, 0.36, 1.05, '#f9a44a');
      board(-3.06, 1.62, start + 0.1, 0.8, 0.055, '#fff3ce');
      board(-3.06, 0.94, start - 0.06, 1.12, 0.08, '#ffe6bc');
    }
    board(-3.02, -1, -0.58, 1.16, 3.35, '#ffe6bc');
    board(-3.04, -1, -0.49, 0.98, 3.24, '#34333b');
    cone(local(1, 3, 0.9), 0.45, 2.7, '#483b3d', 0.45, 4);
    cone(local(1, 5.55, 0.9), 0.55, 0.18, '#243341', 0.55, 4, true);
  }
  function sign(d: number, label: string) {
    cone(at(d, 4, -0.5), 0.055, 2.01, '#514a48', 0.055);
    const board = document.createElement('canvas');
    board.width = 512;
    board.height = 128;
    const ctx = board.getContext('2d')!;
    ctx.fillStyle = '#193140';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#fff9db';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#fff9db';
    ctx.font = 'bold 66px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 256, 88, 478);
    const map = new T.CanvasTexture(board);
    map.colorSpace = T.SRGBColorSpace;
    const plate = new T.Mesh(new T.PlaneGeometry(2.4, 0.6), new T.MeshBasicMaterial({ map }));
    plate.position.copy(at(d, 4, 1.8));
    plate.rotation.y = -headingAt(d, course);
    group.add(plate);
  }
  for (let d = start; d < start + SECTION; d++) {
    paint = ground;
    const metre = lapDistance(d, course);
    if (metre === 0) sign(d, 'Lap');
    if (course.name === 'Lakeside Loop' && (metre === 4380 || metre === 6200)) sign(d, metre === 4380 ? 'Climb' : 'Summit');
    band(d, -3.05, 6.1, 0, '#434758');
    band(d, -0.045, 0.09, 0.012, '#edba75');
    if (metre % 8 < 4) band(d, 0.12, 0.085, 0.012, '#edba75');
    for (const side of [-1, 1]) {
      paint = ground;
      band(d, side * 2.8 - 0.055, 0.11, 0.014, '#efe4d5');
      band(d, side < 0 ? -3.5 : 3.05, 0.45, -0.004, '#987868');
      if (side < 0) {
        const { left, right, stone } = shore.draw(d, random);
        quad('#977563', at(d, -3.5, -0.004), left, right, at(d + 1, -3.5, -0.004));
        if (stone && sin(d * 31.4) * cos(d * 0.41) > 0.71) {
          const base = stone.clone().add(new T.Vector3(-0.7 - sin(d * 1.8), -0.24, 0));
          const size = 0.55 + 0.32 * sin(d * 3.7);
          cone(base, size, size * 0.9, '#48404a', size * 0.58, 5);
          base.y += size * 0.9;
          cone(base, size * 0.58, 0.14, '#7c6965', 0, 5);
        }
      }
      const widths = side < 0 ? [] : [3.5, 5, 8, 13, 20, 31];
      for (let i = 1; i < widths.length; i++) {
        const a = side * widths[i - 1],
          b = side * widths[i];
        const tint = i < 3 ? '#c68647' : '#96714b';
        const u = verge(d, a),
          v = verge(d, b),
          q = verge(d + 1, b),
          r = verge(d + 1, a);
        const shade = side < 0
          ? 0.82 + 0.12 * sin(d * 0.16) + random() * 0.18
          : 0.89 + 0.05 * sin(d * 0.12 + i) + random() * 0.016;
        face(tint, shade, u, v, r);
        face(tint, side < 0 ? shade * 0.91 : shade, v, q, r);
        if (i === 1) quad('#977563', at(d, side * 3.5, -0.004), u, r, at(d + 1, side * 3.5, -0.004));
      }
      paint = objects;
      if (d % 12 === 0) {
        const stake = at(d, 3.27 * side, -0.12);
        cone(stake, 0.08, 0.83, '#e5d9bc', 0.08);
        cone(stake.clone().setY(stake.y + 0.82), 0.081, 0.23, '#242936', 0.081, 6, true);
        cone(stake.clone().setY(stake.y + 0.91), 0.083, 0.08, '#ff8050', 0.083);
      }
      for (let j = 0; j < 7; j++) {
        const root = verge(d + random(), side * (3.58 + random() * 2.6));
        root.y -= 0.045;
        const h = 0.09 + random() * 0.32;
        const tint = random() > 0.5 ? '#ffbe54' : '#db7544';
        const lean = sin(h * 48) * 0.16;
        const tip = root.clone();
        face(tint, 1, root, tip.set(root.x + lean, root.y + h, root.z), new T.Vector3(root.x, root.y, root.z + 0.075));
        if (h > 0.18) {
          tip.set(root.x - lean * 0.7, root.y + h * 0.72, root.z + 0.12);
          face(tint, 0.94, root, tip, new T.Vector3(root.x + 0.044, root.y, root.z));
        }
      }
    }
    // Huts and trees stand back from the road, so the swinging camera never passes through them.
    if (metre % 500 === 247) hut(d);
    if (Math.abs((metre % 500) - 247) > 9) {
      if (d % 2 === 0) pine(d, 10 + random() * 17, 4 + random() * 10);
      if (random() < 0.18) pine(d, 9.5 + random() * 3, 3 + random() * 7);
    }
    if (random() < 0.09 && sin(d * 0.048) > 0.1) pine(d, -8 - random() * 6, 4 + random() * 6);
    if (d % 5 === 0) {
      const b = verge(d, 4.5 + random() * 3);
      const size = 0.32 + random() * 0.85;
      b.y -= size * 0.32;
      boulder(face, b, size);
    }
  }
  group.add(ground.mesh(false), objects.mesh(true), lake.shallows(shore.edges));
  return group;
}
