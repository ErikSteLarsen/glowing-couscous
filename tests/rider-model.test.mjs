import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Triangle, Vector3 } from 'three';
import { defaultLook, frontWheels, hairstyles, rearWheels } from '../lib/ride/rider-look.ts';
import { gap, loadRider, points, testBodies } from './rider-clearance.mjs';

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

testBodies('builds and rolls every wheel combination', (look) => {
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

test('every hairstyle stays behind the neck in every position, and only the female rider has one', () => {
  const count = ({ group }) => { let n = 0; group.traverse(part => { n += Number(!!part.isMesh); }); return n; };
  const [male, ...rest] = hairstyles.map(({ id }) => count(createCyclist({ ...defaultLook, hair: id })));
  assert.ok(rest.every(n => n === male));
  for (const { id: hair } of hairstyles) {
    const { group, update } = createCyclist({ ...defaultLook, body: 'female', hair });
    const [, body, head] = group.children;
    const tail = body.children.at(-1);
    for (const pose of ['hoods', 'tops', 'drops', 'standing', 'sprint', 'tuck']) {
      update(pose, 90, 0, 3);
      group.updateMatrixWorld(true);
      const nape = head.localToWorld(new Vector3(0, -0.06, 0.1));
      const gap = Math.min(...points(tail).map(p => p.distanceTo(nape)));
      assert.ok(gap < 0.09, `${hair} ${pose} ${gap}`);
      // Straight down the middle of the back, never off to one side.
      const { min, max } = new Box3().setFromPoints(points(tail).map(p => body.worldToLocal(p)));
      assert.ok(Math.abs(min.x + max.x) < 0.02, `${hair} ${pose} leans ${min.x} to ${max.x}`);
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

/** Welds points at the same place, and returns the bend in degrees across every edge two faces share. */
function folds(vertices, index) {
  const edges = new Map(), names = vertices.map((p) => p.toArray().map((v) => v.toFixed(6)).join());
  const face = new Triangle();
  let sharpest = 0;
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i], index[i + 1], index[i + 2]];
    face.set(...corners.map((j) => vertices[j]));
    if (face.getArea() < 1e-8) continue;
    const normal = face.getNormal(new Vector3());
    corners.forEach((a, k) => {
      const key = [names[a], names[corners[(k + 1) % 3]]].sort().join('|');
      const other = edges.get(key);
      if (other) sharpest = Math.max(sharpest, other.angleTo(normal) * 180 / Math.PI);
      else edges.set(key, normal);
    });
  }
  return sharpest;
}

testBodies('the shorts run unbroken from the lower back over the seat into the thigh', (look) => {
  const { group, update } = createCyclist(look);
  const columns = 32, last = 18;
  for (const pose of ['tops', 'hoods', 'drops', 'standing', 'sprint']) {
    update(pose, 90, 0, 3);
    const [body, ...thighs] = [1, 4, 9].map((i) => group.children[i]);
    let before;
    // One turn of the cranks at 90 rpm, in 40 steps.
    for (let step = 0; step <= 40; step++) {
      update(pose, 90, 0, 1 / 60);
      group.updateMatrixWorld(true);
      const now = [];
      for (const thigh of thighs) {
        const { position, normal } = thigh.geometry.attributes;
        const at = (row, i) => new Vector3().fromBufferAttribute(position, row * columns + i % columns).applyMatrix4(thigh.matrixWorld);
        const label = `${pose} step ${step}`;
        // The first ring lies on the trunk, so no gap can open at the waist or the crotch.
        const rim = Array.from({ length: columns }, (_, i) => at(0, i));
        const off = Math.max(...rim.map((p) => Math.abs(gap([p], body))));
        assert.ok(off < 0.003, `${label} seam ${off} m`);
        // Over the seat and the outside of the hip, neighbouring faces and normals turn gently.
        const vertices = [], index = [];
        for (let row = 0; row <= last + 4; row++) for (let i = 9; i <= 18; i++) {
          vertices.push(at(row, i));
          const k = vertices.length - 1;
          if (row && i > 9) index.push(k - 11, k - 10, k - 1, k - 10, k, k - 1);
        }
        const bend = folds(vertices, index);
        assert.ok(bend < 25, `${label} crease of ${bend} degrees`);
        for (let row = 1; row <= last + 4; row++) for (let i = 9; i <= 18; i++) {
          const [a, b] = [row - 1, row].map((r) => new Vector3().fromBufferAttribute(normal, r * columns + i));
          assert.ok(a.angleTo(b) < 0.42, `${label} shading breaks at ring ${row}`);
        }
        now.push(...vertices);
      }
      // Nothing pops between frames: the cloth moves no faster than the legs can.
      if (before) now.forEach((p, i) => assert.ok(p.distanceTo(before[i]) < 0.035, `${pose} step ${step} jumps`));
      before = now;
    }
  }
});
