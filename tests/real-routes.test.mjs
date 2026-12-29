import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `export { cityData, tileOf } from '@/components/ride/entertainment/course/town-data';
      export { house } from '@/components/ride/entertainment/course/town-houses';
      export { landmarksFor } from '@/components/ride/entertainment/course/town-landmarks';
      export { plainRiddenBridges } from '@/components/ride/entertainment/course/town-bridge';
      export { REAL_ROUTES } from '@/lib/ride/real-routes';
      export { layer, shapes } from '@/components/ride/entertainment/course/kit';
      export { standing } from '@/components/ride/entertainment/course/town-things';
      export { roadPath } from '@/components/ride/entertainment/course/terrain';
      export { courseCamera } from '@/lib/ride/course-camera';
      export { COURSES } from '@/lib/ride/virtual-course';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'cjs', platform: 'node', alias: { '@': path.resolve('.') }, external: ['three'],
});
const bundle = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), bundle, bundle.exports);
const { cityData, tileOf, house, landmarksFor, plainRiddenBridges, REAL_ROUTES, layer, shapes, standing, roadPath, courseCamera, COURSES } = bundle.exports;

// MAP_RIDE=<id> tests one ride, while it is being made.
const ids = Object.keys(REAL_ROUTES).filter((id) => !process.env.MAP_RIDE || id === process.env.MAP_RIDE);
assert.ok(ids.length, `there is no ride called ${process.env.MAP_RIDE}`);

for (const id of ids) describe(id, async () => {
const course = COURSES[id], at = roadPath(course);
const text = readFileSync(`public/courses/${id}.json`, 'utf8'), file = JSON.parse(text);
const city = cityData(file, course, at);
const known = await landmarksFor(REAL_ROUTES[id].origin, course.lengthM / 2, city.bridges.flatMap(([, , ...numbers]) => numbers), id);
const landmarks = [...known.landmarks, ...(id === 'drammen' ? [] : plainRiddenBridges(city, course.lengthM))];
const replaced = new Set(landmarks.flatMap(({ replaces = [] }) => replaces));
const everyTile = [];
const reach = Math.ceil(course.lengthM / 2 + 1500);
for (let i = tileOf(-reach); i <= tileOf(reach); i++) for (let j = tileOf(-reach); j <= tileOf(reach); j++) everyTile.push([i, j]);
const km = course.lengthM / 1000;

test('the ride is a closed loop that ends where the next lap begins', () => {
  if (id === 'drammen') assert.ok(Math.abs(course.lengthM - 20_000) < 100);
  assert.ok(course.lengthM > 2000 && course.lengthM < 100_000);
  for (const d of [0, 7, course.lengthM / 2]) assert.ok(at(d).distanceTo(at(d + course.lengthM)) < 1e-6);
  assert.ok(at(course.lengthM - 0.5).distanceTo(at(0.5)) < 1.1);
  for (let d = 0; d < course.lengthM; d += 5) assert.ok(Math.abs(Math.hypot(at(d + 1).x - at(d).x, at(d + 1).z - at(d).z) - 1) < 0.02);
});

test('the road the app builds is the one the map was made around', () => {
  // Drammen is older than these marks.
  if (id !== 'drammen') assert.ok(file.marks?.length > 8);
  for (let n = 0; n < (file.marks ?? []).length; n += 2) {
    const p = at(n * 125), off = Math.hypot(p.x - file.marks[n] / 100, p.z - file.marks[n + 1] / 100);
    assert.ok(off < 0.15, `${off.toFixed(2)} m apart at ${n * 125} m`);
  }
});

test('the ground never covers the road', () => {
  for (let d = 0; d < course.lengthM; d += 7) {
    if (city.bridged(d) || city.sunken(d)) continue;
    for (const side of [-3, 0, 3]) {
      const p = at(d, side);
      const cover = city.height(p.x, p.z) - p.y;
      assert.ok(cover < -0.02, `${cover.toFixed(2)} m at ${d} m, ${side} m to the side`);
    }
  }
  // It is drawn in flat triangles, which can cut in where the height itself does not. Look every metre, out to both
  // edges; a few places still show a corner of a triangle there, up to 10 cm.
  for (let d = 0; d < course.lengthM; d++) {
    if (city.bridged(d) || city.sunken(d)) continue;
    for (const side of [-city.half(d), 0, city.half(d)]) {
      const p = at(d, side);
      const cover = city.drawnHeight(p.x, p.z) - p.y;
      assert.ok(cover < 0.12, `drawn ground ${cover.toFixed(2)} m over the road at ${d} m, ${side.toFixed(1)} m to the side`);
    }
  }
});

/** How far a point is from the ridden road, and the road's height there. */
const beside = (x, z) => city.nearestRoad(x, z);

test('houses and trees leave the road and the camera clear', () => {
  let houses = 0, trees = 0;
  for (const tile of everyTile) {
    for (const { id, outline } of city.buildings(...tile)) {
      houses++;
      if (replaced.has(Math.abs(id))) continue;
      for (let n = 0; n < outline.length; n += 2) {
        const m = (n + 2) % outline.length;
        for (const t of [0, 0.25, 0.5, 0.75]) {
          const away = beside(outline[n] + (outline[m] - outline[n]) * t, outline[n + 1] + (outline[m + 1] - outline[n + 1]) * t)?.away ?? 99;
          assert.ok(away > 3.9, `building ${id} is ${away.toFixed(1)} m from the road`);
        }
      }
    }
    for (const { x, z } of city.trees(...tile)) {
      trees++;
      assert.ok((beside(x, z)?.away ?? 99) > 4.3);
    }
  }
  if (id === 'drammen') assert.ok(houses > 14_000 && trees > 20_000, `${houses} houses, ${trees} trees`);
  assert.ok(houses > 20 * km && trees > 100 * km, `${houses} houses, ${trees} trees`);
});

test('the camera never passes through the crown of a tree', () => {
  if (id === 'drammen') return;
  const grown = new Map(), key = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  for (const tile of everyTile) for (const tree of city.trees(...tile))
    if (beside(tree.x, tree.z)?.away < 14) grown.set(key(tree.x, tree.z), [...(grown.get(key(tree.x, tree.z)) ?? []), tree]);
  const camera = courseCamera(course), speedMps = 9;
  for (let d = 0; d < course.lengthM; d += 1) {
    const { yaw, back } = camera({ distanceM: d, speedMps }, 1 / speedMps, false), p = at(d);
    const x = p.x - Math.sin(yaw) * back, y = p.y + 3.65, z = p.z + Math.cos(yaw) * back;
    for (const i of [-10, 0, 10]) for (const j of [-10, 0, 10]) for (const tree of grown.get(key(x + i, z + j)) ?? []) {
      const up = y - city.height(tree.x, tree.z);
      assert.ok(Math.hypot(tree.x - x, tree.z - z) > Math.min(4.2, tree.h * 0.3) || up < tree.h * 0.18 || up > tree.h, `a tree of ${tree.h} m hides the rider at ${d} m`);
    }
  }
});

test('landmarks and bridges stay out of the way of rider and camera', () => {
  const objects = landmarks.map((landmark) => {
    const solid = layer();
    landmark.build(shapes(solid, solid).kit, standing(landmark.at[0], landmark.base, landmark.at[1]));
    return [landmark.name, solid.vertices];
  });
  for (const [name, vertices] of objects) {
    assert.ok(vertices.length > 0 && vertices.length / 9 < 14_000, `${name}: ${vertices.length / 9} triangles`);
    assert.ok(vertices.every(Number.isFinite), name);
    // Walk along every edge, because a big face can cross the road between its corners.
    for (let i = 0; i < vertices.length; i += 9)
      for (let e = 0; e < 3; e++) {
        const a = i + e * 3, b = i + ((e + 1) % 3) * 3;
        const length = Math.hypot(vertices[a] - vertices[b], vertices[a + 2] - vertices[b + 2]), parts = Math.min(60, Math.ceil(length / 2));
        for (let t = 0; t <= parts; t++) {
          const p = [0, 1, 2].map((n) => vertices[a + n] + ((vertices[b + n] - vertices[a + n]) * t) / (parts || 1));
          const road = beside(p[0], p[2]);
          if (!road || road.away > 3.2) continue;
          const up = p[1] - road.y;
          assert.ok(up < 0.03 || up > 4.25, `${name} stands ${up.toFixed(1)} m above the road at ${road.metre} m, ${road.away.toFixed(1)} m from its middle`);
        }
      }
  }
});

test('a bridge over the ridden road ends in its bank, not in the air', () => {
  const decks = everyTile.flatMap(([i, j]) => city.decks(i, j)).filter(({ id }) => !replaced.has(id));
  const ends = decks.flatMap(({ id, line, height }) => [
    { id, x: line[0], z: line[1], bx: line[2], bz: line[3], y: height[0] },
    { id, x: line.at(-2), z: line.at(-1), bx: line.at(-4), bz: line.at(-3), y: height.at(-1) },
  ]);
  for (const a of ends) {
    const road = beside(a.x, a.z);
    if (!road || road.away > 16 || a.y - road.y < 3.5) continue;
    if (ends.some((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 1)) continue;
    const long = Math.hypot(a.x - a.bx, a.z - a.bz), land = city.height(a.x + ((a.x - a.bx) / long) * 2, a.z + ((a.z - a.bz) / long) * 2);
    assert.ok(a.y - land < 1.5, `bridge ${a.id} ends ${(a.y - land).toFixed(1)} m above the land at ${road.metre} m`);
  }
});

test('no bridge lies across the ridden road, and none climbs like a wall', () => {
  if (id === 'drammen') return;
  for (const [i, j] of everyTile) for (const { id: deck, line, height } of city.decks(i, j)) {
    if (replaced.has(deck)) continue;
    for (let n = 1; n < height.length; n++) {
      const [x, z, a, b] = line.slice(n * 2 - 2, n * 2 + 2), long = Math.hypot(a - x, b - z), parts = Math.ceil(long / 2);
      for (let t = 0; t <= parts; t++) {
        const road = beside(x + ((a - x) * t) / parts, z + ((b - z) * t) / parts);
        if (!road || road.away > 60) continue;
        const up = height[n - 1] + ((height[n] - height[n - 1]) * t) / parts - road.y;
        assert.ok(road.away > 3.4 || Math.abs(up) > 4, `bridge ${deck} lies on the road at ${road.metre} m`);
        assert.ok(Math.abs(height[n] - height[n - 1]) < Math.max(1.3, long), `bridge ${deck} jumps ${Math.abs(height[n] - height[n - 1]).toFixed(1)} m at ${road.metre} m`);
      }
    }
  }
});

test('every building gets walls and a roof, the same ones each time', () => {
  let count = 0;
  for (const [i, j] of everyTile)
    for (const building of city.buildings(i, j)) {
      if (count++ % 40) continue;
      const [a, b] = [0, 1].map(() => {
        const solid = layer();
        house(shapes(solid).kit, city, building, i * 160, j * 160, true);
        return solid.vertices;
      });
      assert.ok(a.length > 0 && a.every(Number.isFinite), `building ${building.id}`);
      assert.deepEqual(a, b);
    }
});

test('bridges that meet share one height, so no ramp ends in the air', () => {
  const ends = [];
  for (const [i, j] of everyTile) for (const { id, line, height } of city.decks(i, j)) {
    if (replaced.has(id)) continue;
    ends.push({ id, x: line[0], z: line[1], y: height[0] }, { id, x: line.at(-2), z: line.at(-1), y: height.at(-1) });
  }
  if (id === 'drammen') assert.ok(ends.length > 100);
  for (const a of ends) for (const b of ends)
    if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 0.5) assert.ok(Math.abs(a.y - b.y) < 0.3, `bridges ${a.id} and ${b.id} meet ${Math.abs(a.y - b.y).toFixed(1)} m apart`);
});

test('streets open into the ridden road, which keeps its edge lines everywhere else', () => {
  let open = 0, sampled = 0;
  for (let metre = 0; metre < course.lengthM; metre += 5) for (const side of [-1, 1]) {
    sampled++;
    const joins = city.joining(metre, side * (city.half(metre) + 0.6));
    if (city.bridged(metre)) assert.equal(joins, undefined, `a street joins the bridge at ${metre} m`);
    if (joins === 'across') open++;
  }
  assert.ok(open > sampled * 0.005 && open < sampled * 0.35, `${open} of ${sampled} places are open`);
});

test('zebras lie across the ridden road, not beside it or on a bridge', () => {
  if (id === 'drammen') assert.ok(city.zebras.length > 20);
  for (const { metre, from, to } of city.zebras) {
    assert.ok(to > from && from >= -city.half(metre) && to <= city.half(metre), `the zebra at ${metre} m`);
    assert.ok(!city.bridged(metre));
  }
});

test('the map file stays light and the road stays rideable', () => {
  assert.ok(text.length < 200_000 * km + 1_000_000, `${(text.length / 1e6).toFixed(1)} MB for ${km.toFixed(1)} km`);
  for (let d = 0; d < course.lengthM; d += 10) {
    const grade = (at(d + 10).y - at(d).y) / 10;
    assert.ok(Math.abs(grade) < 0.2, `${(grade * 100).toFixed(0)} % at ${d} m`);
  }
});
});
