import * as T from 'three';

// Millimetres in the right hand's grip frame. X runs from index to pinky,
// Y points out of the glove and the fingers curl from -Z towards -Y.
type Ring = [x: number, y: number, z: number, width: number, depth?: number];

const palmSides = 18, fingerSides = 10;
// Where each ring of a finger lies between its seven joints.
const joints = [0, 1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6];

type Pose = 'wrap' | 'lever' | 'loose' | 'high';
const shapes = new Map<string, ReturnType<typeof sculpt>>();
/** The four grips never change, so every hand reads the same ones. */
function shape(glove: number, skin: number, pose: Pose) {
  const key = `${glove}:${skin}:${pose}`;
  let made = shapes.get(key);
  if (!made) shapes.set(key, made = sculpt(glove, skin, pose));
  return made;
}

function sculpt(glove: number, skin: number, pose: Pose) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const tint = new T.Color();
  function sweep(keys: Ring[], exposed: number, sides = fingerSides) {
    // Round off the bends between the joints. The glove ends in two close rings, which stay as they are.
    const from = exposed === Infinity ? 1 : exposed;
    const path = keys.flatMap((key, i) => {
      if (i < from || i > keys.length - 3) return [key];
      const [a, b, c] = [keys[Math.max(from, i - 1)], keys[i + 1], keys[Math.min(keys.length - 1, i + 2)]];
      const middle = key.map((_, k) => {
        const at = (ring: Ring) => ring[k] ?? ring[3];
        return (9 * (at(key) + at(b)) - at(a) - at(c)) / 16;
      });
      if (key.length === 4 && b.length === 4) middle.length = 4;
      return [key, middle as unknown as Ring];
    });
    const start = positions.length / 3;
    path.forEach(([x, y, z, w, h = w], i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const angle = Math.atan2(b[1] - a[1], a[2] - b[2]);
      tint.setHex(i >= exposed ? skin : glove);
      for (let j = 0; j < sides; j++) {
        const theta = j * 2 * Math.PI / sides;
        const r = h * Math.sin(theta);
        positions.push((x + w * Math.cos(theta)) / 1000, (y + r * Math.cos(angle)) / 1000, (z + r * Math.sin(angle)) / 1000);
        colors.push(tint.r, tint.g, tint.b);
        const k = start + i * sides + j, next = k + 1 - (j === sides - 1 ? sides : 0);
        if (i) indices.push(k - sides, k, next, k - sides, next, next - sides);
      }
    });
    const last = start + (path.length - 1) * sides;
    for (let j = 1; j < sides - 1; j++) indices.push(start, start + j, start + j + 1, last, last + j + 1, last + j);
  }

  const loose = pose === 'loose', lever = pose === 'lever';
  sweep(loose
    ? [[0, 0, 54, 26, 21], [0, 0, 33, 33, 20], [0, 0, 3, 43, 16], [0, -2, -14, 41, 13], [0, -2, -19, 36, 9]]
    : [[0, 8, 53, 26, 22], [0, 21, 34, 36, 20], [0, 33, 5, 43, 16], [0, 30, -13, 41, 13], [0, 29, -18, 36, 9]], Infinity, palmSides);
  const palm = positions.length;

  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 20, r = [9.2, 9.4, 8.9, 8][i];
    const short = [4, 0, 5, 14][i];
    const path: Ring[] = loose ? [
      [x, 0, -10, r + 1], [x, -3, -28, r], [x, -4, -31, r],
      [x, -9, -47 + short / 2, r], [x, -22, -66 + short, r - 1],
      [x, -36, -74 + short, r - 2], [x, -41, -75 + short, 4],
    ] : pose === 'high' ? [
      [x, 32, -9, r + 1], [x, 36, -23, r], [x, 37, -26, r],
      [x, 42, -43, r], [x, 49, -60 + short / 2, r - 1],
      [x, 54, -73 + short, r - 2], [x, 54, -79 + short, 4],
    ] : lever ? [
      [x, 31, -8, r + 1], [x, 32, -24, r], [x, 32, -27, r],
      [x, 29, -45 + short / 2, r], [x, 18, -59 + short, r - 1],
      [x, 4, -62 + short, r - 2], [x, -2, -61 + short, 4],
    ] : [
      [x, 30, -9, r + 1], [x, 22, -20, r], [x, 19, -22, r],
      [x, 2, -28, r], [x, -18, -21, r - 1],
      [x, -27, -2 - short / 2, r - 2], [x, -26, 10 - short, 4],
    ];
    sweep(path, 2);
  }
  sweep(loose ? [
    [-26, 0, 25, 15], [-42, -9, 10, 13], [-44, -12, 7, 11],
    [-49, -24, -9, 10], [-46, -32, -23, 9], [-44, -35, -27, 5],
  ] : pose === 'high' ? [
    [-23, 38, 24, 15], [-37, 41, 20, 13], [-40, 42, 18, 11],
    [-51, 39, 11, 10], [-56, 34, -3, 9], [-56, 33, -9, 5],
  ] : [
    [-26, 20, 30, 16], [-41, 8, 33, 13], [-42, 4, 33, 11],
    [-44, -15, 27, 10], [-38, -26, 17, 9], [-34, -28, 12, 5],
  ], 2);
  return { positions, colors, indices, palm };
}

/** Vertex normals from the faces around each point, without allocating anything per frame. */
function soften(geometry: T.BufferGeometry) {
  const p = geometry.getAttribute('position').array, n = geometry.getAttribute('normal').array, index = geometry.getIndex()!.array;
  n.fill(0);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      n[k] += x;
      n[k + 1] += y;
      n[k + 2] += z;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const size = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= size;
    n[i + 1] /= size;
    n[i + 2] /= size;
  }
  geometry.getAttribute('normal').needsUpdate = true;
}

/** `coarse`: a rider seen from further off, whose glove is only reshaded when the grip changes. */
export function riderHand(side: number, glove: number, skin: number, coarse = false) {
  let shaded = NaN;
  const base = shape(glove, skin, 'wrap');
  const geometry = new T.BufferGeometry();
  geometry.setIndex(base.indices);
  const vertices = new T.Float32BufferAttribute(base.positions, 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', vertices);
  geometry.setAttribute('color', new T.Float32BufferAttribute(base.colors, 3));
  const high = shape(glove, skin, 'high').positions;
  const lever = shape(glove, skin, 'lever').positions;
  const loose = shape(glove, skin, 'loose').positions;
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }));
  mesh.scale.x = side;
  mesh.castShadow = true;
  const offset = new T.Vector3(), rest = new T.Quaternion();
  const wrist = new T.Vector3(), inverse = new T.Quaternion();
  const raised = new Float32Array(6);
  const idle = new T.Euler(-Math.PI / 2, side * 0.15, -side * Math.PI / 2);
  const forward = new T.Vector3(0, 0, -1);
  const cuff = new T.Quaternion();
  // Coordinates per sweep, including XYZ for each vertex.
  const circle = Array.from({ length: palmSides }, (_, i) => new T.Vector2(Math.cos(i * 2 * Math.PI / palmSides), Math.sin(i * 2 * Math.PI / palmSides)));
  const ring = fingerSides * 3, finger = joints.length * ring, { palm } = base;
  const curl = joints.map((joint) => T.MathUtils.smoothstep(joint, 2, 6));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 0.18);

  function fit(
    end: T.Vector3, forearm: T.Mesh, frame: T.Group, fork: T.Group, body: T.Mesh,
    grip: T.Vector3, hood: number, aero: number, drop: number, free: number,
  ) {
    const top = 1 - hood - aero - drop;
    mesh.rotation.set(-0.59 * aero - 1.1 * drop, 0, -side * Math.PI / 2 * (1 - top));
    mesh.quaternion.premultiply(fork.quaternion).premultiply(frame.quaternion);
    rest.setFromEuler(idle).premultiply(body.quaternion);
    mesh.quaternion.slerp(rest, free);
    // Turn the right fingertips inwards to clear the stem on release.
    const turn = side > 0 ? Math.sin(Math.PI * T.MathUtils.smoothstep(free, 0.04, 0.82)) : 0;
    mesh.rotateY(1.7 * turn);
    mesh.rotateX(0.65 * turn);
    const change = 4 * hood * top;
    const peel = T.MathUtils.smoothstep(free, 0, 0.058) - T.MathUtils.smoothstep(free, 0.4, 0.7);
    // The IK target is the original grip. Offset the palm to wrap around the tube.
    offset.set(
      side * (0.005 * hood + 0.083 * hood * change - 0.026 * turn - 0.015 * top - 0.029 * peel),
      0.052 * change + 0.041 * peel + (0.9 - grip.y) * top - 0.029 * hood - 0.036 * aero - 0.023 * drop,
      0.04 * free * turn + (-0.425 - grip.z) * top - 0.021 * hood + 0.025 * aero - 0.005 * drop,
    );
    mesh.position.copy(end).addScaledVector(offset.applyQuaternion(fork.quaternion).applyQuaternion(frame.quaternion), 1 - free);
    mesh.position.addScaledVector(offset.set(side, 0, 0).applyQuaternion(body.quaternion), 0.01 * free);
    // Each finger can rest on the extension where it joins the tops.
    for (let i = 0; i < 4; i++) {
      const distance = Math.abs(Math.abs(grip.x) + (i - 1.5) * 0.02 - 0.109);
      raised[i + 1] = top * (1 - free) * (1 - T.MathUtils.smoothstep(distance, 0.031, 0.044));
    }
    raised[5] = (top + drop) * (1 - free);
    const open = Math.max(change, peel);
    for (let i = 1; i <= 5; i++) raised[i] += open * (1 - free - raised[i]);

    // Anchor the glove cuff to the forearm even with the elbows raised.
    wrist.lerpVectors(end, forearm.position, 0.14).sub(mesh.position).applyQuaternion(inverse.copy(mesh.quaternion).invert());
    wrist.x *= side;
    const positions = vertices.array;
    const onLever = hood * (1 - free) * (1 - open);
    for (let i = 2 * palmSides * 3; i < positions.length; i++) {
      const value = base.positions[i];
      const lift = i < palm ? 0 : raised[1 + Math.floor((i - palm) / finger)];
      positions[i] = value + onLever * (lever[i] - value) + free * (loose[i] - value) + lift * (high[i] - value);
      if (i >= palm && i < palm + 4 * finger && i % 3 === 2) {
        const tip = curl[Math.floor((i - palm) % finger / ring)];
        positions[i] -= 0.029 * tip * 4 * lift * (1 - lift) * top;
      }
    }
    // Sweep two rings from the wrist toward the knuckles. Keep their
    // cross sections perpendicular to the palm even when standing.
    offset.set(0, 0.033 * (1 - free), 0.005).sub(wrist);
    cuff.setFromUnitVectors(forward, offset.normalize());
    for (let i = 0; i < palmSides; i++) {
      const { x, y } = circle[i];
      offset.set(x * 0.028, y * 0.023, 0).applyQuaternion(cuff).add(wrist);
      vertices.setXYZ(i, offset.x, offset.y, offset.z);
      offset.set(x * 0.035, y * 0.02, 0).applyQuaternion(cuff).addScaledVector(wrist, 0.5);
      vertices.setXYZ(i + palmSides, offset.x, offset.y + 0.016 * (1 - free), offset.z + 0.003);
    }
    vertices.needsUpdate = true;
    const grasp = onLever + free * 4 + raised[1] + raised[2] + raised[3] + raised[4] + raised[5];
    if (coarse && Math.abs(grasp - shaded) < 0.15) return;
    shaded = grasp;
    soften(geometry);
  }
  return { mesh, fit };
}
