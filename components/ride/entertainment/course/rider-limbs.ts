import * as T from 'three';
import { bell, bridge, profile, rings, skin, type Ring } from './rider-skin';
import { armHole, hipHole, opening, type Kit, type trunk } from './rider-torso';

const tau = Math.PI * 2;
const { smoothstep, clamp } = T.MathUtils;
/** Shortest way round between two angles. */
const apart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Around a limb: 0 is the front of the knee or the point of the elbow, then the outside, back and inside.
const FRONT = 0, OUTSIDE = Math.PI / 2, BACK = Math.PI, INSIDE = 1.5 * Math.PI;

/** Muscles and bones raised above the plain rings: distance along the limb, angle, height, length and spread. */
type Relief = [at: number, angle: number, height: number, length: number, spread: number][];

type Limb = { radii: ReturnType<typeof profile>; relief: Relief };

/** Offset from the middle of the limb, x to the outside and z to the front. */
function section({ radii, relief }: Limb, at: number, angle: number, lift: number, out: T.Vector2) {
  let extra = lift;
  for (const [place, around, height, length, spread] of relief) {
    extra += height * bell(at - place, length) * bell(apart(angle, around), spread);
  }
  const sin = Math.sin(angle), cos = Math.cos(angle);
  return out.set(radii(at, 1) + (radii(at, 3) + extra) * sin, radii(at, 2) + (radii(at, 4) + extra) * cos);
}

// Columns: place, shift to the outside, shift to the front, half width, half depth.
// Both shorts rings the thigh is measured by stay centred on the bone.
const thighShape: Limb = {
  radii: profile([
    [0.105, 0, 0, 0.0815, 0.0935], [0.118, 0, 0, 0.082, 0.094], [0.131, 0.0003, 0.0005, 0.082, 0.0935], [0.17, 0.003, 0.004, 0.081, 0.0905],
    [0.215, 0.003, 0.005, 0.077, 0.086], [0.26, 0.0015, 0.003, 0.071, 0.0805], [0.3, 0, 0.0004, 0.0655, 0.0755], [0.315, 0, 0, 0.0635, 0.0735],
  ]),
  relief: [],
};

// The bare leg and the sock, measured from the knee.
const legShape: Limb = {
  radii: profile([
    [-0.16, 0, 0, 0.062, 0.073], [-0.135, 0, 0, 0.0605, 0.0705], [-0.1, 0, 0.0005, 0.057, 0.0655], [-0.065, 0, 0.002, 0.0525, 0.058],
    [-0.03, 0, 0.003, 0.0495, 0.052], [0, 0, 0, 0.049, 0.0515], [0.03, 0, -0.004, 0.048, 0.052], [0.06, 0, -0.008, 0.049, 0.0545],
    [0.1, -0.0015, -0.0125, 0.0535, 0.0585], [0.135, -0.002, -0.0135, 0.0535, 0.0585], [0.18, -0.001, -0.0105, 0.0475, 0.052],
    [0.225, 0, -0.007, 0.0405, 0.0445], [0.27, 0, -0.0045, 0.0355, 0.039], [0.32, 0, -0.0025, 0.0315, 0.0355], [0.365, 0, -0.0015, 0.0295, 0.034],
    [0.4, 0, -0.001, 0.0305, 0.0355], [0.44, 0, 0, 0.0315, 0.038], [0.462, 0, 0.002, 0.029, 0.036],
  ]),
  relief: [
    // Teardrop above the inside of the knee, the outer thigh and the hamstring tendons.
    [-0.07, INSIDE + 0.75, 0.0055, 0.032, 0.5], [-0.105, OUTSIDE - 0.55, 0.0035, 0.04, 0.5],
    [-0.035, OUTSIDE + 0.8, 0.0035, 0.045, 0.3], [-0.035, INSIDE - 0.8, 0.0035, 0.045, 0.3],
    // Kneecap, its tendon and where that meets the shin.
    [-0.006, FRONT, 0.0055, 0.024, 0.48], [0.055, FRONT, 0.0035, 0.018, 0.28],
    // The inner head of the calf is the larger and sits lower. The shin bone runs down the front.
    [0.118, BACK + 0.55, 0.0075, 0.05, 0.55], [0.1, BACK - 0.6, 0.005, 0.045, 0.5], [0.15, FRONT - 0.15, 0.003, 0.085, 0.3],
    // Heel cord and ankle bones.
    [0.39, BACK, 0.003, 0.05, 0.35], [0.425, OUTSIDE, 0.004, 0.016, 0.45], [0.418, INSIDE, 0.0045, 0.017, 0.45],
  ],
};

// The bare arm, measured from the elbow.
const armShape: Limb = {
  radii: profile([
    [-0.125, 0, 0, 0.0425, 0.0435], [-0.09, 0, 0, 0.042, 0.0435], [-0.055, 0, 0.001, 0.0395, 0.0405], [-0.025, 0, 0.002, 0.038, 0.0365],
    [0, 0, 0.001, 0.0385, 0.035], [0.03, 0, -0.002, 0.0415, 0.0385], [0.065, 0, -0.002, 0.043, 0.041], [0.105, 0, -0.001, 0.0395, 0.039],
    [0.16, 0, 0, 0.0325, 0.0335], [0.21, 0, 0, 0.0285, 0.0295], [0.255, 0, 0, 0.027, 0.0275], [0.3, 0, 0, 0.0285, 0.0285],
  ]),
  relief: [
    // Triceps, biceps, elbow point and the two forearm muscles beside it.
    [-0.1, FRONT, 0.003, 0.045, 0.6], [-0.09, BACK, 0.003, 0.04, 0.6], [-0.002, FRONT, 0.005, 0.016, 0.4],
    [0.045, OUTSIDE + 0.2, 0.004, 0.04, 0.55], [0.055, INSIDE - 0.2, 0.003, 0.045, 0.55],
  ],
};

const outlines = new Map<string, Float32Array>();
/** The straight limb. Its rings never depend on the kit, so every rider of one build shares them. */
function outline(shape: Limb, list: Ring[], columns: number, side: number, slim: number) {
  const key = `${shape === legShape}:${side}:${slim}:${list.length}`;
  let flat = outlines.get(key);
  if (flat) return flat;
  outlines.set(key, flat = new Float32Array(list.length * columns * 2));
  const p = new T.Vector2();
  list.forEach(({ at, lift = 0 }, row) => {
    for (let i = 0; i < columns; i++) {
      section(shape, at, i * tau / columns, lift, p);
      flat[(row * columns + i) * 2] = side * p.x * slim;
      flat[(row * columns + i) * 2 + 1] = p.y * slim;
    }
  });
  return flat;
}

/**
 * One skin over a bending joint, in the frame of the lower bone: y runs down the bone and z to the
 * outside of the bend. `reach` is how far from the joint the bone starts to turn.
 */
function hinge(shape: Limb, list: Ring[], columns: number, side: number, slim: number, reach: number) {
  const surface = skin(list, columns, side < 0);
  const { position, mesh } = surface;
  const flat = outline(shape, list, columns, side, slim);
  // Rings beyond the bend never move again.
  const moving = list.findIndex(({ at }) => at > reach);
  const fixed = moving + 1;
  let last = NaN;
  function bend(angle: number) {
    if (Math.abs(angle - last) < 1e-5) return;
    const rows = Number.isNaN(last) ? list.length : moving;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    // Cutting the corner moves the bone inwards. The kneecap and elbow stay out where the bones meet.
    const corner = reach / 2 * Math.sin(angle / 2);
    for (let row = 0; row < rows; row++) {
      const { at } = list[row];
      let y = at, z = 0, ys = 0, zc = 1, near = 0;
      if (at < reach) {
        const v = clamp((at + reach) / (2 * reach), 0, 1), u = 1 - v, over = Math.min(0, at + reach) - reach * u * u;
        y = over * cos + reach * v * v;
        z = over * sin;
        const ty = u * cos + v, tz = u * sin, size = Math.hypot(ty, tz) || 1;
        ys = tz / size;
        zc = ty / size;
        near = 4 * u * v;
      }
      for (let i = 0; i < columns; i++) {
        const k = row * columns + i;
        let depth = flat[k * 2 + 1];
        // Fill the outside of the bend, and let the soft inside give way instead of folding over itself.
        const facing = Math.cos(i * tau / columns);
        if (facing > 0) depth += corner * near * near * facing;
        else depth *= 1 - 0.3 * near * Math.sin(angle / 2) ** 3;
        position.setXYZ(k, flat[k * 2], y - ys * depth, z + zc * depth);
      }
    }
    surface.shade(0, Number.isNaN(last) ? list.length : fixed);
    last = angle;
  }
  bend(0);
  return { mesh, bend };
}

/** Everything below the shorts: the knee, calf and sock in one skin. */
export function lowerLeg(kit: Kit, skinTint: number, side: number, female: boolean) {
  // The rim faces up into the sun. Shade it, or a white sock gets a glowing edge.
  const cuff = new T.Color(kit.socks).multiplyScalar(0.55);
  const list = [
    ...rings(-0.16, -0.055, 9, skinTint), ...rings(-0.047, 0.065, 17, skinTint), ...rings(0.078, 0.262, 14, skinTint),
    { at: 0.25, tint: cuff, lift: -0.001, edge: true }, { at: 0.2501, tint: cuff, lift: 0.0014 },
    { at: 0.2502, tint: kit.socks, lift: 0.0014, edge: true },
    ...rings(0.262, 0.462, 14, kit.socks, 0.0012),
  ];
  return hinge(legShape, list, 28, side, female ? 0.94 : 1, 0.062);
}

/** The bare arm from inside the sleeve over the elbow to the glove. */
export function lowerArm(glove: number, skinTint: number, side: number, female: boolean) {
  const list = [
    ...rings(-0.125, 0.06, 19, skinTint), ...rings(0.075, 0.27, 12, skinTint),
    { at: 0.262, tint: glove, lift: -0.001, edge: true }, { at: 0.2621, tint: glove, lift: 0.002 },
    { at: 0.2622, tint: glove, lift: 0.002, edge: true }, { at: 0.28, tint: glove, lift: 0.002 }, { at: 0.296, tint: glove, lift: -0.006 },
  ];
  return hinge(armShape, list, 22, side, female ? 0.87 : 1, 0.046);
}

type Bone = T.Mesh;
/** Turns a seam or a single direction on the trunk with the lower spine. */
export type Spine = (point: T.Vector3, ...directions: T.Vector3[]) => void;

/** Moves a seam from the trunk into the frame of a limb. */
function carrier(seam: ReturnType<typeof opening>) {
  const moved = { points: seam.points.map((v) => v.clone()), normals: seam.normals.map((v) => v.clone()), leave: seam.leave.map((v) => v.clone()) };
  const turn = new T.Quaternion(), shift = new T.Vector3();
  return { moved, carry(body: Bone, limb: Bone, spine?: Spine) {
    turn.copy(limb.quaternion).invert();
    shift.copy(body.position).sub(limb.position).applyQuaternion(turn);
    turn.multiply(body.quaternion);
    seam.points.forEach((point, i) => {
      const p = moved.points[i].copy(point), n = moved.normals[i].copy(seam.normals[i]), t = moved.leave[i].copy(seam.leave[i]);
      spine?.(p, n, t);
      p.applyQuaternion(turn).add(shift);
      n.applyQuaternion(turn);
      t.applyQuaternion(turn);
    });
    return moved;
  } };
}

/** One leg of the shorts, from the lower back over the seat and hip to the hem, in the frame of the thigh. */
export function shortsLeg(shape: ReturnType<typeof trunk>, kit: Kit, side: number, female: boolean) {
  const columns = 32, last = 18, start = 0.118;
  const list: Ring[] = [
    ...Array.from({ length: last }, (_, i) => ({ at: i - 100, tint: kit.shorts })),
    ...rings(start, 0.28, 9, kit.shorts), { at: 0.28, tint: kit.thighHem }, { at: 0.298, tint: kit.thighHem }, { at: 0.315, tint: kit.thighHem },
  ];
  const surface = skin(list, columns, side < 0);
  // Close the leg inside the hips, so it is a solid body like the thigh in it.
  const index = Array.from(surface.mesh.geometry.getIndex()!.array);
  for (let i = 1; i < columns - 1; i++) index.push(0, ...(side < 0 ? [i, i + 1] : [i + 1, i]));
  surface.mesh.geometry.setIndex(index);
  const p = new T.Vector2();
  const at = (y: number, i: number, lift = 0) => {
    section(thighShape, y, i * tau / columns, lift, p);
    return new T.Vector3(side * p.x, y, p.y);
  };
  for (let row = last; row < list.length; row++) for (let i = 0; i < columns; i++) {
    const v = at(list[row].at, i, list[row].lift);
    surface.position.setXYZ(row * columns + i, v.x, v.y, v.z);
  }
  // The crotch meets the inner thigh, the front of the waist the front of the thigh, and the seat the back.
  const seam = opening(shape, side, columns, hipHole, (angle) => [Math.cos(angle), Math.sin(angle) - hipHole.tilt * Math.max(0, Math.cos(angle))]);
  const { moved, carry } = carrier(seam);
  const arrive = Array.from({ length: columns }, (_, i) => at(start + 0.012, i).sub(at(start - 0.012, i)).normalize());
  const angles = arrive.map((_, i) => i * tau / columns);
  const inner = angles.map((a) => smoothstep(-Math.sin(a), 0.3, 0.95));
  const seat = angles.map((a) => bell(apart(a, BACK - 0.25), 0.85));
  const hip = angles.map((a) => bell(apart(a, OUTSIDE), 0.8));
  const swell = angles.map((_, i) => (female ? 0.017 : 0.012) * seat[i] + (female ? 0.006 : 0.002) * hip[i]);
  const tension = angles.map((_, i) => 1 + 0.2 * seat[i] - 0.3 * inner[i] - 0.45 * bell(apart(angles[i], FRONT), 0.9));
  let done = false;
  function fit(body: Bone, thigh: Bone, spine?: Spine) {
    carry(body, thigh, spine);
    // The crotch turns down into the inner thigh, but always leaves sideways: a folded leg would turn it inside out.
    for (let i = 0; i < columns; i++) if (inner[i]) moved.leave[i].lerp(arrive[i], 0.4 * inner[i]).normalize();
    bridge(surface, last, moved, arrive, { tension, swell, limit: start });
    if (!done) surface.shade(last);
    else surface.shade(last, last + 1);
    done = true;
  }
  return { mesh: surface.mesh, fit };
}

/** The jersey sleeve, in the frame of the trunk, from the shoulder blade and chest to the hem. */
export function sleeve(shape: ReturnType<typeof trunk>, kit: Kit, side: number, female: boolean) {
  const columns = 28, last = 12, scale = female ? 0.87 : 1;
  const radius = profile([[0.07, 0.0585], [0.082, 0.0575], [0.095, 0.0562], [0.124, 0.0525], [0.164, 0.0498], [0.193, 0.0483], [0.211, 0.0476]]);
  const list: Ring[] = [
    ...Array.from({ length: last }, (_, i) => ({ at: i - 100, tint: kit.yoke })), ...rings(0.082, 0.164, 6, kit.yoke),
    { at: 0.164, tint: kit.sleeveStripe }, { at: 0.179, tint: kit.sleeveStripe }, { at: 0.193, tint: kit.sleeveStripe },
    { at: 0.193, tint: kit.yoke }, { at: 0.211, tint: kit.yoke },
    { at: 0.211, tint: kit.yoke, edge: true }, { at: 0.2113, tint: kit.yoke, lift: -0.006 },
  ];
  const surface = skin(list, columns, side < 0);
  surface.mesh.userData.rider = true;
  const seam = opening(shape, side, columns, armHole, (angle) => [-Math.cos(angle), -Math.sin(angle)]);
  const angles = seam.points.map((_, i) => i * tau / columns);
  const circle = angles.map((a) => new T.Vector3(0, -Math.sin(a), Math.cos(a)));
  const swell = angles.map((a) => 0.007 * scale * bell(apart(a, INSIDE), 1));
  const tension = angles.map((a) => 1 - 0.35 * smoothstep(Math.sin(a), 0.2, 1));
  const arrive = circle.map(() => new T.Vector3()), spokes = circle.map(() => new T.Vector3());
  const lateral = new T.Vector3(side, 0, 0), axis = new T.Vector3(), root = new T.Vector3(), p = new T.Vector3();
  const rotation = new T.Quaternion(), inverse = new T.Quaternion();
  // Transport the sleeve frame from the chest outward so lifting an arm never twists the cuff.
  function fit(body: Bone, start: T.Vector3, joint: T.Vector3) {
    inverse.copy(body.quaternion).invert();
    root.copy(start).sub(body.position).applyQuaternion(inverse);
    axis.subVectors(joint, start).applyQuaternion(inverse);
    const stretch = axis.length() / 0.303;
    rotation.setFromUnitVectors(lateral, axis.normalize());
    surface.mesh.position.copy(body.position);
    surface.mesh.quaternion.copy(body.quaternion);
    for (let i = 0; i < columns; i++) spokes[i].copy(circle[i]).applyQuaternion(rotation);
    for (let row = last; row < list.length; row++) {
      const { at, lift = 0 } = list[row], r = (radius(at, 1) + lift) * scale;
      for (let i = 0; i < columns; i++) {
        p.copy(root).addScaledVector(axis, at * stretch).addScaledVector(spokes[i], r);
        surface.position.setXYZ(row * columns + i, p.x, p.y, p.z);
      }
    }
    for (const v of arrive) v.copy(axis);
    surface.shade(last);
    bridge(surface, last, seam, arrive, { tension, swell });
    surface.shade(last, last + 1);
  }
  return Object.assign(surface.mesh, { fit });
}
