import * as THREE from 'three';
import type { RiderPosition } from '@/lib/ride/rider-pose';

const V = THREE.Vector3;
const up = new V(0, 1, 0);
const tau = Math.PI * 2;
const radius = 2.1 / tau;
const hub = new V(0, 0.27, 0.095);
const ink = 0x192330, carbon = 0x303e50, steel = 0x93a6ac, enamel = 0x368589;
const coral = 0xff674b, red = 0xd83d2b, cream = 0xfff4da, white = 0xfffdf4, skin = 0xcc8460;

// Contact points in bike space, mirrored for the left arm.
const pad = new V(0.11, 0.937, -0.338);
const aeroGrip = new V(0.052, 1.044, -0.64);

type Point = [number, number, number];

// Bake the facets of each rigid part into one draw call, including the colour changes.
function part(parent: THREE.Object3D, draw: (tools: ReturnType<typeof shapes>) => void) {
  const positions: number[] = [], colors: number[] = [];
  const color = new THREE.Color();
  draw(shapes((geometry, tint) => {
    const vertices = geometry.getAttribute('position');
    color.setHex(tint);
    for (let i = 0; i < (geometry.index?.count ?? vertices.count); i++) {
      const j = geometry.index?.getX(i) ?? i;
      positions.push(vertices.getX(j), vertices.getY(j), vertices.getZ(j));
      colors.push(color.r, color.g, color.b);
    }
    geometry.dispose();
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function shapes(add: (geometry: THREE.BufferGeometry, tint: number) => void) {
  function oval(tint: number, center: Point, size: Point, tilt = 0) {
    add(new THREE.SphereGeometry(1, 12, 8).scale(...size).rotateX(tilt).translate(...center), tint);
  }
  function tube(tint: number, a: Point, b: Point, width: number, end = width) {
    const axis = new V(...b).sub(new V(...a));
    const center = new V(...a).addScaledVector(axis, 0.5);
    const geometry = new THREE.CylinderGeometry(end, width, axis.length(), 9);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()));
    add(geometry.translate(center.x, center.y, center.z), tint);
  }
  function ring(tint: number, center: Point, r: number, thickness: number) {
    add(new THREE.TorusGeometry(r, thickness, 8, 56).rotateY(Math.PI / 2).translate(...center), tint);
  }
  // A stack of elliptical sections along the local Y axis. The last value colours the band below.
  function profile(...sections: [height: number, width: number, depth: number, tint: number][]) {
    for (let i = 1; i < sections.length; i++) {
      const [y, x, z, tint] = sections[i];
      const [base, w, d] = sections[i - 1];
      const geometry = new THREE.CylinderGeometry(1, 1, y - base, 12, 1, true);
      const attr = geometry.getAttribute('position');
      for (let j = 0; j < attr.count; j++) {
        const top = attr.getY(j) > 0;
        attr.setXYZ(j, attr.getX(j) * (top ? x : w), top ? y : base, attr.getZ(j) * (top ? z : d));
      }
      add(geometry, tint);
    }
  }
  return { oval, tube, ring, profile };
}

function bicycle(group: THREE.Group) {
  const wheels = [-0.5, 0.5].map((z) => {
    const wheel = part(group, ({ ring, tube }) => {
      ring(0x121a23, [0, 0, 0], radius - 0.015, 0.015);
      ring(0xbf895a, [0, 0, 0], 0.313, 0.013);
      ring(ink, [0, 0, 0], 0.295, 0.019);
      tube(carbon, [-0.05, 0, 0], [0.05, 0, 0], 0.019);
      for (let i = 0; i < 20; i++) {
        const angle = tau * i / 20;
        tube(carbon, [i % 2 ? 0.03 : -0.03, 0, 0], [0, 0.29 * Math.cos(angle), 0.29 * Math.sin(angle)], 0.0016);
      }
    });
    wheel.position.set(0, radius, z);
    return wheel;
  });
  part(group, ({ tube, oval, ring }) => {
    const bb: Point = [hub.x, hub.y, hub.z];
    const seat: Point = [0, 0.78, 0.247], head: Point = [0, 0.815, -0.34];
    tube(enamel, bb, seat, 0.026, 0.018);
    tube(enamel, seat, head, 0.014, 0.022);
    tube(enamel, bb, [0, 0.685, -0.38], 0.032, 0.026);
    tube(enamel, [0, 0.665, -0.386], head, 0.027);
    tube(ink, seat, [0, 0.933, 0.292], 0.016);
    oval(ink, [0, 0.943, 0.29], [0.078, 0.025, 0.105]);
    oval(ink, [0, 0.942, 0.2], [0.035, 0.019, 0.095]);
    tube(ink, head, [0, 0.88, -0.32], 0.019);
    tube(ink, [0, 0.88, -0.32], [0, 0.9, -0.425], 0.019);
    tube(ink, [-0.2, 0.9, -0.425], [0.2, 0.9, -0.425], 0.016);
    for (const side of [-1, 1]) {
      const mount: Point = [side * pad.x, 0.9, -0.425];
      tube(carbon, mount, [side * pad.x, pad.y, pad.z], 0.013);
      oval(ink, [side * pad.x, pad.y, pad.z], [0.052, 0.014, 0.068]);
      const extension: Point = [side * aeroGrip.x, 0.963, -0.585];
      tube(carbon, mount, extension, 0.012);
      tube(ink, extension, [side * aeroGrip.x, aeroGrip.y, aeroGrip.z], 0.015);
      const rear: Point = [0.056 * side, radius, 0.5];
      tube(enamel, rear, [0.027 * side, 0.27, 0.095], 0.01, 0.017);
      tube(enamel, rear, [0, 0.73, 0.23], 0.009);
      tube(enamel, [side * 0.048, radius, -0.5], [side * 0.016, 0.67, -0.38], 0.01, 0.021);
      const x = side * 0.2;
      tube(ink, [x, 0.9, -0.425], [x, 0.907, -0.51], 0.017);
      tube(ink, [x, 0.907, -0.51], [x, 0.84, -0.525], 0.017);
      tube(ink, [x, 0.84, -0.525], [x, 0.786, -0.479], 0.017);
      tube(ink, [x, 0.786, -0.479], [x, 0.77, -0.385], 0.017);
      tube(carbon, [x, 0.887, -0.506], [x, 0.944, -0.542], 0.026, 0.018);
      tube(steel, [x, 0.913, -0.548], [x, 0.8, -0.552], 0.009);
    }
    tube(cream, [0, 0.395, 0.08], [0, 0.54, 0.124], 0.037);
    tube(coral, [0, 0.54, 0.124], [0, 0.568, 0.132], 0.034, 0.018);
    ring(carbon, [0.047, hub.y, hub.z], 0.096, 0.012);
    tube(steel, [0.025, radius, 0.5], [0.056, radius, 0.5], 0.064, 0.035);
    tube(steel, [0.047, 0.375, hub.z], [0.047, radius + 0.05, 0.5], 0.004);
    tube(steel, [0.047, 0.17, hub.z], [0.047, radius - 0.11, 0.47], 0.004);
    tube(ink, [0.055, radius, 0.5], [0.055, radius - 0.11, 0.47], 0.014);
  });
  return wheels;
}

function rider(group: THREE.Group) {
  const body = part(group, ({ profile, oval, tube }) => {
    oval(ink, [0, 0.012, 0], [0.158, 0.135, 0.124]);
    profile([0.04, 0.145, 0.111, ink], [0.1, 0.145, 0.117, ink], [0.12, 0.144, 0.117, red],
      [0.2, 0.138, 0.107, coral], [0.32, 0.154, 0.116, coral], [0.334, 0.157, 0.117, cream],
      [0.35, 0.16, 0.119, coral], [0.418, 0.175, 0.124, cream], [0.49, 0.188, 0.113, coral],
      [0.534, 0.167, 0.096, coral], [0.57, 0.068, 0.067, coral]);
    tube(red, [0, 0.55, 0], [0, 0.588, 0], 0.077, 0.07);
    tube(skin, [0, 0.571, 0], [0, 0.685, 0.024], 0.062, 0.057);
    for (const side of [-1, 1]) {
      tube(red, [0, 0.229, 0.115], [side * 0.054, 0.229, 0.105], 0.005);
      tube(red, [side * 0.054, 0.229, 0.105], [side * 0.113, 0.229, 0.067], 0.005);
      tube(red, [side * 0.043, 0.229, 0.107], [side * 0.043, 0.12, 0.112], 0.004);
    }
    tube(cream, [-0.021, 0.152, 0.115], [0.021, 0.152, 0.115], 0.006);
  });
  // Curve the jersey and its seams together from the lower back to the shoulders.
  const torso = body.geometry.getAttribute('position');
  for (let i = 0; i < torso.count; i++) {
    const t = THREE.MathUtils.clamp((torso.getY(i) - 0.07) / 0.48, 0, 1);
    torso.setZ(i, torso.getZ(i) + 0.041 * Math.sin(Math.PI * t));
  }
  body.geometry.computeVertexNormals();
  const head = part(group, ({ oval, tube }) => {
    oval(skin, [0, 0, 0], [0.085, 0.116, 0.095]);
    oval(skin, [0, -0.066, -0.043], [0.065, 0.059, 0.059]);
    oval(0x432f2b, [0, 0.009, 0.051], [0.087, 0.087, 0.064]);
    oval(0x20394e, [0, -0.01, -0.071], [0.094, 0.034, 0.044]);
    oval(ink, [0, 0.042, 0.01], [0.107, 0.079, 0.144], -0.16);
    oval(cream, [0, 0.06, 0.008], [0.114, 0.088, 0.15], -0.16);
    for (const side of [-1, 1]) {
      oval(skin, [side * 0.081, -0.018, 0.014], [0.016, 0.03, 0.018]);
      tube(ink, [side * 0.09, 0.041, -0.031], [side * 0.056, -0.1, -0.041], 0.007);
      oval(carbon, [side * 0.036, 0.128, 0.014], [0.014, 0.018, 0.078], -0.16);
      oval(ink, [side * 0.044, 0.065, 0.137], [0.022, 0.022, 0.016], -0.35);
    }
  });
  return { body, head };
}

function limbs(group: THREE.Group, side: number) {
  const crank = part(group, ({ tube }) => {
    tube(ink, [0, 0, 0], [0, 0.172, 0], 0.019, 0.014);
    tube(carbon, [0, 0.172, 0], [side * 0.068, 0.172, 0], 0.013);
  });
  crank.position.set(side * 0.064, hub.y, hub.z);
  const shoe = part(group, ({ oval }) => {
    oval(ink, [0, 0.016, 0.05], [0.054, 0.018, 0.14]);
    oval(white, [0, 0.04, 0.05], [0.055, 0.039, 0.139]);
    oval(white, [0, 0.063, 0.123], [0.05, 0.04, 0.067]);
    oval(red, [0, 0.052, 0.18], [0.033, 0.019, 0.012]);
  });
  const thigh = part(group, ({ profile, oval }) => {
    oval(ink, [0, 0, 0], [0.083, 0.092, 0.091]);
    profile([0, 0.082, 0.09, ink], [0.118, 0.085, 0.094, ink], [0.28, 0.068, 0.079, ink],
      [0.315, 0.066, 0.075, carbon], [0.37, 0.059, 0.066, skin], [0.45, 0.05, 0.052, skin]);
  });
  const shin = part(group, ({ profile, oval }) => {
    oval(skin, [0, 0, 0], [0.052, 0.055, 0.056]);
    profile([0, 0.05, 0.051, skin], [0.123, 0.057, 0.064, skin], [0.224, 0.046, 0.048, skin],
      [0.251, 0.045, 0.046, white], [0.264, 0.044, 0.045, coral], [0.39, 0.034, 0.036, white],
      [0.457, 0.038, 0.04, white]);
    oval(white, [0, 0.44, 0], [0.036, 0.039, 0.038]);
  });
  const arm = part(group, ({ profile, oval }) => {
    // Round the deltoid into the sleeve, tapering through the triceps to the elbow.
    oval(coral, [0, 0.008, 0], [0.072, 0.077, 0.076]);
    profile([0, 0.071, 0.075, coral], [0.052, 0.069, 0.071, coral], [0.11, 0.056, 0.061, coral],
      [0.164, 0.053, 0.06, coral], [0.193, 0.051, 0.057, cream], [0.211, 0.05, 0.055, red],
      [0.237, 0.048, 0.054, skin], [0.279, 0.039, 0.042, skin], [0.303, 0.039, 0.04, skin]);
  });
  const forearm = part(group, ({ profile, oval }) => {
    oval(skin, [0, 0, 0], [0.04, 0.043, 0.041]);
    profile([0, 0.039, 0.04, skin], [0.056, 0.047, 0.049, skin], [0.104, 0.044, 0.045, skin],
      [0.186, 0.032, 0.035, skin], [0.255, 0.027, 0.029, skin],
      [0.287, 0.032, 0.033, ink]);
    oval(ink, [0, 0.316, 0], [0.042, 0.061, 0.044]);
  });
  return { side, crank, shoe, thigh, shin, arm, forearm };
}

const poses = {
  tops: { angle: 45, grip: new V(0.12, 0.92, -0.425) },
  climbing: { angle: 41, grip: new V(0.139, 0.92, -0.425) },
  hoods: { angle: 58, grip: new V(0.2, 0.936, -0.505) },
  standing: { angle: 48, grip: new V(0.2, 0.936, -0.505) },
  drops: { angle: 66, grip: aeroGrip },
  sprint: { angle: 72, grip: new V(0.2, 0.81, -0.474) },
  tuck: { angle: 68, grip: aeroGrip },
} satisfies Record<RiderPosition, { angle: number; grip: THREE.Vector3 }>;

export function createCyclist() {
  const group = new THREE.Group();
  const wheels = bicycle(group);
  const { body, head } = rider(group);
  const sides = [-1, 1].map((side) => limbs(group, side));
  const grip = poses.hoods.grip.clone();
  let pedalling = 0, aero = 0;
  let phase = Math.PI / 2, angle = poses.hoods.angle, standing = 0, wave = 0, time = 0;

  const axis = new V(), bend = new V(), joint = new V(), start = new V(), end = new V();
  function orient(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, length: number) {
    axis.subVectors(to, from);
    mesh.position.copy(from);
    mesh.scale.y = axis.length() / length;
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
  }
  // Solve the two segments in the plane through their endpoints and the bend direction.
  function articulate(upper: THREE.Mesh, lower: THREE.Mesh, a: number, b: number, support = 0) {
    axis.subVectors(end, start);
    const d = axis.length();
    axis.normalize();
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    joint.copy(start).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
    // The pads carry the elbows in the aero pose, even as the shoulders move.
    if (support) {
      joint.x += (Math.sign(end.x) * pad.x - joint.x) * support;
      joint.y += (pad.y + 0.052 - joint.y) * support;
      joint.z += (pad.z - joint.z) * support;
    }
    orient(upper, start, joint, a);
    orient(lower, joint, end, b);
  }

  function update(position: RiderPosition, cadenceRpm: number, distanceM: number, dt: number, paused = false) {
    time += dt;
    const pose = poses[paused ? 'tops' : position];
    const blend = 1 - Math.exp(-7 * dt);
    grip.lerp(pose.grip, blend);
    aero += (Number(!paused && (position === 'drops' || position === 'tuck')) - aero) * blend;
    angle += ((paused ? 40.5 : pose.angle) - angle) * blend;
    standing += (Number(!paused && (position === 'standing' || position === 'sprint')) - standing) * blend;
    wave += (Number(paused) - wave) * blend;
    for (const wheel of wheels) wheel.rotation.x = -distanceM / radius;
    if (cadenceRpm >= 1 && !paused) phase = (phase + cadenceRpm * tau * dt / 60) % tau;
    else phase += (Math.round((phase - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2 - phase) * blend;

    // Let the shoulders counter the hips slightly, with more weight transfer out of the saddle.
    pedalling += (Number(!paused && cadenceRpm >= 1) - pedalling) * blend;
    const pull = Math.sin(phase - 0.24) * pedalling;
    const sway = Math.sin(phase) * pedalling * (0.007 + standing * 0.042);
    const lift = standing * (0.087 - 0.026 * Math.cos(phase * 2));
    body.position.set(sway, 1.035 + lift - 0.004 * Math.cos(phase * 2), 0.258 - standing * 0.143);
    body.rotation.set(-angle * Math.PI / 180, 0, -sway * 0.95, 'ZXY');
    body.rotateY(-pull * (0.026 + standing * 0.046));
    head.position.set(0, 0.713, -0.008 - aero * 0.047).applyQuaternion(body.quaternion).add(body.position);
    head.rotation.x = 0.05 - angle * 0.004 - 0.21 * aero;
    for (const { side, crank, shoe, thigh, shin, arm, forearm } of sides) {
      const stroke = phase + (side < 0 ? Math.PI : 0);
      crank.rotation.x = -stroke;
      shoe.position.set(side * 0.11, hub.y + 0.172 * Math.cos(stroke), hub.z - 0.172 * Math.sin(stroke));
      shoe.rotation.x = -0.16 + 0.14 * Math.sin(stroke) - standing * 0.17;
      start.copy(body.position);
      start.x += side * 0.081;
      end.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion).add(shoe.position);
      bend.set(side * 0.04, 0, -1);
      articulate(thigh, shin, 0.45, 0.44);

      start.set(side * (0.182 - 0.014 * aero), 0.498, 0.014).applyQuaternion(body.quaternion).add(body.position);
      end.set(side * grip.x, grip.y, grip.z);
      if (side > 0 && wave > 0) {
        end.x += (0.52 + 0.09 * Math.sin(time * 7) - end.x) * wave;
        end.y += (start.y + 0.32 - end.y) * wave;
        end.z += (start.z - 0.08 - end.z) * wave;
      }
      // The loaded elbow opens a little while the opposite arm relaxes. Grips stay fixed.
      const load = side * pull * (0.03 + standing * 0.045);
      bend.set(side * (0.32 + load), -0.45 + load, 1);
      articulate(arm, forearm, 0.303, 0.316, aero);
    }
  }

  update('hoods', 0, 0, 0);
  return { group, update };
}
