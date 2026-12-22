import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A plait behind the right ear, draped over the shoulder blade in torso space. */
export function braid(body: THREE.Mesh, head: THREE.Mesh) {
  const path = new THREE.CatmullRomCurve3([
    [56, 656, 20], [80, 604, 53], [93, 553, 90], [95, 487, 136],
    [85, 429, 158], [73, 388, 166], [52, 335, 170],
  ].map(p => new THREE.Vector3(...p)), false, 'catmullrom');
  const parts: THREE.BufferGeometry[] = [];
  function strand(phase: number, color: number, tie = false) {
    const points = [];
    const steps = tie ? 3 : 64;
    for (let i = 0; i <= steps; i++) {
      const t = tie ? 0.794 + 0.016 * i / steps : i / steps;
      const p = path.getPoint(t);
      const turn = 8 * Math.PI * t + phase;
      const spread = 1 - THREE.MathUtils.smoothstep(t, 0.71, 0.8);
      p.x += 10 * spread * Math.sin(turn);
      p.z += 6 * spread * Math.sin(2 * turn);
      points.push(p);
    }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, tie ? 13 : 11, 9);
    const position = tube.getAttribute('position');
    const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < position.count; i++) {
      const tip = THREE.MathUtils.smoothstep(384 - position.getY(i), 0, 51);
      if (!tie && tip) {
        const p = path.getPoint(Math.floor(i / 10) / 64);
        position.setX(i, THREE.MathUtils.lerp(position.getX(i), p.x + 8 * Math.sin(phase), tip));
        position.setZ(i, THREE.MathUtils.lerp(position.getZ(i), p.z + 4 * Math.cos(phase), tip));
      }
      colors.setXYZ(i, tint.r, tint.g, tint.b);
    }
    parts.push(tube.setAttribute('color', colors));
  }
  strand(0, 0x583527);
  strand(2 * Math.PI / 3, 0x794632);
  strand(4 * Math.PI / 3, 0x683b27);
  strand(0, 0x191c26, true);
  const geometry = mergeGeometries(parts).scale(0.001, 0.001, 0.001);
  for (const part of parts) part.dispose();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  body.add(mesh);

  // Let the root follow the helmet as the rider turns to look down the road.
  const position = (geometry.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  const rest = position.clone();
  const origin = path.getPoint(0).multiplyScalar(0.001);
  const inverse = new THREE.Quaternion(), delta = new THREE.Vector3();
  return () => {
    inverse.copy(body.quaternion).invert();
    delta.set(0.056, -0.053, 0.053).applyQuaternion(head.quaternion).add(head.position)
      .sub(body.position).applyQuaternion(inverse).sub(origin);
    for (let i = 0; i < rest.count; i++) {
      const weight = THREE.MathUtils.smoothstep(rest.getY(i), 0.545, origin.y);
      if (weight) position.setXYZ(i, rest.getX(i) + delta.x * weight, rest.getY(i) + delta.y * weight, rest.getZ(i) + delta.z * weight);
    }
    position.needsUpdate = true;
  };
}
