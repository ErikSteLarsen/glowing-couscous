import * as THREE from 'three';
import { defaultLook, swatch, type RiderLook } from '@/lib/ride/rider-look';
import { riding } from '@/lib/ride/dismount';
import { roadsidePose } from './roadside';
import { braid } from './braid';
import { riderHand } from './rider-hand';
import { cyclingShoe } from './shoe';
import { face, helmet, neck, visor } from './rider-head';
import { wordmark } from './wordmark';
import type { RiderPosition } from '@/lib/ride/rider-pose';

const V = THREE.Vector3;
const up = new V(0, 1, 0);
const tau = Math.PI * 2;
const radius = 2.1 / tau;
const hub = new V(0, 0.27, 0.095);
const ink = 0x192330, steel = 0x93a6ac, black = 0x20242a, rubber = 0x14171b, graphite = 0x343a42;
const white = 0xfffdf4, skin = 0xcc8460;
const hair = 0x432f2b, eyeWhite = 0xe6dccf, iris = 0x523625, pupil = 0x161720;

function kitColors(look: RiderLook) {
  const jersey = new THREE.Color(swatch('jersey', look.jersey).hex);
  const shorts = new THREE.Color(swatch('shorts', look.shorts).hex);
  const trim = 0x131829;
  const yoke = jersey.getHex();
  const royal = look.jersey === 'royal';
  const line = look.jersey === 'white' ? 0x95a4b8 : jersey.clone().lerp(new THREE.Color(0xffffff), 0.58).getHex();
  return {
    yoke, collar: trim, tab: 0xffffff, hem: trim,
    sleeveStripe: look.sleeveStripe === 'none' ? yoke : new THREE.Color(swatch('sleeveStripe', look.sleeveStripe).hex).getHex(),
    line: royal ? 0x91dfff : line,
    base: royal ? trim : jersey.clone().multiplyScalar(look.jersey === 'white' ? 0.38 : 0.18).getHex(),
    pocket: royal ? 0x284592 : jersey.clone().lerp(new THREE.Color(0x8995a8), 0.22).getHex(),
    shorts: shorts.getHex(),
    thighHem: look.shorts === 'midnight' ? 0x303e50 : shorts.multiplyScalar(1.85).getHex(),
    socks: new THREE.Color(swatch('socks', look.socks).hex).getHex(),
    shoes: new THREE.Color(swatch('shoes', look.shoes).hex).getHex(),
    helmet: new THREE.Color(swatch('helmet', look.helmet).hex),
  };
}

type Kit = ReturnType<typeof kitColors>;

// Contact points in bike space, mirrored for the left arm.
const pad = new V(0.11, 0.937, -0.338);
const aeroGrip = new V(0.052, 1.044, -0.64);

type Point = [number, number, number];

type Enamel = { base: THREE.Color; accent: THREE.Color };
// Airbrushed spots in bike space (metres). Narrower across the bike to separate the two sides.
const spots: [x: number, y: number, z: number, radius: number, strength: number][] = [
  [-0.004, 0.847, 0.295, 0.043, 0.94],
  [0.025, 0.465, -0.117, 0.053, 1],
  [-0.023, 0.585, -0.19, 0.061, 0.94],
  [0.02, 0.764, -0.044, 0.053, 0.72],
  [-0.015, 0.74, 0.13, 0.042, 0.8],
  [0.023, 0.76, -0.402, 0.041, 0.85],
  [0.043, 0.535, -0.444, 0.05, 0.94],
  [-0.045, 0.415, -0.48, 0.032, 0.65],
  [0.013, 0.625, 0.221, 0.057, 0.85],
  [-0.024, 0.39, 0.14, 0.046, 0.8],
  [0.042, 0.5, 0.354, 0.067, 1],
  [-0.046, 0.46, 0.39, 0.047, 0.94],
  [0.04, 0.309, 0.31, 0.042, 0.75],
  [-0.05, 0.32, 0.39, 0.04, 0.86],
  [-0.029, 0.58, 0.27, 0.034, 0.79],
  [0.015, 0.52, -0.128, 0.029, 0.55],
  [-0.023, 0.42, -0.092, 0.035, 0.81],
  [0.024, 0.61, -0.275, 0.046, 0.76],
  [-0.02, 0.78, -0.22, 0.061, 0.9],
  [-0.022, 0.68, 0.17, 0.048, 0.68],
  [0.02, 0.37, 0.08, 0.04, 0.76],
];

function frameSpot(x: number, y: number, z: number) {
  let amount = 0;
  for (const [cx, cy, cz, r, strength] of spots) {
    const distanceSq = ((x - cx) * 2.4) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
    amount += strength * Math.exp(-distanceSq / (r * r));
  }
  return Math.min(1, amount);
}

type Paint = number | Enamel | [bottom: number, top: number];

// Bake the facets of each rigid part into one draw call, including the colour changes.
function part(parent: THREE.Object3D, draw: (tools: ReturnType<typeof shapes>) => void,
  material: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true })) {
  const positions: number[] = [], colors: number[] = [];
  const color = new THREE.Color();
  draw(shapes((geometry, tint) => {
    const vertices = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    if (typeof tint === 'number') color.setHex(tint);
    // Compute the airbrush once per indexed vertex, before expanding the facets.
    const coverage = typeof tint === 'object' && !Array.isArray(tint)
      ? Array.from({ length: vertices.count }, (_, i) => frameSpot(vertices.getX(i), vertices.getY(i), vertices.getZ(i)))
      : null;
    for (let i = 0; i < (geometry.index?.count ?? vertices.count); i++) {
      const j = geometry.index?.getX(i) ?? i;
      const x = vertices.getX(j), y = vertices.getY(j), z = vertices.getZ(j);
      positions.push(x, y, z);
      if (Array.isArray(tint)) color.setHex(tint[uv.getY(j)]);
      else if (typeof tint === 'object') color.lerpColors(tint.base, tint.accent, coverage![j]);
      colors.push(color.r, color.g, color.b);
    }
    geometry.dispose();
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function shapes(add: (geometry: THREE.BufferGeometry, tint: Paint) => void) {
  function oval(tint: number, center: Point, size: Point, tilt = 0) {
    add(new THREE.SphereGeometry(1, 12, 8).scale(...size).rotateX(tilt).translate(...center), tint);
  }
  function segments(tint: Paint, length: number) {
    return typeof tint === 'object' && !Array.isArray(tint) ? Math.ceil(length / 0.014) : 1;
  }
  function tube(tint: number | Enamel, a: Point, b: Point, width: number, end = width) {
    const axis = new V(...b).sub(new V(...a));
    const center = new V(...a).addScaledVector(axis, 0.5);
    const geometry = new THREE.CylinderGeometry(end, width, axis.length(), 9, segments(tint, axis.length()));
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()));
    add(geometry.translate(center.x, center.y, center.z), tint);
  }
  function ring(tint: number, center: Point, r: number, thickness: number) {
    add(new THREE.TorusGeometry(r, thickness, 8, 56).rotateY(Math.PI / 2).translate(...center), tint);
  }
  // Each section colours the band below it. Cylinder UVs run from 0 at the bottom to 1 at the top.
  function profile(...sections: [height: number, width: number, depth: number, tint: Paint, armholes?: boolean][]) {
    for (let i = 1; i < sections.length; i++) {
      const [y, x, z, tint, armholes] = sections[i];
      const [base, w, d] = sections[i - 1];
      const geometry = new THREE.CylinderGeometry(1, 1, y - base, 12, 1, true);
      const attr = geometry.getAttribute('position');
      for (let j = 0; j < attr.count; j++) {
        const top = attr.getY(j) > 0;
        attr.setXYZ(j, attr.getX(j) * (top ? x : w), top ? y : base, attr.getZ(j) * (top ? z : d));
      }
      // Leave the two armholes open above the chest stripe.
      if (armholes) {
        const index = geometry.getIndex()!;
        geometry.setIndex(Array.from(index.array).filter((_, i) => [0, 5, 6, 11].includes(Math.floor(i / 6))));
      }
      add(geometry, tint);
    }
  }
  // Revolve a radial cross section around the axle.
  function band(tint: number, ...points: [radius: number, offset: number][]) {
    add(new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), 64).rotateZ(-Math.PI / 2), tint);
  }
  // The wordmark, wrapped three times onto each face.
  function tempo(side: number, color: number) {
    const letters = wordmark();
    const pos = letters.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const angle = (pos.getX(i) + y * 0.14 - 31) * 0.021;
      const r = 0.249 + y * 0.0061;
      pos.setXYZ(i, 0.017, r * Math.cos(angle), -r * Math.sin(angle));
    }
    if (side < 0) letters.rotateY(Math.PI);
    for (let n = 0; n < 3; n++) add(letters.clone().rotateX((n - 0.19) * tau / 3), color);
    letters.dispose();
  }
  function blade(tint: Paint, a: Point, b: Point, width: number, depth: number, taper = 1) {
    const axis = new V(...b).sub(new V(...a));
    const center = new V(...a).addScaledVector(axis, 0.5);
    const geometry = new THREE.CylinderGeometry(taper, 1, axis.length(), 8, segments(tint, axis.length()))
      .scale(width / 2, 1, depth / 2)
      .rotateZ(-Math.asin(axis.x / axis.length()))
      .rotateX(Math.atan2(axis.z, axis.y));
    add(geometry.translate(center.x, center.y, center.z), tint);
  }
  return { oval, tube, ring, profile, band, tempo, blade };
}

function wheel(group: THREE.Group, look: RiderLook, z: number) {
  const rear = z > 0;
  const type = rear ? look.rearWheel : look.frontWheel;
  const rim = new THREE.Color(swatch('rims', look.rims).hex);
  const lettering = new THREE.Color(swatch('wheelLettering', look.wheelLettering).hex);
  const shallow = type === 'standard';
  const inner = shallow ? 0.294 : 0.238;

  const rolling = part(group, ({ band, tempo, tube }) => {
    band(rubber, [0.323, -0.014], [0.331, -0.009], [radius, 0], [0.331, 0.009], [0.323, 0.014]);
    if (!shallow && look.wheelLettering !== 'none') {
      for (const side of [-1, 1]) tempo(side, lettering.getHex());
    }
    tube(graphite, [-0.05, 0, 0], [0.05, 0, 0], 0.019);
    if (type === 'disc') return;
    // The cassette occupies the drive side from 25 mm outwards.
    const count = rear ? 24 : shallow ? 20 : 14;
    if (rear) {
      for (const x of [-0.032, 0.02]) tube(graphite, [x - 0.003, 0, 0], [x + 0.003, 0, 0], 0.029);
    }
    for (let i = 0; i < count; i++) {
      const angle = tau * i / count;
      const flange = angle + (i % 4 < 2 ? 1 : -1);
      const start: Point = rear
        ? [i % 2 ? 0.02 : -0.032, 0.025 * Math.cos(flange), 0.025 * Math.sin(flange)]
        : [i % 2 ? 0.03 : -0.03, 0, 0];
      tube(graphite, start, [0, (inner + 0.004) * Math.cos(angle), (inner + 0.004) * Math.sin(angle)], 0.0012);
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
        face(rim.getHex(), [0.323, 0.014], [0.28, 0.013]);
        const center = look.rims === 'matte' ? 0x252a31 : rim.clone().multiplyScalar(1.32).getHex();
        face(center, [0.28, 0.013], [0.14, 0.021], [0.016, 0.024]);
      } else if (gloss) {
        face(rim.getHex(), [0.323, 0.014], [0.316, 0.0155], [inner + 0.017, 0.013], [inner + 0.006, 0.009], [inner, 0]);
      } else if (shallow) {
        face(rim.getHex(), [0.323, 0.014], [0.307, 0.014], [0.297, 0.009], [inner, 0]);
      } else {
        face(rim.getHex(), [0.323, 0.014], [0.257, 0.012], [0.24, 0.006], [inner, 0]);
      }
    }
  }, gloss);
  rolling.position.set(0, radius, z);
  return rolling;
}

function bicycle(group: THREE.Group, look: RiderLook) {
  const accent = new THREE.Color(swatch('frame', look.frame).hex);
  const base = look.frame === 'midnight-blue' ? new THREE.Color(0x0c1120)
    : accent.clone().multiplyScalar(look.frame === 'white' ? 0.51 : 0.19);
  const enamel = { base, accent };
  const wheels = [wheel(group, look, -0.5), wheel(group, look, 0.5)];
  part(group, ({ tube, oval, ring, blade }) => {
    const bb: Point = [hub.x, hub.y, hub.z];
    const seat: Point = [0, 0.78, 0.247], head: Point = [0, 0.815, -0.34];
    const bend: Point = [0, 0.455, 0.122];
    blade(enamel, bb, [0, 0.47, 0.124], 0.045, 0.098);
    blade(enamel, bend, seat, 0.045, 0.098, 0.72);
    blade(enamel, [0, 0.723, 0.225], head, 0.021, 0.029, 1.5);
    blade(enamel, bb, [0, 0.738, -0.359], 0.052, 0.102, 0.8);
    blade(enamel, [0, 0.665, -0.386], head, 0.05, 0.091);
    oval(black, [0, 0.824, -0.235], [0.022, 0.031, 0.11], 0.14);
    blade(enamel, seat, [0, 0.933, 0.292], 0.025, 0.058);
    oval(black, [0, 0.943, 0.29], [0.078, 0.025, 0.105]);
    oval(black, [0, 0.942, 0.2], [0.035, 0.019, 0.095]);
    for (const side of [-1, 1]) {
      const rear: Point = [0.056 * side, radius, 0.5];
      tube(enamel, rear, [0.027 * side, 0.27, 0.095], 0.01, 0.017);
      const bridge: Point = [side * 0.032, 0.59, 0.254];
      blade(enamel, rear, bridge, 0.014, 0.022, 1.3);
      blade(enamel, bridge, [0, 0.645, 0.202], 0.018, 0.029);
    }
    blade(graphite, [0, 0.39, 0.031], [0, 0.54, 0.077], 0.064, 0.106, 0.85);
    tube(accent.getHex(), [0, 0.534, 0.075], [0, 0.546, 0.079], 0.035);
    tube(black, [0, 0.54, 0.077], [0, 0.568, 0.085], 0.034, 0.018);
    // Rear hydration tucked into the saddle rails.
    blade(black, [0, 0.92, 0.33], [0, 0.936, 0.469], 0.028, 0.025);
    tube(graphite, [0, 0.968, 0.395], [0, 1.008, 0.545], 0.036);
    tube(accent.getHex(), [0, 1.008, 0.545], [0, 1.011, 0.556], 0.036);
    tube(black, [0, 1.011, 0.556], [0, 1.02, 0.59], 0.035, 0.012);
    tube(black, [0.041, hub.y, hub.z], [0.052, hub.y, hub.z], 0.095);
    ring(graphite, [0.047, hub.y, hub.z], 0.096, 0.009);
    tube(steel, [0.025, radius, 0.5], [0.056, radius, 0.5], 0.064, 0.035);
    tube(steel, [0.047, 0.375, hub.z], [0.047, radius + 0.05, 0.5], 0.004);
    tube(steel, [0.047, 0.17, hub.z], [0.047, radius - 0.11, 0.47], 0.004);
    tube(black, [0.055, radius, 0.5], [0.055, radius - 0.11, 0.47], 0.014);
  });
  // Keep the front end and both hand contacts in one steering frame.
  const fork = new THREE.Group();
  group.add(fork);
  fork.add(wheels[0]);
  const pivot = new V(0, 0.815, -0.34);
  const steerAxis = new V(0, 0.15, 0.046).normalize();
  part(fork, ({ tube, oval, blade }) => {
    const head: Point = [0, 0.815, -0.34];
    tube(black, head, [0, 0.88, -0.32], 0.019);
    tube(black, [0, 0.88, -0.32], [0, 0.9, -0.425], 0.019);
    tube(black, [-0.2, 0.9, -0.425], [0.2, 0.9, -0.425], 0.016);
    for (const side of [-1, 1]) {
      const mount: Point = [side * pad.x, 0.9, -0.425];
      tube(graphite, mount, [side * pad.x, pad.y, pad.z], 0.013);
      oval(black, [side * pad.x, pad.y, pad.z], [0.052, 0.014, 0.068]);
      const extension: Point = [side * aeroGrip.x, 0.963, -0.585];
      tube(graphite, mount, extension, 0.012);
      tube(black, extension, [side * aeroGrip.x, aeroGrip.y, aeroGrip.z], 0.015);
      const tip: Point = [side * 0.0432, 0.4395, -0.464];
      blade(enamel, [side * 0.048, radius, -0.5], tip, 0.016, 0.034, 1.24);
      blade(enamel, tip, [side * 0.032, 0.686, -0.38], 0.0198, 0.0422, 1.45);
      const x = side * 0.2;
      tube(black, [x, 0.9, -0.425], [x, 0.907, -0.51], 0.017);
      tube(black, [x, 0.907, -0.51], [x, 0.84, -0.525], 0.017);
      tube(black, [x, 0.84, -0.525], [x, 0.786, -0.479], 0.017);
      tube(black, [x, 0.786, -0.479], [x, 0.77, -0.385], 0.017);
      tube(graphite, [x, 0.887, -0.506], [x, 0.944, -0.542], 0.026, 0.018);
      tube(steel, [x, 0.913, -0.548], [x, 0.8, -0.552], 0.009);
    }
  });
  function steer(angle: number) {
    fork.quaternion.setFromAxisAngle(steerAxis, angle);
    fork.position.copy(pivot).applyQuaternion(fork.quaternion).negate().add(pivot);
  }
  return { wheels, fork, steer };
}

function curve(y: number) {
  return 0.041 * Math.sin(Math.PI * THREE.MathUtils.clamp((y - 0.07) / 0.48, 0, 1));
}

// Use the same cut for the torso, pocket seams and both sides of each armhole.
function jerseyWidth(y: number) {
  const waist = THREE.MathUtils.smoothstep(y, 0.04, 0.205);
  const chest = THREE.MathUtils.smoothstep(y, 0.205, 0.36);
  return 1.065 - 0.215 * waist + 0.044 * chest;
}

function sleeve(group: THREE.Group, side: number, kit: Kit, female: boolean) {
  const rim = (i: number, y: number, w: number, d: number) =>
    new V(side * w * Math.sin(i * tau / 12), y, curve(y) + d * Math.cos(i * tau / 12));
  const opening = [
    rim(1, 0.49, 0.188, 0.113),
    ...[1, 2, 3, 4, 5].map(i => rim(i, 0.418, 0.175, 0.124)),
    rim(5, 0.49, 0.188, 0.113),
    ...[5, 4, 3, 2, 1].map(i => rim(i, 0.57, 0.068, 0.067)),
  ];
  // Cross sections in millimetres, from the shoulder blade around the armpit.
  const cap = [
    [143, 485, 102], [140, 444, 99], [167, 419, 63], [174, 408, 6],
    [151, 413, -35], [118, 431, -67], [113, 484, -77], [111, 524, -64],
    [133, 544, -38], [134, 548, 7], [135, 542, 51], [138, 521, 82],
  ].map(([x, y, z]) => new V(side * x, y, z).multiplyScalar(0.001));
  const shoulder = [
    [206, 476, 54], [195, 442, 63], [179, 413, 47], [162, 399, 1],
    [144, 416, -39], [129, 447, -68], [127, 485, -78], [142, 514, -67],
    [168, 529, -43], [176, 533, -13], [187, 523, 14], [198, 502, 41],
  ].map(([x, y, z]) => new V(side * x, y, z).multiplyScalar(0.001));
  const armScale = female ? 0.87 : 1;
  if (female) {
    for (const point of [...opening, ...cap, ...shoulder]) point.x *= jerseyWidth(point.y);
  }
  // Duplicate rings at the stripe and hem to keep the colours crisp with indexed faces.
  const bands = [
    [0.081, 0.057, kit.yoke], [0.124, 0.052, kit.yoke], [0.164, 0.05, kit.yoke],
    [0.164, 0.05, kit.sleeveStripe], [0.193, 0.048, kit.sleeveStripe], [0.193, 0.048, kit.yoke], [0.211, 0.047, kit.yoke],
    [0.211, 0.047, skin], [0.237, 0.046, skin], [0.279, 0.037, skin], [0.303, 0.036, skin],
  ];
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array((4 + bands.length) * 36), 3);
  geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage));
  const index: number[] = [], colors: number[] = [];
  for (let row = 0; row < 4 + bands.length; row++) {
    const color = new THREE.Color(bands[row - 4]?.[2] ?? kit.yoke);
    for (let i = 0; i < 12; i++) {
      colors.push(color.r, color.g, color.b);
      if (!row || (row > 4 && bands[row - 4][0] === bands[row - 5][0])) continue;
      const a = (row - 1) * 12 + i, b = (row - 1) * 12 + (i + 1) % 12;
      index.push(a, b, a + 12, b, b + 12, a + 12);
    }
  }
  geometry.setIndex(side > 0 ? index : index.reverse());
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true }));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.rider = true;
  group.add(mesh);

  const lateral = new V(side, 0, 0), axis = new V(), root = new V(), normal = new V(), p = new V();
  const rotation = new THREE.Quaternion(), inverse = new THREE.Quaternion();
  const circle = opening.map((_, i) => new V(0, -Math.sin(i * tau / 12), Math.cos(i * tau / 12)));
  function put(row: number, i: number, v: THREE.Vector3) {
    position.setXYZ(row * 12 + i, v.x, v.y, v.z);
  }
  opening.forEach((v, i) => put(0, i, v));

  // Transport the sleeve frame from the chest outward so lifting an arm never twists the cuff.
  function fit(body: THREE.Mesh, start: THREE.Vector3, joint: THREE.Vector3, aero: number) {
    inverse.copy(body.quaternion).invert();
    root.copy(start).sub(body.position).applyQuaternion(inverse);
    axis.subVectors(joint, start).applyQuaternion(inverse);
    const stretch = axis.length() / 0.303;
    axis.normalize();
    rotation.setFromUnitVectors(lateral, axis);
    mesh.position.copy(body.position);
    mesh.quaternion.copy(body.quaternion);
    const lift = THREE.MathUtils.smoothstep(axis.x * side, 0.42, 0.91);
    for (let i = 0; i < 12; i++) {
      // Round the top of the shoulder as the arms reach for the aero bars.
      const round = aero * Math.max(0, Math.sin((i - 6) * tau / 12));
      put(1, i, p.copy(cap[i]).add(normal.set(side * 0.022, -0.02, -0.01).multiplyScalar(round)));
      normal.copy(circle[i]).applyQuaternion(rotation);
      p.copy(root).addScaledVector(normal, 0.062 * armScale).addScaledVector(axis, 0.029);
      p.lerp(shoulder[i], (1 - lift) * (0.85 - 0.21 * aero));
      put(2, i, p.lerp(cap[i], 0.1 * aero));
      p.copy(root).addScaledVector(normal, 0.06 * armScale).addScaledVector(axis, 0.043);
      put(3, i, p.lerp(shoulder[i], 0.28 * (1 - lift)));
      for (let j = 0; j < bands.length; j++) {
        const [y, r] = bands[j];
        put(j + 4, i, p.copy(root).addScaledVector(axis, y * stretch).addScaledVector(normal, r * armScale));
      }
    }
    position.needsUpdate = true;
  }
  return Object.assign(mesh, { fit });
}

function rider(group: THREE.Group, kit: Kit, female: boolean) {
  const body = part(group, ({ profile, oval, tube }) => {
    oval(kit.shorts, [0, 0.012, 0], [0.158, 0.135, 0.124]);
    profile([0.04, 0.145, 0.111, kit.shorts], [0.1, 0.145, 0.117, kit.shorts], [0.12, 0.144, 0.117, kit.hem],
      [0.2, 0.138, 0.107, kit.base], [0.32, 0.154, 0.116, [kit.base, kit.yoke]], [0.334, 0.157, 0.117, kit.line],
      [0.35, 0.16, 0.119, kit.yoke], [0.418, 0.175, 0.124, kit.yoke], [0.49, 0.188, 0.113, kit.yoke, true],
      [0.57, 0.068, 0.067, kit.yoke, true]);
    tube(kit.collar, [0, 0.55, 0], [0, 0.588, 0], 0.077, 0.07);
    for (const side of [-1, 1]) {
      tube(kit.pocket, [0, 0.229, 0.115], [side * 0.054, 0.229, 0.105], 0.005);
      tube(kit.pocket, [side * 0.054, 0.229, 0.105], [side * 0.113, 0.229, 0.067], 0.005);
      tube(kit.pocket, [side * 0.043, 0.229, 0.107], [side * 0.043, 0.12, 0.112], 0.004);
    }
    tube(kit.tab, [-0.021, 0.152, 0.115], [0.021, 0.152, 0.115], 0.006);
  });
  // Curve the jersey and its seams together from the lower back to the shoulders.
  const torso = body.geometry.getAttribute('position');
  for (let i = 0; i < torso.count; i++) {
    const y = torso.getY(i);
    let z = torso.getZ(i);
    if (female) {
      torso.setX(i, torso.getX(i) * jerseyWidth(y));
      // The front panel gains depth through the chest and tapers back into the armholes.
      if (z < 0) z *= 1 + 0.16 * Math.sin(Math.PI * THREE.MathUtils.clamp((y - 0.2) / 0.218, 0, 1));
    }
    torso.setZ(i, z + curve(y));
  }
  body.geometry.computeVertexNormals();
  const throat = neck();
  if (female) throat.scale.set(0.86, 1, 0.9);
  body.add(throat);
  const head = part(group, ({ oval, tube }) => {
    oval(hair, [0, 0.016, 0.051], [0.085, 0.078, 0.064]);
    if (female) oval(0x583527, [0, -0.018, 0.058], [0.078, 0.056, 0.061]);
    for (const side of [-1, 1]) {
      oval(eyeWhite, [side * 0.034, -0.014, -0.073], [0.016, 0.015, 0.016]);
      oval(iris, [side * 0.034, -0.0135, -0.0878], [0.0074, 0.0074, 0.002]);
      tube(pupil, [side * 0.034, -0.0135, -0.089], [side * 0.034, -0.0135, -0.091], 0.0038);
      tube(white, [side * 0.034 + 0.002, -0.011, -0.091], [side * 0.034 + 0.002, -0.011, -0.092], 0.0012);
      const buckle: Point = [side * (female ? 0.064 : 0.07), -0.082, -0.016];
      tube(ink, [side * 0.09, -0.02, -0.02], buckle, 0.0035);
      tube(ink, [side * 0.088, -0.03, 0.045], buckle, 0.0035);
      const jaw: Point = [side * (female ? 0.041 : 0.044), female ? -0.108 : -0.113, -0.034];
      tube(ink, buckle, jaw, 0.0035);
      tube(ink, jaw, [0, female ? -0.124 : -0.129, -0.049], 0.0035);
    }
  });
  head.add(face(female), helmet(kit.helmet), visor());
  return { body, head };
}

function limbs(group: THREE.Group, side: number, kit: Kit, female: boolean) {
  const crank = part(group, ({ tube, blade }) => {
    tube(graphite, [0, 0, 0], [side * 0.009, 0, 0], 0.026);
    blade(graphite, [0, 0, 0], [0, 0.172, 0], 0.019, 0.04, 0.7);
    tube(graphite, [0, 0.172, 0], [side * 0.068, 0.172, 0], 0.013);
  });
  crank.position.set(side * 0.064, hub.y, hub.z);
  const shoe = cyclingShoe(group, side, kit.shoes);
  const thigh = part(group, ({ profile, oval }) => {
    oval(kit.shorts, [0, 0, 0], [0.083, 0.092, 0.091]);
    profile([0, 0.082, 0.09, kit.shorts], [0.118, 0.085, 0.094, kit.shorts], [0.28, 0.068, 0.079, kit.shorts],
      [0.315, 0.066, 0.075, kit.thighHem], [0.37, 0.059, 0.066, skin], [0.45, 0.05, 0.052, skin]);
  });
  const shin = part(group, ({ profile, oval }) => {
    oval(skin, [0, 0, 0], [0.052, 0.055, 0.056]);
    profile([0, 0.05, 0.051, skin], [0.123, 0.057, 0.064, skin], [0.224, 0.046, 0.048, skin],
      [0.251, 0.045, 0.046, kit.socks], [0.264, 0.044, 0.045, kit.socks], [0.39, 0.034, 0.036, kit.socks],
      [0.457, 0.038, 0.04, kit.socks]);
    oval(kit.socks, [0, 0.44, 0], [0.036, 0.039, 0.038]);
  });
  const arm = sleeve(group, side, kit, female);
  const forearm = part(group, ({ profile, oval }) => {
    oval(skin, [0, 0, 0], [0.037, 0.041, 0.038]);
    profile([0, 0.036, 0.037, skin], [0.056, 0.043, 0.045, skin], [0.104, 0.04, 0.042, skin],
      [0.186, 0.030, 0.033, skin], [0.255, 0.027, 0.029, skin],
      [0.287, 0.032, 0.033, ink]);
    oval(ink, [0, 0.278, 0], [0.031, 0.021, 0.032]);
  });
  if (female) forearm.scale.set(0.87, 1, 0.87);
  return { side, crank, shoe, thigh, shin, arm, forearm, hand: riderHand(side, ink, skin) };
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

export function createCyclist(look: RiderLook = defaultLook) {
  const kit = kitColors(look);
  const female = look.body === 'female';
  const shoulder = female ? 0.148 : 0.166;
  const group = new THREE.Group();
  const frame = new THREE.Group();
  group.add(frame);
  const { wheels, fork, steer } = bicycle(frame, look);
  const stop = roadsidePose(frame, fork, shoulder);
  const contacts = wheels.map((wheel) => new V(0, 0, wheel.position.z));
  const travel = [0, 0];
  const axle = new V(), rolling = new V();
  let preparation = 0, pushOff = 0;
  const { body, head } = rider(group, kit, female);
  const fitHair = female ? braid(body, head) : null;
  const sides = [-1, 1].map((side) => limbs(group, side, kit, female));
  for (const { crank } of sides) frame.add(crank);
  for (const { hand } of sides) group.add(hand.mesh);
  const grip = poses.hoods.grip.clone();
  let pedalling = 0, aero = 0, hood = 1, drop = 0;
  let phase = Math.PI / 2, angle = poses.hoods.angle, standing = 0, time = 0;

  const axis = new V(), bend = new V(), joint = new V(), start = new V(), end = new V();
  const down = new V(0, -1, 0), flip = new THREE.Quaternion(1, 0, 0, 0);
  function orient(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, length: number) {
    axis.subVectors(to, from);
    mesh.position.copy(from);
    mesh.scale.y = axis.length() / length;
    // Measured from straight down, where legs and arms hang, so they never spin there.
    mesh.quaternion.setFromUnitVectors(down, axis.normalize()).multiply(flip);
  }
  // Solve the two segments in the plane through their endpoints and the bend direction.
  function solveJoint(a: number, b: number, support = 0) {
    axis.subVectors(end, start);
    const d = axis.length();
    axis.normalize();
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    joint.copy(start).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
    // The pads carry the elbows in the aero pose, even as the shoulders move.
    if (support) {
      joint.x += (Math.sign(end.x) * pad.x - joint.x) * support;
      joint.y += (pad.y + (female ? 0.047 : 0.052) - joint.y) * support;
      joint.z += (pad.z - joint.z) * support;
    }
  }

  function update(position: RiderPosition, cadenceRpm: number, distanceM: number, dt: number, paused = false, state = riding, slowing = false) {
    time += dt;
    const pose = poses[paused ? 'tops' : position];
    const blend = 1 - Math.exp(-7 * dt);
    grip.lerp(pose.grip, blend);
    aero += (Number(!paused && (position === 'drops' || position === 'tuck')) - aero) * blend;
    hood += (Number(pose === poses.hoods || pose === poses.standing) - hood) * blend;
    drop += (Number(pose === poses.sprint) - drop) * blend;
    // After a remount, settle on the saddle before lowering into the ride position.
    angle += ((paused ? 40.5 : pose.angle) - angle) * blend * (1 - 0.8 * pushOff);
    standing += (Number(!paused && (position === 'standing' || position === 'sprint')) - standing) * blend;
    const { seconds } = state;
    preparation += (Number((slowing || paused) && !state.returning) - preparation) * blend;
    steer(stop.update(state, time, preparation));
    wheels.forEach((wheel, i) => {
      axle.copy(wheel.position);
      rolling.set(0, 0, -1);
      if (i === 0) {
        axle.applyQuaternion(fork.quaternion).add(fork.position);
        rolling.applyQuaternion(fork.quaternion);
      }
      axle.applyQuaternion(frame.quaternion).add(frame.position);
      axle.z -= distanceM;
      rolling.applyQuaternion(frame.quaternion).setY(0).normalize();
      travel[i] += axle.dot(rolling) - contacts[i].dot(rolling);
      contacts[i].copy(axle);
      wheel.rotation.x = -travel[i] / radius;
    });
    if (state.returning) pushOff = 1 - THREE.MathUtils.smoothstep(seconds, 0.12, 0.89);
    if (!paused) pushOff *= Math.exp(-dt * 1.55);
    if (cadenceRpm >= 1 && !paused) phase = (phase + cadenceRpm * tau * dt / 60) % tau;
    else if (paused) {
      const drive = 0.91 + (state.returning ? 2.49 * (1 - THREE.MathUtils.smoothstep(seconds, 0.11, 0.81)) : 0);
      phase += Math.atan2(Math.sin(drive - phase), Math.cos(drive - phase)) * blend;
    } else phase += (Math.round((phase - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2 - phase) * blend;

    // Let the shoulders counter the hips slightly, with more weight transfer out of the saddle.
    pedalling += (Number(!paused && cadenceRpm >= 1) - pedalling) * blend;
    const pull = Math.sin(phase - 0.24) * pedalling;
    const sway = Math.sin(phase) * pedalling * (0.007 + standing * 0.042);
    const lift = standing * (0.087 - 0.026 * Math.cos(phase * 2));
    body.position.set(sway, 1.035 + lift - 0.004 * Math.cos(phase * 2), 0.258 - standing * 0.143);
    body.rotation.set(-angle * Math.PI / 180, 0, -sway * 0.95, 'ZXY');
    body.rotateY(-pull * (0.026 + standing * 0.046));
    head.rotation.set(0.05 - angle * 0.004 - 0.21 * aero, 0, 0);
    body.position.y += 0.06 * pushOff;
    body.position.z -= 0.205 * pushOff;
    if (seconds || preparation > 0.001) stop.torso(body, head, time);
    // Tuck the head down between the shoulders on the aero bars.
    head.position.set(0, 0.708 - aero * 0.03, -0.008 - aero * 0.062).applyQuaternion(body.quaternion).add(body.position);
    fitHair?.();

    for (const { side, crank, shoe, thigh, shin, arm, forearm, hand } of sides) {
      const stroke = phase + (side < 0 ? Math.PI : 0);
      crank.rotation.x = -stroke;
      shoe.position.set(side * 0.11, hub.y + 0.172 * Math.cos(stroke), hub.z - 0.172 * Math.sin(stroke));
      shoe.rotation.x = -0.16 + 0.14 * Math.sin(stroke) - standing * 0.17;
      bend.set(side * 0.04, 0, -1);
      shoe.rotation.set(shoe.rotation.x, 0, 0, 'XYZ');
      if (seconds) {
        shoe.position.applyQuaternion(frame.quaternion);
        shoe.rotation.z = side > 0 ? frame.rotation.z * (1 - THREE.MathUtils.smoothstep(seconds, 1.2, 1.55)) : 0;
      } else shoe.rotation.z = 0;
      if (seconds || preparation > 0.001) stop.foot(shoe, side, bend, body);
      start.copy(body.position);
      start.x += side * 0.081;
      if (seconds) stop.hip(start, side, body);
      end.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion).add(shoe.position);
      solveJoint(0.45, 0.44);
      orient(thigh, start, joint, 0.45);
      orient(shin, joint, end, 0.44);

      start.set(side * (shoulder - 0.014 * aero), 0.498, 0.014).applyQuaternion(body.quaternion).add(body.position);
      end.set(side * grip.x, grip.y, grip.z);

      // The loaded elbow opens a little while the opposite arm relaxes. Grips stay fixed.
      const load = side * pull * (0.03 + standing * 0.045);
      bend.set(side * (0.32 + load), -0.45 + load, 1);
      const free = seconds ? stop.hand(end, side, body, bend) : 0;
      solveJoint(0.303, 0.316, aero);
      arm.fit(body, start, joint, aero);
      orient(forearm, joint, end, 0.316);
      const contact = seconds ? stop.contactPoint : grip;
      const onHood = seconds ? (1 - aero - drop) * THREE.MathUtils.smoothstep(-contact.z, 0.44, 0.505) : hood;
      hand.fit(end, forearm, frame, fork, body, contact, onHood, aero, drop, free);
    }
  }

  update('hoods', 0, 0, 0);
  return { group, frame, update };
}
