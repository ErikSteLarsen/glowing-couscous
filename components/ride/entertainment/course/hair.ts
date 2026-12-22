import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RiderLook } from '@/lib/ride/rider-look';

const shades = [0x583527, 0x794632, 0x683b27], band = 0x191c26;

function curve(...points: number[][]) {
  return new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom');
}

/** A tube with one radius and one shade for each place along and around it, in millimetres. */
function lock(path: THREE.Curve<THREE.Vector3>, steps: number, sides: number, width: (t: number, around: number) => number, tint: (around: number) => number) {
  const tube = new THREE.TubeGeometry(path, steps, 1, sides);
  const position = tube.getAttribute('position'), colors = new Float32Array(position.count * 3);
  const p = new THREE.Vector3(), center = new THREE.Vector3(), color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / (sides + 1)) / steps, around = i % (sides + 1) % sides;
    path.getPointAt(t, center);
    p.fromBufferAttribute(position, i).sub(center).multiplyScalar(width(t, around)).add(center);
    position.setXYZ(i, p.x, p.y, p.z);
    color.setHex(tint(around)).toArray(colors, i * 3);
  }
  tube.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tube.computeVertexNormals();
  return tube;
}

/** A plait of three strands. */
function braid(path: THREE.CatmullRomCurve3) {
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
  shades.forEach((shade, i) => strand(2 * Math.PI * i / 3, shade));
  strand(0, band, true);
  return parts;
}

/** Loose hair gathered at the neck, falling down the back to a soft point. */
function ponytail(path: THREE.CatmullRomCurve3) {
  const { smoothstep } = THREE.MathUtils;
  const full = (t: number) => 11 + 17 * smoothstep(t, 0.1, 0.42) - 27 * smoothstep(t, 0.55, 1);
  return [
    lock(path, 40, 24, (t, around) => full(t) * (1 + 0.09 * (around % 4 < 2 ? 1 : -1) * smoothstep(t, 0.12, 0.3)), (around) => shades[Math.floor(around / 2) % 3]),
    lock(new THREE.CatmullRomCurve3([0.07, 0.09, 0.11].map((t) => path.getPointAt(t))), 3, 14, () => 14, () => band),
  ];
}

/** A coil at the nape. */
function bun() {
  const parts = Array.from({ length: 3 }, (_, turn) => {
    const coil = Array.from({ length: 12 }, (_, i) => {
      const angle = i / 12 * 2 * Math.PI, r = 21 - turn * 8;
      return [r * Math.cos(angle), r * 0.86 * Math.sin(angle), turn * 9];
    });
    const loop = curve(...coil);
    loop.closed = true;
    return lock(loop, 28, 10, () => 13 - turn, () => shades[turn]);
  });
  const tie = lock(curve([0, 0, -22], [0, 0, -8]), 2, 16, () => 24, () => band);
  return [...parts, tie];
}

function mesh(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts).scale(0.001, 0.001, 0.001);
  for (const part of parts) part.dispose();
  const hair = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  hair.castShadow = true;
  return hair;
}

// The middle of the hairline at the neck, seen from the head.
const nape = new THREE.Vector3(0, -0.06, 0.1);

/** Adds the chosen hair in the middle of the back. Returns how to fit it to the pose. */
export function addHair(style: RiderLook['hair'], body: THREE.Mesh, head: THREE.Mesh) {
  const inverse = new THREE.Quaternion(), root = new THREE.Vector3();
  /** Where the hair leaves the head, in torso space. */
  function follow() {
    inverse.copy(body.quaternion).invert();
    return root.copy(nape).applyQuaternion(head.quaternion).add(head.position).sub(body.position).applyQuaternion(inverse);
  }

  if (style === 'bun') {
    const coil = mesh(bun());
    coil.scale.setScalar(1.15);
    body.add(coil);
    return () => {
      follow();
      // Leaning forward tilts the head back into the collar. The bun then rests on the collar instead,
      // until the rider tucks so low that the helmet covers it.
      const { smoothstep } = THREE.MathUtils;
      const pressed = (1 - smoothstep(root.y, 0.6, 0.65)) * smoothstep(root.z, -0.03, 0.005);
      coil.position.copy(root);
      coil.position.z += Math.max(0, 0.112 - root.z) * pressed;
      coil.quaternion.copy(inverse).multiply(head.quaternion);
    };
  }

  // Over the collar and down along the spine, in torso space.
  const path = curve([0, 652, 66], [0, 606, 80], [0, 560, 95], [0, 500, 134], [0, 440, 160], [0, 390, 172], [0, 335, 172]);
  const tail = mesh(style === 'braid' ? braid(path) : ponytail(path));
  const { geometry } = tail;
  body.add(tail);
  const position = (geometry.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  const rest = position.clone();
  const origin = path.getPoint(0).multiplyScalar(0.001);
  return () => {
    const delta = follow().sub(origin);
    for (let i = 0; i < rest.count; i++) {
      const weight = THREE.MathUtils.smoothstep(rest.getY(i), 0.57, origin.y);
      if (weight) position.setXYZ(i, rest.getX(i) + delta.x * weight, rest.getY(i) + delta.y * weight, rest.getZ(i) + delta.z * weight);
    }
    position.needsUpdate = true;
  };
}
