import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { release } from './release.ts';

/** Parts that turn or steer on their own, so they stay separate meshes. */
const PIVOTS = new Set(['fork', 'front-wheel', 'rear-wheel']);

const SAME = new T.Matrix4();

/** One rigid piece of a mesh in the frame of its pivot, ready to merge: place, colour and normal only. */
function piece(mesh: T.Mesh, matrix: T.Matrix4) {
  const source = mesh.geometry, position = source.getAttribute('position');
  const colors = source.getAttribute('color');
  let color: Float32Array;
  if (colors?.itemSize === 3) color = (colors.array as Float32Array).slice();
  else {
    const tint = (mesh.material as T.MeshLambertMaterial).color;
    color = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      if (colors) {
        color[i * 3] = colors.getX(i);
        color[i * 3 + 1] = colors.getY(i);
        color[i * 3 + 2] = colors.getZ(i);
      } else tint.toArray(color, i * 3);
    }
  }
  let index = source.index?.clone();
  if (!index) {
    const order = new Uint32Array(position.count);
    for (let i = 0; i < order.length; i++) order[i] = i;
    index = new T.BufferAttribute(order, 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', position.clone());
  geometry.setAttribute('normal', source.getAttribute('normal').clone());
  geometry.setAttribute('color', new T.BufferAttribute(color, 3));
  geometry.setIndex(index);
  if (!matrix.equals(SAME)) geometry.applyMatrix4(matrix);
  return geometry;
}

/** Merges everything rigid below each pivot into one draw call. */
function weld(root: T.Object3D, material: T.Material): T.Object3D {
  const pieces: T.BufferGeometry[] = [], pivots: T.Object3D[] = [];
  function gather(node: T.Object3D, matrix: T.Matrix4) {
    if (node instanceof T.Mesh) {
      pieces.push(piece(node, matrix));
      node.geometry.dispose();
      for (const old of Array.isArray(node.material) ? node.material : [node.material]) old.dispose();
    }
    for (const child of node.children) {
      child.updateMatrix();
      const at = matrix.clone().multiply(child.matrix);
      if (PIVOTS.has(child.name)) {
        const pivot = weld(child, material);
        at.decompose(pivot.position, pivot.quaternion, pivot.scale);
        pivots.push(pivot);
      } else gather(child, at);
    }
  }
  gather(root, new T.Matrix4());
  let merged: T.Object3D = new T.Group();
  if (pieces.length) {
    const geometry = mergeGeometries(pieces);
    for (const each of pieces) each.dispose();
    geometry.userData.shared = true;
    merged = new T.Mesh(geometry, material);
  }
  merged.name = root.name;
  merged.position.copy(root.position);
  merged.quaternion.copy(root.quaternion);
  merged.scale.copy(root.scale);
  if (pivots.length) merged.add(...pivots);
  return merged;
}

/**
 * The rigid parts of the other riders' bikes and bodies, built once per look and shared. A part is freed
 * when the last rider using it goes.
 */
export function riderStock() {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.userData.shared = true;
  const shelf = new Map<string, { part: T.Object3D; users: number }>();
  const free = (part: T.Object3D) => part.traverse((each) => { if (each instanceof T.Mesh) each.geometry.dispose(); });
  return {
    /** What every borrowed rider is drawn with. */
    material,
    /** One rider's hold on the stock. */
    borrower() {
      const held: string[] = [];
      return {
        material,
        /** A copy of the part that shares its geometry; `make` builds it the first time, a step at a time. */
        *borrow(key: string, make: () => T.Object3D | Generator<void, T.Object3D>): Generator<void, T.Object3D> {
          let entry = shelf.get(key);
          if (!entry) {
            const work = make();
            const made = work instanceof T.Object3D ? work : yield* work;
            yield;
            // Another rider may have built the same part while this one was at it: theirs is the one in use.
            entry = shelf.get(key);
            if (entry) release(made);
            else shelf.set(key, entry = { part: weld(made, material), users: 0 });
          }
          // Held before the next pause, so nobody else can free it in the meantime.
          entry.users++;
          held.push(key);
          yield;
          return entry.part.clone(true);
        },
        giveBack() {
          for (const key of held.splice(0)) {
            const entry = shelf.get(key);
            if (entry && --entry.users === 0) {
              free(entry.part);
              shelf.delete(key);
            }
          }
        },
      };
    },
    get size() { return shelf.size; },
    dispose() {
      for (const { part } of shelf.values()) free(part);
      shelf.clear();
      material.dispose();
    },
  };
}
export type RiderBorrower = ReturnType<ReturnType<typeof riderStock>['borrower']>;
