import * as THREE from 'three';
import { swatch, type RiderLook } from '@/lib/ride/rider-look';
import { part, type Point } from './shapes';

const V = THREE.Vector3;
const tau = Math.PI * 2;
/** Wheel radius and the middle of the cranks, in metres. */
export const radius = 2.1 / tau;
export const hub = new V(0, 0.27, 0.095);
const steel = 0x93a6ac, black = 0x20242a, rubber = 0x14171b;
export const graphite = 0x343a42;

// Contact points in bike space, mirrored for the left arm.
export const pad = new V(0.11, 0.937, -0.338);
export const aeroGrip = new V(0.052, 1.044, -0.64);

function wheel(group: THREE.Group, look: RiderLook, z: number) {
  const rear = z > 0;
  const type = rear ? look.rearWheel : look.frontWheel;
  const rim = new THREE.Color(swatch('rims', look.rims).hex);
  const lettering = new THREE.Color(swatch('wheelLettering', look.wheelLettering).hex);
  const shallow = type === 'standard';
  const inner = shallow ? 0.294 : 0.238;

  const rolling = part(group, ({ band, tempo, tube }) => {
    band(rubber, [0.32, -0.0128], [0.3255, -0.0132], [0.3305, -0.0098], [0.3334, -0.005], [radius, 0],
      [0.3334, 0.005], [0.3305, 0.0098], [0.3255, 0.0132], [0.32, 0.0128]);
    if (!shallow && look.wheelLettering !== 'none') {
      for (const side of [-1, 1]) tempo(side, lettering.getHex());
    }
    if (type === 'disc') {
      tube(graphite, [-0.05, 0, 0], [0.05, 0, 0], 0.013);
      return;
    }
    // The cassette occupies the drive side from 25 mm outwards.
    const left = rear ? -0.032 : -0.03, right = rear ? 0.02 : 0.03, flangeRadius = rear ? 0.026 : 0.021;
    band(graphite, [0.001, -0.05], [0.011, -0.05], [0.0125, left - 0.007], [flangeRadius, left - 0.003], [flangeRadius, left + 0.002],
      [0.0125, left + 0.011], [0.0115, 0], [0.0125, right - 0.011], [flangeRadius, right - 0.002], [flangeRadius, right + 0.003],
      [0.0125, right + 0.007], [0.011, 0.05], [0.001, 0.05]);
    const count = rear ? 24 : shallow ? 20 : 14;
    for (let i = 0; i < count; i++) {
      const angle = tau * i / count;
      const flange = angle + (i % 4 < 2 ? 1 : -1);
      const reach = flangeRadius - 0.003;
      tube(graphite, [i % 2 ? right : left, reach * Math.cos(flange), reach * Math.sin(flange)],
        [0, (inner + 0.004) * Math.cos(angle), (inner + 0.004) * Math.sin(angle)], 0.0012, 0.0012, 6);
    }
  });
  // Only the lacquer reflects the sun. Keep the tyre, decals and spokes diffuse.
  const gloss = look.rims === 'gloss'
    ? new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x707680, shininess: 38 })
    : undefined;
  part(rolling, ({ band }) => {
    for (const side of [-1, 1]) {
      const face = (tint: number, ...points: [number, number][]) =>
        band(tint, ...(side > 0 ? points : points.reverse()).map(([r, x]): [number, number] => [r, side * x]));
      if (type === 'disc') {
        const center = look.rims === 'matte' ? 0x252a31 : rim.clone().multiplyScalar(1.32).getHex();
        face(rim.getHex(), [0.323, 0.0125], [0.318, 0.0136], [0.3, 0.0134], [0.28, 0.0131]);
        face(center, [0.28, 0.0131], [0.22, 0.0155], [0.14, 0.0205], [0.08, 0.0232], [0.03, 0.0242], [0.016, 0.0244]);
      } else if (shallow) {
        face(rim.getHex(), [0.323, 0.0125], [0.32, 0.0136], [0.309, 0.0138], [0.302, 0.012], [0.297, 0.0082], [inner, 0]);
      } else {
        face(rim.getHex(), [0.323, 0.0125], [0.318, 0.0142], [0.3, 0.0151], [0.275, 0.0145], [0.256, 0.0122], [0.245, 0.0084], [0.24, 0.0045], [inner, 0]);
      }
    }
  }, gloss);
  rolling.position.set(0, radius, z);
  return rolling;
}

function lacquer() {
  return new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x262c3a, shininess: 46 });
}

/** The chain: over the chainring, round the cassette and back through the derailleur. */
function chainLine(x: number): Point[] {
  const arc = (y: number, z: number, r: number, from: number, to: number): Point[] => Array.from({ length: 13 }, (_, i) => {
    const angle = from + (to - from) * i / 12;
    return [x, y + r * Math.cos(angle), z + r * Math.sin(angle)];
  });
  return [
    ...arc(hub.y, hub.z, 0.097, 0.05, -Math.PI - 0.1),
    ...arc(0.205, 0.485, 0.013, Math.PI, 0.6),
    ...arc(0.262, 0.503, 0.013, -2.5, -0.9),
    ...arc(radius, 0.5, 0.045, 2.6, 0.05),
    [x, hub.y + 0.097, hub.z + 0.005],
  ];
}

export function bicycle(group: THREE.Group, look: RiderLook) {
  const work = buildBicycle(group, look);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** The same bike a piece at a time, so building another rider's never holds up a frame. */
export function* buildBicycle(group: THREE.Group, look: RiderLook) {
  const accent = new THREE.Color(swatch('frame', look.frame).hex);
  const base = look.frame === 'midnight-blue' ? new THREE.Color(0x0c1120)
    : accent.clone().multiplyScalar(look.frame === 'white' ? 0.51 : 0.19);
  const enamel = { base, accent };
  const wheels = [wheel(group, look, -0.5)];
  yield;
  wheels.push(wheel(group, look, 0.5));
  yield;
  // The tubes swell where they meet, so the frame reads as one moulded piece.
  part(group, ({ loft }) => {
    loft(enamel, [[-0.036, hub.y, hub.z, 0.074, 0.074], [0.036, hub.y, hub.z, 0.074, 0.074]]);
    loft(enamel, [
      [0, 0.262, 0.092, 0.056, 0.088], [0, 0.33, 0.099, 0.047, 0.1], [0, 0.42, 0.113, 0.043, 0.1],
      [0, 0.52, 0.142, 0.042, 0.094], [0, 0.64, 0.19, 0.041, 0.09], [0, 0.73, 0.227, 0.041, 0.086], [0, 0.785, 0.249, 0.037, 0.073],
    ]);
    loft(enamel, [[0, 0.76, 0.241, 0.026, 0.056], [0, 0.85, 0.267, 0.025, 0.058], [0, 0.935, 0.292, 0.026, 0.05]]);
    loft(enamel, [
      [0, 0.262, 0.1, 0.056, 0.09], [0, 0.32, 0.046, 0.052, 0.104], [0, 0.46, -0.09, 0.049, 0.1],
      [0, 0.6, -0.225, 0.046, 0.092], [0, 0.69, -0.312, 0.046, 0.094], [0, 0.745, -0.362, 0.046, 0.1],
    ]);
    loft(enamel, [[0, 0.66, -0.388, 0.045, 0.076], [0, 0.72, -0.37, 0.047, 0.09], [0, 0.78, -0.351, 0.046, 0.086], [0, 0.828, -0.336, 0.041, 0.068]]);
    loft(enamel, [
      [0, 0.712, 0.23, 0.036, 0.066], [0, 0.733, 0.165, 0.029, 0.042], [0, 0.755, 0.03, 0.027, 0.034],
      [0, 0.782, -0.14, 0.03, 0.036], [0, 0.802, -0.265, 0.036, 0.048], [0, 0.806, -0.335, 0.041, 0.066],
    ]);
    for (const side of [-1, 1]) {
      loft(enamel, [
        [side * 0.056, radius, 0.502, 0.013, 0.026], [side * 0.053, 0.324, 0.43, 0.014, 0.024], [side * 0.043, 0.302, 0.29, 0.016, 0.029],
        [side * 0.03, 0.28, 0.16, 0.02, 0.04], [side * 0.02, 0.27, 0.1, 0.026, 0.05],
      ], 16);
      loft(enamel, [
        [side * 0.056, radius, 0.502, 0.013, 0.026], [side * 0.05, 0.4, 0.435, 0.013, 0.023], [side * 0.036, 0.55, 0.288, 0.016, 0.026],
        [side * 0.023, 0.614, 0.226, 0.021, 0.036], [side * 0.008, 0.65, 0.194, 0.026, 0.05],
      ], 16);
    }
  }, lacquer());
  yield;
  part(group, ({ tube, oval, bar, loft }) => {
    // Storage box behind the stem.
    loft(black, [[0, 0.792, -0.13, 0.018, 0.02], [0, 0.812, -0.17, 0.034, 0.04], [0, 0.829, -0.235, 0.042, 0.054], [0, 0.84, -0.295, 0.041, 0.048], [0, 0.841, -0.32, 0.034, 0.036]]);
    // The saddle narrows to the nose and dips a little in the middle.
    loft(black, [
      [0, 0.95, 0.108, 0.034, 0.024], [0, 0.95, 0.15, 0.042, 0.029], [0, 0.948, 0.205, 0.058, 0.032],
      [0, 0.947, 0.262, 0.096, 0.036], [0, 0.949, 0.32, 0.14, 0.038], [0, 0.954, 0.365, 0.142, 0.03], [0, 0.957, 0.386, 0.118, 0.02],
    ], 28);
    for (const side of [-1, 1]) {
      bar(steel, [[side * 0.014, 0.937, 0.16], [side * 0.022, 0.921, 0.225], [side * 0.022, 0.921, 0.33], [side * 0.03, 0.94, 0.365]], 0.0035, 0.02, 6);
    }
    // Seat tube bottle.
    loft(graphite, [[0, 0.378, 0.03, 0.054, 0.084], [0, 0.4, 0.036, 0.062, 0.1], [0, 0.46, 0.054, 0.062, 0.1], [0, 0.515, 0.071, 0.056, 0.088], [0, 0.537, 0.0775, 0.05, 0.068]], 24);
    tube(accent.getHex(), [0, 0.536, 0.077], [0, 0.545, 0.0798], 0.0325, 0.0315, 28);
    loft(black, [[0, 0.546, 0.08, 0.058, 0.058], [0, 0.557, 0.0833, 0.048, 0.048], [0, 0.563, 0.085, 0.024, 0.024], [0, 0.574, 0.0885, 0.02, 0.02]]);
    // Rear hydration tucked into the saddle rails.
    loft(black, [[0, 0.924, 0.31, 0.03, 0.018], [0, 0.932, 0.4, 0.03, 0.02], [0, 0.947, 0.47, 0.024, 0.02]]);
    loft(graphite, [[0, 0.966, 0.388, 0.056, 0.056], [0, 0.971, 0.407, 0.07, 0.07], [0, 0.988, 0.47, 0.072, 0.072], [0, 1.006, 0.538, 0.071, 0.071]], 24);
    tube(accent.getHex(), [0, 1.006, 0.538], [0, 1.0095, 0.55], 0.0365, 0.0365, 28);
    loft(black, [[0, 1.0095, 0.55, 0.07, 0.07], [0, 1.014, 0.566, 0.058, 0.058], [0, 1.017, 0.576, 0.028, 0.028], [0, 1.021, 0.592, 0.024, 0.024]]);
    // Drivetrain on the right side.
    tube(black, [0.041, hub.y, hub.z], [0.0445, hub.y, hub.z], 0.093, 0.0935, 56);
    tube(black, [0.0495, hub.y, hub.z], [0.0525, hub.y, hub.z], 0.09, 0.086, 56);
    tube(graphite, [0.0445, hub.y, hub.z], [0.0495, hub.y, hub.z], 0.0965, 0.0965, 56);
    for (let i = 0; i < 7; i++) {
      const x = 0.0265 + i * 0.0038;
      tube(steel, [x, radius, 0.5], [x + 0.0016, radius, 0.5], 0.06 - i * 0.0046, 0.06 - i * 0.0046, 28);
    }
    tube(graphite, [0.025, radius, 0.5], [0.056, radius, 0.5], 0.02);
    for (const side of [-1, 1]) tube(graphite, [side * 0.049, radius, 0.5], [side * 0.066, radius, 0.5], 0.0095, 0.008);
    bar(steel, chainLine(0.047), 0.0032, 0.004, 6);
    loft(black, [[0.056, 0.325, 0.505, 0.012, 0.022], [0.057, 0.285, 0.515, 0.014, 0.024], [0.053, 0.25, 0.502, 0.01, 0.022], [0.053, 0.2, 0.484, 0.007, 0.018]], 14);
    for (const [y, z] of [[0.262, 0.503], [0.205, 0.485]]) tube(black, [0.0445, y, z], [0.0495, y, z], 0.012, 0.012, 20);
    oval(graphite, [0.057, 0.262, 0.503], [0.004, 0.006, 0.006]);
  });
  yield;
  // Keep the front end and both hand contacts in one steering frame.
  const fork = new THREE.Group();
  group.add(fork);
  fork.add(wheels[0]);
  fork.name = 'fork';
  wheels[0].name = 'front-wheel';
  wheels[1].name = 'rear-wheel';
  part(fork, ({ loft }) => {
    for (const side of [-1, 1]) {
      loft(enamel, [
        [side * 0.048, 0.322, -0.504, 0.013, 0.026], [side * 0.0472, 0.37, -0.488, 0.015, 0.033], [side * 0.0432, 0.4395, -0.464, 0.018, 0.042],
        [side * 0.036, 0.56, -0.4225, 0.022, 0.05], [side * 0.029, 0.65, -0.392, 0.027, 0.06], [side * 0.014, 0.698, -0.3765, 0.036, 0.074],
      ], 18);
    }
  }, lacquer());
  part(fork, ({ tube, oval, bar, loft }) => {
    tube(graphite, [-0.05, radius, -0.5], [0.05, radius, -0.5], 0.0095);
    loft(black, [[0, 0.822, -0.338, 0.041, 0.062], [0, 0.858, -0.329, 0.039, 0.052], [0, 0.888, -0.342, 0.038, 0.045], [0, 0.9, -0.385, 0.036, 0.036], [0, 0.9, -0.428, 0.042, 0.036]]);
    const half: Point[] = [[0.2, 0.9, -0.425], [0.2, 0.907, -0.51], [0.2, 0.84, -0.525], [0.2, 0.786, -0.479], [0.2, 0.77, -0.385]];
    bar(black, [...half.map(([x, y, z]): Point => [-x, y, z]).reverse(), ...half], 0.0165, 0.028);
    for (const side of [-1, 1]) {
      const mount: Point = [side * pad.x, 0.9, -0.425];
      bar(graphite, [mount, [side * pad.x, 0.922, -0.4], [side * pad.x, pad.y - 0.004, pad.z]], 0.0125, 0.02);
      oval(black, [side * pad.x, pad.y, pad.z], [0.052, 0.014, 0.068]);
      const extension: Point = [side * aeroGrip.x, 0.963, -0.585];
      const end: Point = [side * aeroGrip.x, aeroGrip.y, aeroGrip.z];
      bar(graphite, [mount, extension, end], 0.0118, 0.035);
      loft(black, [[side * aeroGrip.x, 0.985, -0.6, 0.026, 0.026], [side * aeroGrip.x, 1.0, -0.6102, 0.03, 0.03], [...end, 0.03, 0.03]], 16);
      const x = side * 0.2;
      loft(graphite, [
        [x, 0.884, -0.488, 0.038, 0.044], [x, 0.902, -0.509, 0.043, 0.052], [x, 0.924, -0.528, 0.04, 0.046],
        [x, 0.942, -0.54, 0.035, 0.038], [x, 0.949, -0.545, 0.028, 0.028],
      ]);
      loft(steel, [[x, 0.92, -0.546, 0.017, 0.014], [x, 0.885, -0.553, 0.016, 0.011], [x, 0.84, -0.556, 0.017, 0.01], [x, 0.805, -0.55, 0.016, 0.009]], 14);
    }
  });
  return { wheels, fork, steer: steering(fork) };
}

/** Turns the front end about the steering axis. */
export function steering(fork: THREE.Object3D) {
  const pivot = new V(0, 0.815, -0.34);
  const steerAxis = new V(0, 0.15, 0.046).normalize();
  return (angle: number) => {
    fork.quaternion.setFromAxisAngle(steerAxis, angle);
    fork.position.copy(pivot).applyQuaternion(fork.quaternion).negate().add(pivot);
  };
}
