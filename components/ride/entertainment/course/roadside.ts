import * as T from 'three';
import { soleRise } from './shoe';
import { walkLength as forward, walkProgress, pushDistance, type riding } from '@/lib/ride/dismount';

const { smoothstep: ease, lerp } = T.MathUtils;
const across = 1.6;
const sole = -0.009;
// Landing stations along the two curves. The inside foot takes the shorter step.
const outbound = [0, 0.146, 0.263, 0.389, 0.517, 0.646, 0.78, 1];
const inbound = [0, 0.137, 0.297, 0.432, 0.547, 0.678, 0.873, 1];
const steps = outbound.length;
const lean = 0.22;

// Ankle passes outboard of the pedal, then above the rear bottle.
const swing = new T.CatmullRomCurve3([
  [0.33, 0.54, 0.15], [0.315, 0.72, 0.42], [0.16, 0.97, 0.67],
  [-0.07, 1.1, 0.776], [-0.35, 0.95, 0.67], [-0.36, 0.55, 0.42], [-0.26, sole + 0.09, 0.18],
].map(([x, y, z]) => new T.Vector3(x, y, z)));
// Remounting, the bent leg swings lower and quicker, just behind the bottle.
const remount = new T.CatmullRomCurve3([
  [0.33, 0.54, 0.15], [0.31, 0.68, 0.42], [0.15, 0.9, 0.7],
  [-0.07, 0.97, 0.8], [-0.33, 0.85, 0.66], [-0.36, 0.52, 0.42], [-0.26, sole + 0.09, 0.18],
].map(([x, y, z]) => new T.Vector3(x, y, z)));

export function reflector() {
  const post = new T.Group();
  function section(y: number, height: number, color: number) {
    const mesh = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, height, 8),
      new T.MeshLambertMaterial({ color, transparent: true }));
    mesh.position.y = y + height / 2;
    post.add(mesh);
    return mesh;
  }
  const stripes = [section(-0.16, 0.91, 0xe5d9bc), section(0.75, 0.14, 0x242936),
    section(0.89, 0.08, 0xff8050), section(0.97, 0.08, 0x242936)];
  // The right hood rests against the near face.
  post.position.set(across + 0.2 * Math.cos(lean) + 0.94 * Math.sin(lean) + 0.092, 0, -forward - 0.54);
  return { post, fade(opacity: number) {
    post.visible = opacity > 0;
    for (const stripe of stripes) stripe.material.opacity = opacity;
  } };
}

export function roadsidePose(bike: T.Group, fork: T.Group) {
  const target = new T.Vector3(), ankle = new T.Vector3();
  let t = 0, stride = 0, release = 0, idle = 0, rock = 0;
  let travel = 0, cross = 0, pivot = 0, contact = 0, lift = 0, clock = 0;
  let direction = 1, advance = 0, support = 0, swingWeight = 0, launch = 0;
  const heading = (u: number) => -direction * Math.atan(6 * across * u * (1 - u) / forward);
  const headingShift = (u: number) => 0.5 * Math.sin(heading(u));
  const rise = (u: number) => 0.5 * (1 - Math.cos(heading(u)));

  function update(state: typeof riding, time: number, preparation: number) {
    t = state.seconds;
    clock = time;
    travel = walkProgress(t);
    direction = state.returning ? -1 : 1;
    advance = state.returning ? 2 * forward * (1 - travel) : 0;
    // Small variations in cadence around the turn, independent of the bike's path.
    stride = steps * travel + 0.11 * Math.sin(3 * Math.PI * travel) * Math.sin(Math.PI * travel);
    if (state.returning) stride += 0.14 * Math.sin(Math.PI * Math.min(1, travel / 0.35)) ** 2;
    cross = ease(t, 1.08, 1.78) - ease(t, 1.85, 2.53);
    pivot = ease(t, 0.79, 1.45) - ease(t, 1.88, 2.53);
    lift = ease(t, 0.75, 1.3) - ease(t, 1.85, 2.25);
    launch = state.returning ? pushDistance(t) : 0;
    support = Math.max(ease(t, 0, 0.8), preparation * 0.18);
    swingWeight = ease(t, 0.45, 1.32) - ease(t, 1.76, 2.55);
    // Trace the rear contact patch. The frame follows its tangent.
    bike.position.set(across * ease(travel, 0, 1) - headingShift(travel), 0, -forward * travel + rise(travel));
    contact = Math.sin(Math.PI * ease(t, 6.14, 6.46));
    const park = ease(t, 5.63, 6.24);
    // Remounting, the frame tips toward the rider while the leg is still swinging.
    const tilt = 0.16 * swingWeight + 0.065 * (ease(t, 0.72, 1.34) - ease(t, 1.8, 2.15))
      + (direction < 0 ? 0.07 * (ease(t, 0.95, 1.4) - ease(t, 2.05, 2.5)) : 0);
    // The lean overshoots a touch into the post and settles back.
    const overshoot = 0.045 * Math.sin(Math.PI * ease(t, 5.95, 6.6));
    bike.rotation.set(0, heading(travel), tilt - lean * park * (1.5 - 0.5 * park) - overshoot, 'YXZ');
    release = ease(t, 6.42, 6.9);
    idle = ease(t, 6.38, 7);
    rock = idle * (0.72 + 0.28 * Math.sin(time * 1.52));
    const rolling = ease(t, 2.45, 2.99) - ease(t, 5.21, 5.75);
    return -0.48 * Math.cos(Math.PI * travel) * rolling - 0.2 * ease(t, 5.75, 6.4);
  }

  function hip(start: T.Vector3, side: number) {
    const seat = direction < 0 ? ease(t, 0.95, 1.4) - ease(t, 1.55, 2.0) : 0;
    // The pelvis pivots on the left leg while the shoulders stay over the bars.
    const turn = 0.63 * pivot;
    start.x += side * 0.081 * (Math.cos(turn) - 1);
    start.z -= side * 0.081 * Math.sin(turn);
    // Roll toward the stance leg: the free hip rises, the loaded one holds.
    start.y += side * 0.022 * lift;
    if (side > 0) start.y += 0.035 * (ease(t, 0.9, 1.32) - ease(t, 1.78, 2.12)) + 0.035 * seat;
  }

  function torso(body: T.Mesh, head: T.Mesh, time: number) {
    const over = ease(t, 0.66, 1.86), stand = ease(t, 1.85, 2.6);
    const push = ease(t, 5.55, 6.18) - release;
    const turn = Math.sin(Math.PI * travel);
    const balance = Math.sin(Math.PI * (stride + 0.19 * direction * turn));
    const drive = ease(launch, 0.06, 0.34);
    const preload = ease(launch, 0, 0.06) - drive;
    const shift = -0.054 * balance + 0.1 * rock;
    const compress = ease(t, 0.34, 0.74) - ease(t, 0.82, 1.31);
    const clearance = 0.058 * (ease(t, 0.8, 1.27) - ease(t, 1.76, 2.1));
    const kneeFlex = 0.043 * cross * ease(t, 1.46, 1.88) + 0.034 * compress;
    const impact = Math.cos(Math.PI * (stride - direction * 0.09));
    const settle = (0.02 + 0.025 * impact * impact) * turn + 0.012 * contact;
    const finalStep = direction < 0 ? Math.sin(Math.PI * Math.min(1, travel / 0.25)) ** 2 : 0;
    const breath = idle * 0.006 * Math.sin(time * 3);
    const x = bike.position.x + 0.44 * headingShift(travel) - 0.315 - 0.035 * over - 0.027 * cross;
    const y = 0.914 + 0.031 * swingWeight + 0.022 * lift - kneeFlex - settle - 0.045 * preload + 0.06 * drive;
    // Remounting, the hips slide back toward the saddle as the bent leg swings over.
    const seat = direction < 0 ? ease(t, 0.95, 1.4) - ease(t, 1.55, 2.0) : 0;
    const z = bike.position.z - rise(travel) + 0.063 - 0.19 * drive + 0.017 * cross - clearance + 0.07 * seat;
    body.position.lerp(target.set(
      x + shift + 0.054 * drive + 0.055 * push + 0.017 * contact - 0.05 * turn - 0.21 * idle,
      y + 0.014 * stand + breath - 0.014 * finalStep,
      z + 0.076 * stand - direction * 0.19 * turn - 0.079 * finalStep,
    ), support);
    const tilt = -0.8 - 0.24 * swingWeight + 0.27 * stand - 0.16 * turn + 0.47 * release - 0.12 * push - 0.11 * preload - 0.1 * lift;
    body.rotation.set(lerp(body.rotation.x, tilt, support), -0.18 * stand - direction * 0.76 * turn + 0.23 * idle + 0.041 * balance * turn
      - 0.24 * swingWeight, -0.12 * push - 0.08 * turn - 0.136 * rock + 0.07 * swingWeight + 0.05 * lift, 'YXZ');
    const check = ease(t, 5.75, 6.28) - ease(t, 6.73, 7);
    head.rotation.y = -0.44 * check - 0.35 * stand - direction * 0.54 * turn + idle * (0.4 + 0.43 * Math.sin(time * 1.1) + 0.16 * Math.sin(time * 2.31));
    head.rotation.x += -0.14 * check + stand * 0.07 - 0.14 * (ease(t, 5.72, 6.2) - ease(t, 6.42, 6.9)) + idle * 0.05 * Math.sin(time * 2);
  }

  function foot(shoe: T.Mesh, side: number, bend: T.Vector3) {
    const left = side < 0;
    const off = left ? (direction < 0 ? ease(t, 0.1, 0.34) : support) : ease(t, 0.87, 1.23);
    const arc = direction < 0 ? ease(t, 1.12, 2.4) : ease(t, 1.08, 2.57);
    const high = left ? 0 : Math.sin(Math.PI * arc);
    shoe.rotation.y = (left ? -0.33 : 0.18) * Math.sin(Math.PI * off);
    shoe.rotation.x = lerp(shoe.rotation.x, -high * 1.26, off);
    if (left) {
      target.set(-0.44, sole, -0.07 + launch);
      shoe.position.lerp(target, off);
      shoe.position.y += 0.075 * Math.sin(off * Math.PI);
      // Pivot about the toe as the loaded crank starts to drive the bike.
      const push = 0.71 * ease(launch, 0.03, 0.3) * off;
      if (direction < 0) {
        const clip = ease(t, 0.025, 0.14) - ease(t, 0.14, 0.32);
        shoe.position.y += 0.034 * clip;
        shoe.position.z -= 0.045 * clip;
        shoe.rotation.x -= 0.13 * clip;
      }
      shoe.rotation.x -= push;
      shoe.position.y += soleRise(-push);
      shoe.position.z -= 0.064 * (1 - Math.cos(push));
    } else {
      (direction < 0 ? remount : swing).getPoint(arc, target);
      target.sub(ankle.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion));
      shoe.position.lerp(target, off);
      bend.set(0.04 + (1.45 - 3.3 * ease(arc, 0.32, 0.8)) * high, 1.28 * high, -1);
    }
    if (!stride) return;
    // Alternating two-step intervals. The supporting foot stays in road coordinates.
    const beat = Math.min(steps - 1, Math.floor(stride));
    const moving = beat % 2 === (left ? 1 : 0);
    const stations = direction > 0 ? outbound : inbound;
    const from = stations[moving ? Math.max(0, beat - 1) : beat];
    const to = stations[moving ? Math.min(steps - 1, beat + 1) : beat];
    const k = moving ? ease(stride - beat, 0.075, 0.925) : 0;
    function place(u: number) {
      const turn = Math.sin(Math.PI * u);
      const offset = direction < 0 ? advance - 2 * forward * (1 - u) : 0;
      return target.set(across * ease(u, 0, 1) - 0.56 * headingShift(u) - 0.35 + side * 0.115 * Math.cos(heading(u)) - 0.05 * turn, sole,
        -forward * u - direction * 0.19 * turn + offset - side * 0.075 * Math.sin(heading(u)) + (left ? -0.07 : 0.058) * (1 - turn));
    }
    shoe.position.copy(place(from)).lerp(place(to), k);
    shoe.rotation.y = lerp(heading(from), heading(to), k);
    bend.x -= Math.sin(shoe.rotation.y);
    const away = left ? ease(t, 6.3, 6.65) : ease(t, 6.65, 7);
    shoe.position.x -= 0.21 * away;
    // Roll across each shoe through double support, with the heel and toe
    // anchored in road space on either side of the airborne interval.
    const phase = direction > 0 ? stride - beat : 1 - (stride - beat);
    const roll = moving
      ? lerp(-0.43, 0.22, ease(phase, 0.23, 0.81))
      : 0.22 * (1 - ease(phase, 0, 0.32)) - 0.43 * ease(phase, 0.63, 1);
    const walking = ease(stride, 0, 0.34) - ease(stride, steps - 0.34, steps);
    // At rest the left heel rises and lowers as the weight drifts onto the right leg.
    const pitch = roll * walking - (left ? idle * (0.15 + 0.25 * (rock / Math.max(idle, 1e-3) - 0.44)) : 0);
    const pivotZ = pitch < 0 ? -0.064 : 0.15;
    const drift = pivotZ * (1 - Math.cos(pitch));
    shoe.rotation.set(pitch, shoe.rotation.y, 0, 'YXZ');
    shoe.position.x += drift * Math.sin(shoe.rotation.y);
    shoe.position.z += drift * Math.cos(shoe.rotation.y);
    const stepHeight = Math.abs(to - from) < 0.2 ? 0.032 : 0.055;
    shoe.position.y += soleRise(pitch)
      + stepHeight * Math.sin(Math.PI * k) + 0.046 * Math.sin(Math.PI * away);
  }

  function hand(end: T.Vector3, side: number, body: T.Mesh, bend: T.Vector3) {
    const left = side < 0;
    end.lerp(target.set(-0.19, 0.923, -0.44), left ? 0 : ease(t, 1.35, 2.1));
    end.applyQuaternion(fork.quaternion).add(fork.position).applyQuaternion(bike.quaternion).add(bike.position);
    const free = left ? ease(t, 1.25, 2.04) : release;
    const swing = direction * Math.sin(Math.PI * (stride - 0.45)) * Math.sin(Math.PI * stride / steps);
    target.set(side * 0.235, -0.083, -0.09 + 0.105 * swing + 0.025 * idle * Math.sin(clock * 0.83 + side)).applyQuaternion(body.quaternion).add(body.position);
    end.lerp(target, free);
    end.x += side * 0.095 * Math.sin(Math.PI * free);
    end.y += 0.045 * Math.sin(Math.PI * free);
    // Carry the elbow out and down as the shoulder passes over the bars.
    const relaxed = free * ease(t, 1.87, 2.6);
    target.set(side * (0.94 - 0.53 * relaxed), -1.6 * (1 - relaxed), 0.42 + 0.58 * relaxed).applyAxisAngle(bike.up, body.rotation.y);
    bend.lerp(target, ease(t, 0.34, 0.94));
  }
  return { update, hip, torso, foot, hand };
}
