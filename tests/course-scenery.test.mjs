import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
import * as T from 'three';

// The scenery uses the app's import alias, so bundle it the way the app does.
const { outputFiles } = await build({
  stdin: {
    contents: `export { countryside, finish, roadPath, SECTION } from '@/components/ride/entertainment/course/terrain';
      export { courseLand } from '@/components/ride/entertainment/course/land';
      export { courseMap } from '@/components/ride/entertainment/course/maps';
      export { lakeLevel, water } from '@/components/ride/entertainment/course/water';
      export { COURSES, courseForRide, elevationAt } from '@/lib/ride/virtual-course';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'cjs', platform: 'node', alias: { '@': path.resolve('.') }, external: ['three'],
});
const bundle = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), bundle, bundle.exports);
const { countryside, finish, roadPath, SECTION, courseLand, courseMap, lakeLevel, water, COURSES, courseForRide, elevationAt } = bundle.exports;

// Signs draw their label on a canvas.
const context = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

const courses = Object.values(COURSES).map((course) => {
  const at = roadPath(course), map = courseMap(course);
  return { course, at, map, land: courseLand(course, map, at), section: countryside(course, map, at, water(course)) };
});

/** Every vertex and colour in a section, where moving things stand at a given moment. */
function contents({ group, movers }) {
  for (const { object, update } of movers) update(object, 12, 60);
  const origin = group.position.clone();
  group.position.set(0, 0, 0);
  group.updateMatrixWorld(true);
  const meshes = [];
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.attributes.position.clone().applyMatrix4(mesh.matrixWorld).array;
    meshes.push({ positions, colors: mesh.geometry.attributes.color?.array, ground: mesh.receiveShadow });
  });
  group.position.copy(origin);
  return meshes;
}
function assertSame(a, b, message) {
  assert.equal(a?.length, b?.length, message);
  let worst = 0;
  for (let i = 0; i < (a?.length ?? 0); i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
  assert.ok(worst < 0.01, `${message}: differs by ${worst}`);
}

test('every lap repeats the first at the same lap distance', () => {
  for (const { course, section } of courses)
    for (const start of [0, 1300, 5200, course.lengthM - SECTION]) {
      const [first, later] = [start, start + 3 * course.lengthM].map((d) => contents(finish(section(d))));
      assert.equal(first.length, later.length);
      for (const [i, mesh] of first.entries()) {
        assertSame(mesh.positions, later[i].positions, `${course.name} at ${start} m`);
        assertSame(mesh.colors, later[i].colors, `${course.name} colours at ${start} m`);
      }
    }
});

test('the land joins up at the lap line and between all sections', () => {
  for (const { course, land, at, section } of courses) {
    for (const x of [-140, -45, -12, -5, 5, 12, 45, 140]) {
      const jump = land.ground(course.lengthM - 0.01, x).distanceTo(land.ground(course.lengthM + 0.01, x));
      assert.ok(jump < 0.1, `${course.name} jumps ${jump} m at ${x} m from the road`);
    }
    // The ground drawn before the line ends on exactly the points the next lap starts from.
    const line = course.lengthM, offset = at(line).sub(at(line - SECTION));
    const ground = (start) => contents(finish(section(start))).find((mesh) => mesh.ground).positions;
    const point = (values, i, shift) => [values[i] - shift.x, values[i + 1] - shift.y, values[i + 2] - shift.z].map((v) => Math.round(v * 5)).join();
    const [before, after] = [ground(line - SECTION), ground(line)];
    const start = new Set(), none = new T.Vector3();
    for (let i = 0; i < after.length; i += 3) start.add(point(after, i, none));
    const seen = new Set();
    for (let i = 0; i < before.length; i += 3) if (start.has(point(before, i, offset))) seen.add(point(before, i, offset));
    const shared = seen.size;
    assert.ok(shared > 25, `${course.name} shares only ${shared} points across the lap line`);
  }
});

test('both sides have dry land beside the road for the whole lap, and water in stretches', () => {
  for (const { course, land } of courses) {
    const wet = { left: 0, right: 0 };
    let rows = 0;
    for (let d = 0; d < course.lengthM; d += 10, rows++) {
      const dry = land.level - elevationAt(d, course);
      for (const [name, side] of [['left', -1], ['right', 1]]) {
        assert.ok(land.rise(d, side * 5) > dry, `${course.name}: water beside the road at ${d} m`);
        if ([16, 27, 45, 75, 100].some((x) => land.rise(d, side * x) < dry)) wet[name]++;
      }
      assert.ok(land.rise(d, -8) <= 0.35, `${course.name}: the bank hides a stopped rider at ${d} m`);
    }
    assert.ok(wet.left + wet.right > rows * 0.15, `${course.name} keeps its water`);
    for (const share of [wet.left / rows, wet.right / rows]) assert.ok(share < 0.85, `${course.name}: one side is nearly all water`);
  }
});

test('something new turns up all the way round, across the lap line too', () => {
  for (const { course, map } of courses) {
    assert.ok(map.areas.length >= 10, course.name);
    assert.equal(map.areas[0].from, 0);
    for (const [i, area] of map.areas.entries()) {
      const end = map.areas[i + 1]?.from ?? course.lengthM;
      assert.ok(end - area.from >= 2 * (area.blend ?? 35) && end - area.from <= 1500, `${course.name}: ${area.name}`);
    }
    const spots = map.sights.map(({ at }) => at).sort((a, b) => a - b);
    assert.ok(spots[0] >= 0 && spots[spots.length - 1] < course.lengthM);
    assert.ok(spots.length >= 50, `${course.name} has ${spots.length} sights`);
    for (const [i, spot] of spots.entries()) {
      const gap = (spots[i + 1] ?? spots[0] + course.lengthM) - spot;
      assert.ok(gap <= 260, `${course.name}: nothing new for ${gap} m after ${spot} m`);
    }
  }
});

test('nothing stands on the road or in the way of the camera', () => {
  const point = new T.Vector3();
  for (const { course, at, section } of courses) {
    const blocked = new Map();
    for (let start = 0; start < course.lengthM; start += SECTION) {
      const { group, movers } = finish(section(start));
      const centres = Array.from({ length: SECTION + 81 }, (_, i) => ({ d: start - 40 + i, p: at(start - 40 + i) }));
      for (const [seconds, gap] of [[0, 200], [7, 60], [19, 0]]) {
        for (const { object, update } of movers) update(object, seconds, gap);
        group.updateMatrixWorld(true);
        group.traverse((mesh) => {
          if (!mesh.isMesh || !mesh.castShadow || mesh.geometry.attributes.position.count > 3e6) return;
          const { position } = mesh.geometry.attributes;
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
            // Road points are a metre apart and advance towards -Z.
            let near = centres[0], best = Infinity;
            for (const c of centres) {
              const gapSq = (c.p.x - point.x) ** 2 + (c.p.z - point.z) ** 2;
              if (gapSq < best) { best = gapSq; near = c; }
            }
            const up = point.y - near.p.y;
            if (best < 2.9 ** 2 && up > 0.1 && up < 6.5) blocked.set(Math.round(near.d / 5) * 5, `${Math.sqrt(best).toFixed(1)} m out, ${up.toFixed(1)} m up`);
          }
        });
      }
    }
    assert.deepEqual([...blocked], [], course.name);
  }
});

test('rides started on the original routes get scenery too', () => {
  for (const id of Object.keys(COURSES)) {
    const course = courseForRide({ id });
    const at = roadPath(course);
    const { group } = finish(countryside(course, courseMap(course), at, water(course))(0));
    assert.ok(group.children.length >= 2);
    assert.equal(lakeLevel(course), course.minElevationM - 2.5);
  }
});
