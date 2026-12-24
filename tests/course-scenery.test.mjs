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
      export { courseLook } from '@/components/ride/entertainment/course/looks';
      export { morning, nordicEvening, sunset } from '@/components/ride/entertainment/course/mood';
      export { lakeside } from '@/components/ride/entertainment/course/lakeside';
      export { riverside } from '@/components/ride/entertainment/course/riverside';
      export { world } from '@/components/ride/entertainment/course/world';
      export { lakeLevel, water } from '@/components/ride/entertainment/course/water';
      export { COURSES, courseForRide, elevationAt } from '@/lib/ride/virtual-course';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'cjs', platform: 'node', alias: { '@': path.resolve('.') }, external: ['three'],
});
const bundle = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), bundle, bundle.exports);
const { countryside, finish, roadPath, SECTION, courseLand, courseLook, lakeLevel, water, COURSES, courseForRide, elevationAt } = bundle.exports;
const { morning, nordicEvening, sunset, lakeside, riverside, world } = bundle.exports;

// Signs draw their label on a canvas.
const context = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

// Drammen is built from a map instead of sections; see real-routes.test.mjs.
const courses = Object.values(COURSES).filter(({ road }) => !road).map((course) => {
  const at = roadPath(course), { map } = courseLook(course.id);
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

test('the shallows lie on the water', () => {
  for (const { course, land, section } of courses) {
    let strips = 0;
    for (let start = 0; start < course.lengthM; start += SECTION) {
      const { group } = finish(section(start));
      group.updateMatrixWorld(true);
      group.traverse((mesh) => {
        if (!mesh.material?.uniforms?.glitter) return;
        strips++;
        const { min, max } = new T.Box3().setFromObject(mesh);
        assert.ok(Math.abs(min.y - land.level) < 0.01 && Math.abs(max.y - land.level) < 0.01, `${course.name} at ${start} m: ${min.y} to ${max.y}`);
      });
    }
    assert.ok(strips > 0, `${course.name} has no shallows`);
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

test('both sides have dry land beside the road except on bridges, and water in stretches', () => {
  for (const { course, land } of courses) {
    const wet = { left: 0, right: 0 };
    let rows = 0;
    for (let d = 0; d < course.lengthM; d += 10, rows++) {
      const dry = land.level - elevationAt(d, course);
      for (const [name, side] of [['left', -1], ['right', 1]]) {
        if (land.bridged(d)) assert.ok(land.rise(d, side * 5) < dry - 1, `${course.name}: the bridge at ${d} m stands on land`);
        else assert.ok(land.rise(d, side * 5) > dry, `${course.name}: water beside the road at ${d} m`);
        if ([16, 27, 45, 75, 100].some((x) => land.rise(d, side * x) < dry)) wet[name]++;
      }
      assert.ok(land.rise(d, -8) <= 0.35, `${course.name}: the bank hides a stopped rider at ${d} m`);
    }
    assert.ok(wet.left + wet.right > rows * 0.15, `${course.name} keeps its water`);
    for (const share of [wet.left / rows, wet.right / rows]) assert.ok(share < 0.85, `${course.name}: one side is nearly all water`);
  }
});

test('things stand on the ground as it is drawn', () => {
  // The ground is straight between its stations, so a point halfway must lie halfway.
  for (const { course, land } of courses)
    for (let d = 0; d < course.lengthM; d += 130)
      for (const side of [-1, 1])
        for (const [near, far] of [[6.5, 9], [27, 35], [100, 140]]) {
          const middle = land.rise(d, (side * (near + far)) / 2), ends = (land.rise(d, side * near) + land.rise(d, side * far)) / 2;
          assert.ok(Math.abs(middle - ends) < 1e-6, `${course.name} at ${d} m`);
        }
});

test('the bank comes up to the deck where a bridge lands', () => {
  let ends = 0;
  for (const { course, map, land } of courses)
    for (const { landings } of map.areas) for (const end of landings ?? [])
      for (const x of [-9, -5, 5, 9]) {
        ends++;
        assert.ok(Math.abs(land.rise(end, x) + 0.18) < 0.1, `${course.name}: the bank is ${land.rise(end, x).toFixed(2)} m from the road at ${end} m`);
      }
  assert.equal(ends, 24);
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

test('nothing stands on the road or hangs low over it', () => {
  const matrix = new T.Matrix4();
  for (const { course, at, section } of courses) {
    const blocked = new Map();
    for (let start = 0; start < course.lengthM; start += SECTION) {
      const { group, movers } = finish(section(start));
      const centres = Array.from({ length: SECTION + 201 }, (_, i) => ({ d: start - 100 + i, p: at(start - 100 + i) }));
      const meshes = [];
      group.traverse((mesh) => { if (mesh.isMesh && !mesh.receiveShadow && mesh.geometry.attributes.color) meshes.push(mesh); });
      for (const [moment, [seconds, gap]] of [[0, 200], [7, 60], [19, 10], [31, -5]].entries()) {
        for (const { object, update } of movers) update(object, seconds, gap);
        group.updateMatrixWorld(true);
        for (const mesh of meshes) {
          // Only moving things change between the moments.
          if (moment && mesh.parent === group) continue;
          const { array } = mesh.geometry.attributes.position;
          const m = matrix.copy(mesh.matrixWorld).elements;
          for (let i = 0; i < array.length; i += 3) {
            const [u, v, w] = [array[i], array[i + 1], array[i + 2]];
            const x = m[0] * u + m[4] * v + m[8] * w + m[12], y = m[1] * u + m[5] * v + m[9] * w + m[13], z = m[2] * u + m[6] * v + m[10] * w + m[14];
            // The road always advances towards -Z, so only a few of its points can be close.
            let low = 0, high = centres.length - 1;
            while (low < high) {
              const middle = (low + high) >> 1;
              if (centres[middle].p.z > z + 3) low = middle + 1;
              else high = middle;
            }
            for (; low < centres.length && centres[low].p.z > z - 3; low++) {
              const { d, p } = centres[low], out = Math.hypot(p.x - x, p.z - z), up = y - p.y;
              if (out < 2.9 && up > 0.1 && up < 6.5) blocked.set(Math.round(d / 5) * 5, `${out.toFixed(1)} m from the centre, ${up.toFixed(1)} m up`);
            }
          }
        }
      }
    }
    assert.deepEqual([...blocked], [], course.name);
  }
});

test('rides started on the original routes get scenery too', () => {
  for (const { id, road } of Object.values(COURSES)) {
    if (road) continue;
    const course = courseForRide({ id });
    const at = roadPath(course);
    const { group } = finish(countryside(course, courseLook(id).map, at, water(course))(0));
    assert.ok(group.children.length >= 2);
    assert.equal(lakeLevel(course), course.minElevationM - 2.5);
  }
});

test('each course keeps its own mood and map, on the original routes too', () => {
  const looks = { lakeside: [sunset, lakeside], riverside: [morning, riverside], world: [sunset, world] };
  const real = Object.keys(COURSES).filter((id) => !(id in looks));
  assert.ok(real.includes('drammen'));
  for (const id of Object.keys(COURSES))
    for (const revision of [undefined, 2]) assert.equal(courseForRide({ id, revision }).id, id);
  for (const [id, [mood, map]] of Object.entries(looks)) {
    assert.equal(courseLook(id).mood, mood, id);
    assert.equal(courseLook(id).map, map, id);
  }
  for (const id of real) {
    assert.equal(courseLook(id).mood, nordicEvening, id);
    assert.deepEqual(courseLook(id).map, { areas: [], sights: [] }, id);
  }
});
