import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const offsets = [0, 12, 23, 38, 50];
// One list per letter: the outline, then its holes.
const glyphs = [
  [[0,10, 11,10, 11,7, 7.3,7, 7.3,0, 3.7,0, 3.7,7, 0,7]],
  [[0,10, 10,10, 10,7.4, 3.5,7.4, 3.5,6.3, 9,6.3, 9,3.7, 3.5,3.7, 3.5,2.6, 10,2.6, 10,0, 0,0]],
  [[0,0, 0,10, 4.5,10, 7,5.8, 9.5,10, 14,10, 14,0, 10.5,0, 10.5,5.2, 8,1, 6,1, 3.5,5.2, 3.5,0]],
  [[0,0, 0,10, 9.5,10, 11,8.5, 11,4.5, 9.5,3, 3.6,3, 3.6,0], [3.6,7.4, 7.5,7.4, 7.5,5.6, 3.6,5.6]],
  [[0,1.6, 0,8.4, 1.6,10, 10.4,10, 12,8.4, 12,1.6, 10.4,0, 1.6,0], [3.6,7, 8.4,7, 8.4,3, 3.6,3]],
];

function path(coords: number[]): THREE.Vector2[] {
  return Array.from({ length: coords.length / 2 }, (_, i) => new THREE.Vector2(coords[i * 2], coords[i * 2 + 1]));
}

/** TEMPO in flat block letters: 62 units wide with a ten-unit cap height. */
export function wordmark(): THREE.BufferGeometry {
  const letters = glyphs.map(([outline, ...holes], i) => {
    const shape = new THREE.Shape(path(outline));
    shape.holes = holes.map((hole) => new THREE.Path(path(hole)));
    return new THREE.ShapeGeometry(shape).translate(offsets[i], 0, 0);
  });
  const merged = mergeGeometries(letters);
  for (const letter of letters) letter.dispose();
  return merged;
}
