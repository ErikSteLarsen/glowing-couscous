import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { frontWheels, rearWheels } from '../lib/ride/rider-look.ts';
import { loadRider, points, testBodies } from './rider-clearance.mjs';

const { createCyclist } = await loadRider();

function checkRim(wheel, type) {
  const rim = wheel.children[0];
  const { position } = rim.geometry.attributes;
  let inner = Infinity;
  for (let i = 0; i < position.count; i++) {
    inner = Math.min(inner, Math.hypot(position.getY(i), position.getZ(i)));
  }
  // Measure the opening, independent of spokes, tyre, lettering and hub.
  const expected = { standard: 0.294, deep: 0.238, disc: 0.016 };
  assert.ok(Math.abs(inner - expected[type]) < 0.001, `${type} inner radius ${inner}`);
}

testBodies('builds and rolls every wheel combination, including the preview disc', (look) => {
  for (const { id: frontWheel } of frontWheels) {
    for (const { id: rearWheel } of rearWheels) {
      const { frame, group, update } = createCyclist({ ...look, frontWheel, rearWheel });
      const rear = frame.children.find(part => part.position.z === 0.5);
      const [front] = frame.children.find(part => part.isGroup).children;
      checkRim(front, frontWheel);
      checkRim(rear, rearWheel);
      update('hoods', 90, 1, 0.1);
      assert.ok(front.rotation.x < 0 && rear.rotation.x === front.rotation.x);
      group.updateMatrixWorld(true);
      group.traverse(part => {
        if (!part.isMesh) return;
        assert.ok(part.matrixWorld.elements.every(Number.isFinite));
        assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
      });
    }
  }
});

testBodies('both elbows rest on the pads in aero positions', (look) => {
  const { group, update } = createCyclist(look);
  for (const pose of ['drops', 'tuck']) {
    update(pose, 90, 0, 3);
    group.updateMatrixWorld(true);
    for (const forearm of [group.children[7], group.children[12]]) {
      const pad = new Vector3(Math.sign(forearm.position.x) * 0.11, 0.951, -0.338);
      const gap = Math.min(...points(forearm).map(p => p.distanceTo(pad)));
      assert.ok(gap < 0.012, `${pose} elbow gap ${gap}`);
    }
  }
});
