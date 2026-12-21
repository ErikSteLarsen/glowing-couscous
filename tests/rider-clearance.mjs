// Plays the whole stop and return without a renderer and measures real mesh gaps.
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
import * as T from 'three';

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

const names = ['frame', 'body', 'head', 'shoeL', 'thighL', 'shinL', 'armL', 'forearmL',
  'shoeR', 'thighR', 'shinR', 'armR', 'forearmR'];

/** Calls `visit` for every frame of a stop, a rest at the post and the ride away. */
export function play({ createCyclist, advanceStop, riding, departureDistance }, visit, fps = 30) {
  const cyclist = createCyclist();
  let state = riding;
  for (let n = 0; n < 36 * fps; n++) {
    const time = n / fps, power = time < 1 || time >= 18 ? 200 : 0;
    state = advanceStop(state, 0, power, false, 1 / fps);
    const advance = state.returning ? departureDistance(state.seconds) : 0;
    cyclist.update('hoods', power ? 88 : 0, advance, 1 / fps, state.waiting > 0 || state.seconds > 0, state, !power);
    if (time > 18 && !state.seconds) return;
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
function points(object) {
  const list = [];
  object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    for (const i of corners(mesh)) {
      list.push(new T.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), i).applyMatrix4(mesh.matrixWorld));
    }
  });
  return list;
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
