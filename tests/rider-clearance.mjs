// Plays the whole stop and return without a renderer and measures real mesh gaps.
import { createRequire } from 'node:module';
import test from 'node:test';
import path from 'node:path';
import { build } from 'esbuild';
import * as T from 'three';
import { defaultLook, riderBodies } from '../lib/ride/rider-look.ts';

export async function loadRider(root = process.cwd()) {
  const { outputFiles } = await build({
    stdin: {
      contents: `export { createCyclist } from '@/components/ride/entertainment/course/cyclist';
        export { advanceStop, riding, stopTiming, departureDistance } from '@/lib/ride/dismount';`,
      resolveDir: root,
    },
    bundle: true, write: false, format: 'cjs', platform: 'node',
    alias: { '@': path.resolve(root) }, external: ['three'],
  });
  const bundle = { exports: {} };
  new Function('require', 'module', 'exports', outputFiles[0].text)(
    createRequire(import.meta.url), bundle, bundle.exports);
  return bundle.exports;
}

export function testBodies(name, check) {
  for (const { id } of riderBodies) {
    test(`${id} — ${name}`, () => check({ ...defaultLook, body: id }));
  }
}

const names = ['frame', 'body', 'head', 'shoeL', 'thighL', 'shinL', 'armL', 'forearmL',
  'shoeR', 'thighR', 'shinR', 'armR', 'forearmR'];

/** Calls `visit` for every frame of a stop, a rest at the post and the ride away. */
export function play({ createCyclist, advanceStop, riding, departureDistance }, visit, { fps = 30, back = 18, look = defaultLook } = {}) {
  const cyclist = createCyclist(look);
  let state = riding;
  for (let n = 0; n < 36 * fps; n++) {
    const time = n / fps, power = time < 1 || time >= back ? 200 : 0;
    state = advanceStop(state, 0, power, false, 1 / fps);
    const advance = state.returning ? departureDistance(state.seconds) : 0;
    cyclist.update('hoods', power ? 88 : 0, advance, 1 / fps, state.waiting > 0 || state.seconds > 0, state, !power);
    if (time > back && !state.seconds) return;
    if (!state.seconds) continue;
    cyclist.group.updateMatrixWorld(true);
    const parts = Object.fromEntries(names.map((name, i) => [name, cyclist.group.children[i]]));
    visit({ time, state, parts, advance });
  }
}

const cache = new WeakMap();
function corners(mesh) {
  const attribute = mesh.geometry.getAttribute('position');
  if (!cache.has(mesh)) {
    const seen = new Set(), unique = [];
    for (let i = 0; i < attribute.count; i++) {
      const key = [attribute.getX(i), attribute.getY(i), attribute.getZ(i)].map((v) => v.toFixed(4)).join();
      if (!seen.has(key)) { seen.add(key); unique.push(i); }
    }
    cache.set(mesh, unique);
  }
  return cache.get(mesh);
}

/** Vertices in world space. */
export function points(object) {
  const list = [];
  object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    for (const i of corners(mesh)) {
      list.push(new T.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), i).applyMatrix4(mesh.matrixWorld));
    }
  });
  return list;
}

/** The right leg, with rings between the thigh's own widely spaced rows, beyond the hip socket. */
export function rightLeg({ thighR, shinR, shoeR }) {
  const list = [...points(shinR), ...points(shoeR)];
  for (let y = 0.16; y <= 0.45; y += 0.02) {
    const radius = y < 0.28 ? 0.094 - (y - 0.118) * 0.09 : 0.08 - (y - 0.28) * 0.16;
    for (let j = 0; j < 16; j++) {
      const a = j * Math.PI / 8;
      list.push(new T.Vector3((radius - 0.009) * Math.cos(a), y, radius * Math.sin(a)).applyMatrix4(thighR.matrixWorld));
    }
  }
  return list;
}

// Gaps wider than `least` are not worth measuring.
// Measure vertex-to-face distances in world space, including the moving jersey
// and sleeves. Only use the face normal for points near the surface (open cuffs).
export function gap(points, mesh, least = Infinity) {
  const { index, attributes } = mesh.geometry;
  const faces = [];
  const box = new T.Box3();
  const vertex = (i) => new T.Vector3().fromBufferAttribute(attributes.position, index?.getX(i) ?? i)
    .applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < (index?.count ?? attributes.position.count); i += 3) {
    const face = new T.Triangle(vertex(i), vertex(i + 1), vertex(i + 2));
    box.expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c);
    if (face.getArea() > 1e-8) faces.push(face);
  }
  const nearest = new T.Vector3(), normal = new T.Vector3();
  for (const p of points) {
    if (box.distanceToPoint(p) > Math.max(0, least)) continue;
    let distance = Infinity, side = 0;
    for (const face of faces) {
      face.closestPointToPoint(p, nearest);
      const d = nearest.distanceToSquared(p);
      if (d >= distance) continue;
      distance = d;
      side = nearest.sub(p).dot(face.getNormal(normal));
    }
    least = Math.min(least, Math.sqrt(distance) * (side > 0 && distance < 0.0036 ? -1 : 1));
  }
  return least;
}

/** Both lower legs against the wheels, frame, cranks and pedals. */
export function bikeGaps(parts) {
  const { frame } = parts, inverse = frame.matrixWorld.clone().invert();
  const fork = frame.children.find((child) => child.isGroup);
  const steered = fork.matrixWorld.clone().invert();
  const [wheel] = fork.children;
  const hub = new T.Vector3(0, 0.27, 0.095);
  const tubes = [[[0, 0.79, 0.2], hub, 0.03], [[0, 0.76, -0.33], hub, 0.04], [[0, 0.76, -0.33], [0, 0.77, 0.2], 0.03]];
  const cranks = frame.children.filter((child) => child.isMesh && Math.abs(child.position.x) > 0.06 && Math.abs(child.position.y - 0.27) < 1e-6);
  for (const crank of cranks) {
    const at = (y, x) => new T.Vector3(x * Math.sign(crank.position.x), y, 0).applyMatrix4(crank.matrix);
    tubes.push([at(0, 0.01), at(0.172, 0.01), 0.02], [at(0.172, 0), at(0.172, 0.068), 0.013]);
  }
  const lines = tubes.map(([a, b, r]) => [new T.Line3(new T.Vector3(...a), new T.Vector3(...b)), r]);
  const disc = (p, y, z) => Math.hypot(Math.max(0, Math.abs(p.x) - 0.014), Math.max(0, Math.hypot(p.y - y, p.z - z) - 0.334));
  const least = { front: Infinity, rear: Infinity, frame: Infinity }, local = new T.Vector3(), close = new T.Vector3();
  for (const side of ['L', 'R']) for (const p of [...points(parts[`shin${side}`]), ...points(parts[`shoe${side}`])]) {
    local.copy(p).applyMatrix4(steered);
    least.front = Math.min(least.front, disc(local, wheel.position.y, wheel.position.z));
    local.copy(p).applyMatrix4(inverse);
    least.rear = Math.min(least.rear, disc(local, 0.334, 0.5));
    for (const [line, r] of lines)
      least.frame = Math.min(least.frame, line.closestPointToPoint(local, true, close).distanceTo(local) - r);
  }
  return least;
}
