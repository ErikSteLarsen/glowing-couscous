import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Box3, Line3, Mesh, Triangle, Vector3 } from 'three';
import { advanceStop, departureDistance, riding, stopTiming } from '../lib/ride/dismount.ts';

function run(seconds: number, speed = 0, watts = 0, paused = false, state = riding) {
  for (let i = 0; i < seconds * 60; i++) state = advanceStop(state, speed, watts, paused, 1 / 60);
  return state;
}

test('coasting, brief stops and powered starts stay mounted', () => {
  assert.deepEqual(run(10, 3), riding);
  assert.deepEqual(run(10, 0, 1), riding);
  assert.equal(run(1.6).seconds, 0);
  assert.ok(run(2).seconds > 0);
});

test('pause overrides stale telemetry and motion resumes from idle', () => {
  const idle = run(12, 8, 200, true);
  assert.equal(idle.seconds, stopTiming.idle);
  assert.deepEqual(run(8, 1, 0, false, idle), riding);
});

test('power reverses each phase without jumping', () => {
  for (const t of [2.3, 3.5, 4.4, 6, 8, 12]) {
    const before = run(t);
    const after = run(1 / 60, 0, 1, false, before);
    assert.ok(Math.abs(after.seconds - before.seconds) <= 1.25 / 60);
    assert.deepEqual(run(8, 0, 1, false, after), riding);
  }
});

test('only a parked bike takes the forward route and keeps it through a hesitation', () => {
  const partial = run(5);
  assert.equal(run(0.1, 0, 200, false, partial).returning, false);
  const returning = run(2, 0, 200, false, run(12));
  assert.equal(returning.returning, true);
  assert.equal(run(0.3, 0, 0, false, returning).returning, true);
});

test('the return advances from the post and the first downstroke starts before clipping in', () => {
  const road = stopTiming.walk;
  assert.equal(departureDistance(stopTiming.park), 0);
  assert.ok(departureDistance(0.55) > departureDistance(road));
  for (let t = stopTiming.park; t > 0.01; t -= 0.01) {
    const progress = departureDistance(t - 0.01) - departureDistance(t);
    assert.ok(progress >= 0 && progress < 0.02);
  }
});

test('a power drop during the crossing brakes the mount in place and can resume', () => {
  const crossing = run(5.5, 0, 200, false, run(12));
  assert.ok(crossing.seconds > 2 && crossing.seconds < 2.6);
  const stopped = run(0.25, 0, 0, false, crossing);
  assert.ok(stopped.returning && stopped.rate > 0);
  assert.ok(Math.abs(stopped.seconds - crossing.seconds) < 0.15);
  assert.deepEqual(run(4, 0, 200, false, stopped), riding);
});

// Measure vertex-to-face distances in world space, including the moving jersey
// and sleeves. Only use the face normal for points near the surface (open cuffs).
function gap(points: Vector3[], mesh: Mesh) {
  const { index, attributes } = mesh.geometry;
  const faces: Triangle[] = [];
  const box = new Box3();
  const vertex = (i: number) => new Vector3().fromBufferAttribute(attributes.position, index?.getX(i) ?? i)
    .applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < (index?.count ?? attributes.position.count); i += 3) {
    const face = new Triangle(vertex(i), vertex(i + 1), vertex(i + 2));
    box.expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c);
    if (face.getArea() > 1e-8) faces.push(face);
  }
  const nearest = new Vector3(), normal = new Vector3();
  let least = Infinity;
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

function vertices(mesh: Mesh) {
  const position = mesh.geometry.attributes.position;
  const unique = new Map<string, Vector3>();
  for (let i = 0; i < position.count; i++) {
    const p = new Vector3().fromBufferAttribute(position, i);
    unique.set(p.toArray().join(), p.applyMatrix4(mesh.matrixWorld));
  }
  return [...unique.values()];
}

test('both leg swings clear the rider and bicycle at every film frame', async () => {
  // Bundle the renderer's aliases for the native Node test runner.
  const result = await build({
    entryPoints: ['components/ride/entertainment/course/cyclist.ts'],
    bundle: true, write: false, format: 'esm',
  });
  const { createCyclist } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
  const rider = createCyclist();
  const [frame, body, , leftShoe, leftThigh, leftShin, leftArm, leftForearm,
    shoe, thigh, shin, arm, forearm] = rider.group.children as Mesh[];
  const bottle = new Line3(new Vector3(0, 0.968, 0.395), new Vector3(0, 1.02, 0.59));
  for (const returning of [false, true]) {
    let state = returning ? run(12) : riding;
    let frames = 0, crossingFrames = 0;
    const min = { torso: Infinity, arms: Infinity, leg: Infinity, saddle: Infinity, bottle: Infinity, wheel: Infinity };
    for (let i = 0; i < 300; i++) {
      state = advanceStop(state, 0, returning ? 200 : 0, false, 1 / 30);
      rider.update('hoods', 0, 0, 1 / 30, true, state);
      if (state.seconds < 1.2 || state.seconds > stopTiming.walk) continue;
      frames++;
      if (state.seconds >= 2.18 && state.seconds <= 2.38) {
        crossingFrames++;
        const hips = thigh.position.clone().sub(leftThigh.position);
        const shoulders = new Vector3(1, 0, 0).applyQuaternion(body.quaternion);
        assert.ok(Math.atan2(hips.z, hips.x) > 0.45);
        assert.ok(Math.atan2(shoulders.z, shoulders.x) > 0.2);
        const axis = (mesh: Mesh) => new Vector3(0, 1, 0).applyQuaternion(mesh.quaternion);
        const knee = axis(leftThigh).angleTo(axis(leftShin)) * 180 / Math.PI;
        assert.ok(knee > 10 && knee < 15);
      }
      rider.group.updateMatrixWorld(true);
      const points = [...vertices(shin), ...vertices(shoe)];
      // Sample between the widely spaced thigh rings, beyond the hip socket.
      for (let y = 0.16; y <= 0.45; y += 0.02) {
        const radius = y < 0.28 ? 0.094 - (y - 0.118) * 0.09 : 0.08 - (y - 0.28) * 0.16;
        for (let j = 0; j < 16; j++) {
          const a = j * Math.PI / 8;
          points.push(new Vector3((radius - 0.009) * Math.cos(a), y, radius * Math.sin(a)).applyMatrix4(thigh.matrixWorld));
        }
      }
      min.torso = Math.min(min.torso, gap(points, body));
      min.arms = Math.min(min.arms, ...[arm, forearm, leftArm, leftForearm].map(m => gap(points, m)));
      min.leg = Math.min(min.leg, ...[leftThigh, leftShin, leftShoe].map(m => gap(points, m)));
      const inverse = frame.matrixWorld.clone().invert();
      for (const p of [...points, ...vertices(thigh)]) {
        p.applyMatrix4(inverse);
        const z = Math.max(0.2, Math.min(0.37, p.z));
        const width = 0.035 + 0.043 * Math.min(1, (z - 0.2) / 0.09);
        // Include the narrow nose as well as the flared rear pad.
        const nose = Math.hypot(Math.max(0, Math.abs(p.x) - 0.035), p.y - 0.942, Math.max(0, Math.abs(p.z - 0.2) - 0.076)) - 0.019;
        min.saddle = Math.min(min.saddle, nose, Math.hypot(Math.max(0, Math.abs(p.x) - width), p.y - 0.943, p.z - z) - 0.025);
        min.bottle = Math.min(min.bottle, bottle.closestPointToPoint(p, true, new Vector3()).distanceTo(p) - 0.036);
        min.wheel = Math.min(min.wheel, Math.hypot(Math.max(0, Math.abs(p.x) - 0.014),
          Math.max(0, Math.hypot(p.y - 0.334, p.z - 0.5) - 0.334)));
      }
    }
    assert.ok(frames >= 55 && crossingFrames >= 5);
    for (const [part, distance] of Object.entries(min)) {
      assert.ok(distance > (part === 'saddle' ? 0.04 : 0), `${returning ? 'mount' : 'dismount'} ${part} gap ${distance} m`);
    }
  }
});
