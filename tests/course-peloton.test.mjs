// Rides the other cyclists without a renderer and measures where they end up on the road.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `export { peloton, MOST_DRAWN, SOLO_LANE } from '@/components/ride/entertainment/course/peloton';
      export { riderStock } from '@/components/ride/entertainment/course/rider-stock';
      export { roadPath } from '@/components/ride/entertainment/course/terrain';
      export { lakesideLoop } from '@/lib/ride/virtual-course';
      export { defaultLook } from '@/lib/ride/rider-look';
      export { Scene, Mesh, PerspectiveCamera, Vector3, Group, BoxGeometry, MeshLambertMaterial } from 'three';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'cjs', platform: 'node', alias: { '@': path.resolve('.') },
});
const bundle = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), bundle, bundle.exports);
const { peloton, roadPath, lakesideLoop: course, defaultLook, Scene, Mesh, PerspectiveCamera, MOST_DRAWN, SOLO_LANE, riderStock, Vector3, Group, BoxGeometry, MeshLambertMaterial } = bundle.exports;

const other = (id, gapM, speedMps = 8, slot = -1, paused = false) => ({ id, name: `Rider ${id}`, look: defaultLook, atM: 500 + gapM, gapM, speedMps, paused, watts: 180, slot, says: null });
/** The road is straight enough over a few metres to measure along and across it from the centre line. */
const at = roadPath(course);
function place(bike, around) {
  let best = { away: Infinity };
  for (let d = around - 40; d <= around + 100; d += 0.1) {
    const centre = at(d), side = at(d, 1).sub(centre);
    const away = Math.hypot(bike.position.x - centre.x, bike.position.z - centre.z);
    if (away < best.away) best = { away, along: d, across: (bike.position.x - centre.x) * side.x + (bike.position.z - centre.z) * side.z };
  }
  return best;
}
const bikes = (scene) => scene.children.filter((child) => child.type === 'Group' && child.visible);

function ride(others, seconds, each) {
  const scene = new Scene();
  const riders = peloton(scene, course, at);
  const own = { place: 500, lane: SOLO_LANE, speedMps: 8 };
  for (let frame = 0; frame < seconds * 30; frame++) {
    own.place += own.speedMps / 30;
    for (const rider of others) {
      rider.atM += (rider.paused ? 0 : rider.speedMps) / 30;
      rider.gapM = rider.atM - own.place;
    }
    riders.update(others, own, frame * 1000 / 30, 1 / 30);
    each?.(scene, own, frame, riders);
  }
  return { scene, riders, own };
}

test('riders outside the group pass each other and the rider without riding through anyone', () => {
  // Two on the same spot, faster ones coming from behind, a slow one to overtake and one stopped.
  const others = [other(11, 6), other(12, 6), other(13, -9, 10.5), other(14, -9.2, 10.5), other(15, 14, 5.5), other(16, 25, 0, -1, true), other(17, -2.2, 8, 1), other(18, -3.7, 8, 2)];
  let closest = Infinity;
  ride(others, 8, (scene, own, frame) => {
    if (frame < 45) return;
    const spots = [{ along: own.place, across: own.lane }, ...bikes(scene).map((bike) => place(bike, own.place))];
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      const long = Math.abs(spots[i].along - spots[j].along), wide = Math.abs(spots[i].across - spots[j].across);
      // A bike is about 1.7 m long and its rider 0.45 m wide.
      if (long < 1.6) closest = Math.min(closest, wide);
    }
  });
  assert.ok(closest > 0.42, `${closest.toFixed(2)} m between two riders side by side`);
});

test('a group stays on its side of the road', () => {
  const others = Array.from({ length: 9 }, (_, i) => other(20 + i, -2.2 - 1.5 * i, 8, i + 1));
  ride(others, 5, (scene, own, frame) => {
    if (frame !== 149) return;
    const lanes = bikes(scene).map((bike) => place(bike, own.place).across);
    assert.equal(lanes.length, 9);
    for (const lane of lanes) assert.ok(lane > 0.6 && lane < 2.2, `${lane.toFixed(2)} m from the centre`);
  });
});

test('ten are drawn, and the group before nearer strangers', () => {
  const others = [...Array.from({ length: 12 }, (_, i) => other(30 + i, 1 + i)), other(50, 80, 8, 0)];
  const { scene, riders, own } = ride(others, 5);
  const drawn = bikes(scene).map((bike) => place(bike, own.place).along - own.place);
  assert.equal(drawn.length, MOST_DRAWN);
  assert.ok(drawn.some((gap) => gap > 60), 'the leader far ahead is drawn');
  const camera = new PerspectiveCamera(80, 1.6, 0.1, 500);
  camera.position.copy(at(own.place - 12, 1.2, 4));
  camera.lookAt(at(own.place + 10, 1.2, 1));
  camera.updateMatrixWorld();
  const tags = riders.tags(camera, 1440, 900);
  assert.ok(tags.length > 1 && tags.length <= 5);
  assert.equal(tags[0].id, 50);
  for (const [i, a] of tags.entries()) for (const b of tags.slice(i + 1)) assert.ok(Math.abs(a.y - b.y) >= 20 || Math.abs(a.x - b.x) > 30);
});

test('one rider is built a piece at a time and nothing is left behind', () => {
  const others = [other(1, 3)];
  const scene = new Scene();
  const riders = peloton(scene, course, at);
  const own = { place: 500, lane: SOLO_LANE, speedMps: 8 };
  let frames = 0;
  while (!bikes(scene).length && frames < 100) {
    riders.update(others, own, 0, 1 / 30);
    frames++;
  }
  assert.ok(frames > 4 && frames < 40, `built over ${frames} frames`);
  const geometries = new Set();
  scene.traverse((each) => { if (each instanceof Mesh) geometries.add(each.geometry); });
  let freed = 0;
  for (const geometry of geometries) geometry.addEventListener('dispose', () => freed++);
  riders.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(freed, geometries.size);
});

test('names cover nobody, the rider\'s own head and body included', () => {
  const own = { place: 500, lane: SOLO_LANE, speedMps: 8 };
  const others = [-2.5, -0.6, 1.3, 3.2].map((gap, i) => other(60 + i, gap > 0 ? -gap - 0.5 : -gap, 8, i));
  const { scene, riders, own: end } = ride(others, 5);
  const me = new Group();
  me.position.copy(at(end.place, end.lane));
  me.lookAt(at(end.place - 1, end.lane));
  scene.add(me);
  const camera = new PerspectiveCamera(41.5, 1.6, 0.1, 500);
  camera.position.copy(at(end.place - 10, own.lane, 4));
  camera.lookAt(at(end.place + 2.5, own.lane, 1.6));
  camera.updateMatrixWorld();
  const tags = riders.tags(camera, 1440, 900, me);
  assert.ok(tags.length >= 3, `${tags.length} names`);
  scene.updateMatrixWorld();
  const points = [me, ...bikes(scene).filter((bike) => bike !== me)].flatMap((bike) => [1.1, 1.4, 1.65].map((y) => {
    const { x, y: up } = new Vector3(0, y, 0).applyMatrix4(bike.matrixWorld).project(camera);
    return { x: (x + 1) * 720, y: (1 - up) * 450 };
  }));
  for (const tag of tags) for (const point of points) {
    const half = tag.name.length * 3.3 + 8;
    assert.ok(Math.abs(point.x - tag.x) >= half || point.y > tag.y || point.y < tag.y - 19, `${tag.name} covers a rider`);
  }
  riders.dispose();
});

test('someone talking is tagged first, and their bubble covers no other name', () => {
  const others = [other(70, 4), other(71, 7), other(72, 11), other(73, 16), other(74, 22), other(75, 40)];
  others[5].says = 'Anyone up for a steady lap together after this one?';
  const { riders, own } = ride(others, 5);
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 500);
  camera.position.copy(at(own.place - 12, own.lane, 4));
  camera.lookAt(at(own.place + 10, own.lane, 1));
  camera.updateMatrixWorld();
  const tags = riders.tags(camera, 1440, 900);
  assert.equal(tags[0].id, 75);
  assert.equal(tags[0].says, others[5].says);
  for (const tag of tags.slice(1)) {
    assert.equal(tag.says, null);
    assert.ok(tag.y <= tags[0].y - tags[0].h || tag.y - tag.h >= tags[0].y || Math.abs(tag.x - tags[0].x) >= tag.half + tags[0].half);
  }
  others[5].says = null;
  riders.update(others, own, 5000, 0);
  assert.ok(riders.tags(camera, 1440, 900).every((tag) => tag.says === null && tag.h === 21));
  riders.dispose();
});

test('two riders building the same part at once share one, and nothing is left or freed early', () => {
  const stock = riderStock();
  const made = [];
  function* make() {
    const geometry = new BoxGeometry();
    const part = new Mesh(geometry, new MeshLambertMaterial());
    geometry.disposed = 0;
    geometry.addEventListener('dispose', () => geometry.disposed++);
    made.push(geometry);
    yield;
    return new Group().add(part);
  }
  const finish = (work) => {
    let step = work.next();
    while (!step.done) step = work.next();
    return step.value;
  };
  const first = stock.borrower(), second = stock.borrower();
  const one = first.borrow('part', make), two = second.borrow('part', make);
  one.next();
  two.next();
  const a = finish(one), b = finish(two);
  assert.equal(made.length, 2);
  assert.ok(made.every((geometry) => geometry.disposed === 1), 'what was built is welded or thrown away');
  assert.equal(a.geometry, b.geometry);
  assert.equal(stock.size, 1);
  let freed = 0;
  a.geometry.addEventListener('dispose', () => freed++);
  first.giveBack();
  assert.equal(freed, 0, 'still drawn by the second');
  // Someone who joins and is held up keeps the part while the others leave.
  const third = stock.borrower(), late = third.borrow('part', make);
  late.next();
  second.giveBack();
  assert.equal(freed, 0);
  assert.equal(finish(late).geometry, a.geometry);
  third.giveBack();
  assert.equal(freed, 1);
  assert.equal(stock.size, 0);
  stock.dispose();
});
