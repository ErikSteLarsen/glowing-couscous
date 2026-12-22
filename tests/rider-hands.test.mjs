import assert from 'node:assert/strict';
import { Line3, Vector3 } from 'three';
import { gap, loadRider, play, points, testBodies } from './rider-clearance.mjs';

const rider = await loadRider();

testBodies('exposed fingers wrap outside the bar in each riding position', (look) => {
  const { group, update } = rider.createCyclist(look);
  const tubes = [
    // Bar, extension support, extension, hood, lever and lower bend in millimetres.
    [[0, 900, -425], [200, 900, -425], 16],
    [[110, 900, -425], [52, 963, -585], 12],
    [[52, 963, -585], [52, 1044, -640], 15],
    [[200, 887, -506], [200, 944, -542], 22],
    [[200, 913, -548], [200, 800, -552], 9],
    [[200, 840, -525], [200, 786, -479], 17],
    [[200, 786, -479], [200, 770, -385], 17],
  ].map(([a, b, radius]) => ({ line: new Line3(new Vector3(...a), new Vector3(...b)), radius }));
  const vertex = new Vector3(), near = new Vector3();
  for (const pose of ['tops', 'climbing', 'hoods', 'standing', 'drops', 'sprint', 'tuck']) {
    update(pose, 80, 0, 3);
    group.updateMatrixWorld(true);
    for (const hand of group.children.slice(-2)) {
      const { position, color } = hand.geometry.attributes;
      let nearest = Infinity;
      for (let i = 0; i < position.count; i++) {
        if (color.getX(i) < 0.1) continue; // Skip the dark glove.
        vertex.fromBufferAttribute(position, i).applyMatrix4(hand.matrixWorld).multiplyScalar(1000);
        vertex.x = Math.abs(vertex.x);
        for (const { line, radius } of tubes) {
          nearest = Math.min(nearest, line.closestPointToPoint(vertex, true, near).distanceTo(vertex) - radius);
        }
      }
      assert.ok(nearest > 0 && nearest < 10, `${pose} finger clearance ${nearest} mm`);
    }
  }
});

testBodies('the hands clear the shorts and thighs through parking, waiting and pickup', (look) => {
  let least = Infinity;
  play(rider, ({ parts, state }) => {
    if (state.seconds < rider.stopTiming.park) return;
    for (const hand of parts.frame.parent.children.slice(-2)) {
      const vertices = points(hand);
      for (const part of [parts.body, parts.thighL, parts.thighR]) least = gap(vertices, part, least);
    }
  }, { look });
  assert.ok(Number.isFinite(least) && least > 0, `hand clearance ${least} m`);
});
