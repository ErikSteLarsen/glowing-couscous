import * as T from 'three';
import { headingAt, lapDistance, type VirtualCourse } from '@/lib/ride/virtual-course';
import type { banks } from './banks';
import type { Land } from './land';

export type Point = T.Vector3;
/**
 * A place to build in metres: x points away from the road (to the right for a frame on the road),
 * y up, and z back towards the approaching rider. Left and right are mirror images.
 */
export type Frame = (x: number, y: number, z: number) => Point;
/** `seconds` keeps counting; `gap` is how far ahead of the rider it is, negative once passed. */
export type Update = (object: T.Group, seconds: number, gap: number) => void;

const { sin, cos, PI } = Math;

/** Coloured triangles that become one mesh, so a section takes few draw calls. */
export function layer() {
  const vertices: number[] = [], colors: number[] = [];
  return {
    vertices,
    colors,
    mesh(kind: 'ground' | 'object' | 'glow') {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      if (kind !== 'glow') geometry.computeVertexNormals();
      const look = { vertexColors: true, side: T.DoubleSide };
      const mesh = new T.Mesh(geometry, kind === 'glow' ? new T.MeshBasicMaterial(look) : new T.MeshLambertMaterial(look));
      // Ground casting its own shadow from a low sun would stripe the road, and
      // objects shadowing themselves leaves fine stripes across the tree crowns.
      mesh.castShadow = kind === 'object';
      mesh.receiveShadow = kind === 'ground';
      return mesh;
    },
  };
}

const palette = new Map<string, T.Color>();
export function colour(tint: string) {
  let color = palette.get(tint);
  if (!color) palette.set(tint, (color = new T.Color(tint)));
  return color;
}

/** Shapes that all end up in one merged mesh (plus one for whatever `glow` paints). */
export function shapes(solid = layer(), light = layer()) {
  let paint = solid;
  function face(tint: string, shade: number, ...points: Point[]) {
    const { r, g, b } = colour(tint);
    for (const v of points) {
      paint.vertices.push(v.x, v.y, v.z);
      paint.colors.push(r * shade, g * shade, b * shade);
    }
  }
  function quad(tint: string, a: Point, b: Point, c: Point, d: Point, shade = 1) {
    face(tint, shade, a, b, c, a, c, d);
  }
  const kit = {
    face,
    quad,
    /** A flat outline with three or more corners. */
    poly(f: Frame, tint: string, corners: ReadonlyArray<readonly [number, number, number]>, shade = 1) {
      const p = corners.map((c) => f(...c));
      for (let i = 2; i < p.length; i++) face(tint, shade, p[0], p[i - 1], p[i]);
    },
    /** A box centred on x and z, standing on y. */
    box(f: Frame, x: number, y: number, z: number, w: number, h: number, depth: number, tint: string, shade = 1, underside = true) {
      const [a, b, c, d] = [x - w / 2, x + w / 2, z - depth / 2, z + depth / 2];
      quad(tint, f(a, y, c), f(b, y, c), f(b, y + h, c), f(a, y + h, c), shade);
      quad(tint, f(a, y, d), f(b, y, d), f(b, y + h, d), f(a, y + h, d), shade);
      quad(tint, f(a, y, c), f(a, y, d), f(a, y + h, d), f(a, y + h, c), shade);
      quad(tint, f(b, y, c), f(b, y, d), f(b, y + h, d), f(b, y + h, c), shade);
      quad(tint, f(a, y + h, c), f(b, y + h, c), f(b, y + h, d), f(a, y + h, d), shade);
      if (underside) quad(tint, f(a, y, c), f(b, y, c), f(b, y, d), f(a, y, d), shade * 0.7);
    },
    /** A pitched roof with the ridge along x, or along z. The gables are filled with `wall`. */
    roof(f: Frame, x: number, y: number, z: number, w: number, h: number, depth: number, tint: string, wall?: string, ridge: 'x' | 'z' = 'x') {
      const p = (u: number, up: number, v: number) => ridge === 'x' ? f(x + u * w / 2, y + up, z + v * depth / 2) : f(x + v * w / 2, y + up, z + u * depth / 2);
      for (const v of [-1, 1]) quad(tint, p(-1.06, h, 0), p(1.06, h, 0), p(1.06, -0.08 * h, 1.1 * v), p(-1.06, -0.08 * h, 1.1 * v));
      if (wall) for (const u of [-1, 1]) face(wall, 1, p(u, 0, -1), p(u, 0, 1), p(u, h * 0.98, 0));
    },
    /** A cylinder, or a cone or funnel when `top` differs from `r`. */
    pillar(f: Frame, x: number, y: number, z: number, r: number, h: number, tint: string, top = r, sides = 8, cap = true) {
      const ring = (i: number, radius: number, up: number) => f(x + cos((i * 2 * PI) / sides) * radius, y + up, z + sin((i * 2 * PI) / sides) * radius);
      for (let i = 0; i < sides; i++) {
        quad(tint, ring(i, r, 0), ring(i + 1, r, 0), ring(i + 1, top, h), ring(i, top, h));
        if (cap && top) face(tint, 1, f(x, y + h, z), ring(i, top, h), ring(i + 1, top, h));
      }
    },
    /** A low-poly ball; `ry` flattens or stretches it. */
    ball(f: Frame, x: number, y: number, z: number, r: number, tint: string, ry = r, sides = 7, rings = 4) {
      const at = (i: number, j: number) => {
        const a = (i * 2 * PI) / sides + j * 0.3, e = (j / rings) * PI;
        return f(x + r * sin(e) * cos(a), y - ry * cos(e), z + r * sin(e) * sin(a));
      };
      for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) quad(tint, at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), 0.86 + (0.14 * j) / rings);
    },
    /** A straight square bar between two points: rails, poles, ropes, arms and legs. */
    beam(f: Frame, a: readonly [number, number, number], b: readonly [number, number, number], thick: number, tint: string, end = thick) {
      const p = f(...a), q = f(...b), along = q.clone().sub(p);
      const u = new T.Vector3(0, 1, 0).cross(along);
      if (u.lengthSq() < 1e-6 * along.lengthSq()) u.set(1, 0, 0);
      u.normalize();
      const v = along.clone().cross(u).normalize();
      const ring = (o: Point, r: number) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => o.clone().addScaledVector(u, (i * r) / 2).addScaledVector(v, (j * r) / 2));
      const m = ring(p, thick), n = ring(q, end);
      for (let i = 0; i < 4; i++) quad(tint, m[i], m[(i + 1) % 4], n[(i + 1) % 4], n[i], i % 2 ? 0.92 : 1);
    },
    /** Everything drawn inside keeps its full colour, like a lit window or a lamp. */
    glow(draw: () => void) {
      const before = paint;
      paint = light;
      draw();
      paint = before;
    },
  };
  return { kit, solid, light };
}
export type Shapes = ReturnType<typeof shapes>['kit'];

const plain: Frame = (x, y, z) => new T.Vector3(x, y, z);

export type Mover = { object: T.Group; at: number; update: Update };

/** The tools a sight is built with. Everything is placed by metres along the lap from the sight. */
export function sightKit(options: {
  shapes: Shapes;
  bank: ReturnType<typeof banks>;
  group: T.Group;
  origin: Point;
  movers: Mover[];
  land: Land;
  course: VirtualCourse;
  /** Distance ridden to the sight, laps included. */
  distance: number;
  at: (d: number, side?: number, up?: number) => Point;
}) {
  const { group, origin, movers, land, course, distance, at } = options;
  /** Upright at a point: `turn` rotates it, in radians. */
  function upright(base: Point, d: number, side: number, turn: number): Frame & { base: Point; yaw: number; side: number } {
    const yaw = -headingAt(d, course) + turn;
    const c = cos(yaw), s = sin(yaw);
    const f = (x: number, y: number, z: number) => {
      const u = x * side;
      return new T.Vector3(base.x + u * c + z * s, base.y + y, base.z - u * s + z * c);
    };
    return Object.assign(f, { base, yaw, side });
  }
  type Upright = ReturnType<typeof upright>;
  function on(point: Point, along: number, x: number, turn: number) {
    return upright(point.sub(origin), distance + along, x < 0 ? -1 : 1, turn);
  }
  return {
    ...options.shapes,
    /** A box centred on x and z, standing on y. The ground rises a little against one the size of a building. */
    box(f: Frame, x: number, y: number, z: number, w: number, h: number, depth: number, tint: string, shade = 1) {
      const grounded = Math.min(w, depth) >= 2.5 && h >= 1.5 && y <= 0.3 && options.bank(f, distance, x, y, z, w, h, depth);
      options.shapes.box(f, x, y, z, w, h, depth, tint, shade, !grounded);
    },
    /** A cylinder, cone or funnel. The ground rises a little against one the size of a tower. */
    pillar(f: Frame, x: number, y: number, z: number, r: number, h: number, tint: string, top = r, sides = 8, cap = true) {
      if (r >= 1.3 && h >= 1.5 && y <= 0.3) options.bank(f, distance, x, y, z, r * 2, h, r * 2, true);
      options.shapes.pillar(f, x, y, z, r, h, tint, top, sides, cap);
    },
    /** Always the same numbers for the same sight. */
    random: (() => {
      let seed = Math.round(lapDistance(distance, course)) + 977;
      return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    })(),
    /** Standing on the ground, `x` metres to the side (negative is left). */
    ground: (along: number, x: number, turn = 0, up = 0) => on(land.ground(distance + along, x, up), along, x, turn),
    /** Floating on the water. Make sure the land there is below it. */
    afloat(along: number, x: number, turn = 0, up = 0) {
      const point = land.ground(distance + along, x);
      point.y = land.level + up;
      return on(point, along, x, turn);
    },
    /** On the road, x to the right of its centre. */
    road: (along: number, turn = 0) => on(at(distance + along), along, 1, turn),
    /** A point that follows the road's curves: `side` metres from the centre, `up` metres above it. */
    along: (d: number, side: number, up: number) => at(distance + d, side, up).sub(origin),
    /** Ground height above the road there, for matching a wall or a deck to the land. */
    rise: (along: number, x: number) => land.rise(distance + along, x),
    /** Something that moves. Build it around (0, 0, 0) and change its position or rotation in `update`, both in the frame's own directions. */
    moving(f: Upright, build: (shapes: Shapes, frame: Frame) => void, update: Update) {
      const place = new T.Group(), object = new T.Group(), parts = shapes();
      place.position.copy(f.base);
      place.rotation.y = f.yaw;
      place.scale.x = f.side;
      build(parts.kit, plain);
      if (parts.solid.vertices.length) object.add(parts.solid.mesh('object'));
      if (parts.light.vertices.length) object.add(parts.light.mesh('glow'));
      place.add(object);
      group.add(place);
      movers.push({ object, at: distance, update });
    },
    /** A plain sign: cream letters on dark blue, `w` metres wide and readable to the approaching rider. */
    sign(f: Upright, x: number, y: number, z: number, w: number, h: number, label: string) {
      const board = document.createElement('canvas');
      board.width = 512;
      board.height = Math.round((512 * h) / w);
      const ctx = board.getContext('2d')!;
      ctx.fillStyle = '#193140';
      ctx.fillRect(0, 0, 512, board.height);
      ctx.strokeStyle = ctx.fillStyle = '#fff9db';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, 500, board.height - 12);
      ctx.font = `bold ${Math.round(board.height * 0.52)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 256, board.height * 0.53, 470);
      const map = new T.CanvasTexture(board);
      map.colorSpace = T.SRGBColorSpace;
      const plate = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
      plate.position.copy(f(x, y, z));
      plate.rotation.y = f.yaw;
      group.add(plate);
    },
  };
}
export type Kit = ReturnType<typeof sightKit>;
