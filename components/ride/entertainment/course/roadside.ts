import * as T from 'three';
import { soleRise } from './shoe';
import { walkLength as forward, walkPhase, walkProgress, pushDistance, stopTiming, type riding } from '@/lib/ride/dismount';

const { smoothstep: ease, lerp } = T.MathUtils;
const across = 1.35;
const sole = -0.009;
const lean = 0.22;
const steps = 9;
const { walk, park, idle: rest } = stopTiming;
// Each support foot lands under the hips at the middle of its beat.
const stations = Array.from({ length: steps }, (_, i) =>
  i === 0 ? 0 : i === steps - 1 ? 1 : walkProgress(walk + (park - walk) * (i + 0.5) / steps));

/** Smooth, non-overshooting curve through key poses. Column 0 is the time. */
function track(keys: number[][]) {
  const slopes = keys.map((key, i) => key.map((value, c) => {
    if (!i || i === keys.length - 1) return 0;
    const [before, after] = [keys[i - 1], keys[i + 1]];
    const a = (value - before[c]) / (key[0] - before[0]), b = (after[c] - value) / (after[0] - key[0]);
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  }));
  return (t: number, column: number) => {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0];
    const u = T.MathUtils.clamp((t - keys[i][0]) / h, 0, 1);
    const a = keys[i][column], b = keys[i + 1][column];
    return a + (b - a) * u * u * (3 - 2 * u)
      + h * u * (1 - u) * ((1 - u) * slopes[i][column] - u * slopes[i + 1][column]);
  };
}

// Pelvis x/y/z, torso pitch/yaw/roll, frame tilt, free-hip hike, left heel lift.
// Astride, leg out to the side, crossing, foot behind, standing.
const pose = track([
  [0.9, -0.15, 0.935, -0.08, -0.24, 0, 0.02, 0.1, 0, 0],
  [1.2, -0.17, 0.945, -0.08, -0.24, 0, 0.03, 0.11, 0, 0],
  [1.5, -0.23, 0.965, -0.07, -0.34, -0.06, 0.05, 0.14, 0.015, 0],
  [1.8, -0.28, 1, -0.05, -0.45, -0.14, 0.1, 0.17, 0.035, 0.14],
  [2.1, -0.29, 1.025, -0.03, -0.53, -0.2, 0.13, 0.18, 0.045, 0.36],
  [2.45, -0.29, 1.025, -0.03, -0.53, -0.22, 0.13, 0.14, 0.045, 0.36],
  [2.75, -0.29, 1, -0.06, -0.43, -0.24, 0.1, 0.06, 0.025, 0.16],
  [3.1, -0.295, 0.965, -0.12, -0.29, -0.26, 0.03, 0.04, 0, 0],
  [3.4, -0.3, 0.95, -0.16, -0.18, -0.28, 0.01, 0.04, 0, 0],
  [walk, -0.3, 0.955, -0.17, -0.12, -0.3, 0, 0.04, 0, 0],
]);
// Thigh and shin directions of the free leg. The knee leads out to the side,
// and the shin trails around behind the saddle.
const leg = track([
  [1.2, 0.35, -0.3, -0.88, 0.05, -0.95, 0.3],
  [1.5, 0.75, -0.12, -0.6, 0.3, -0.9, 0.3],
  [1.8, 0.97, 0.04, -0.1, 0.35, -0.35, 0.87],
  [2.1, 0.75, 0.16, 0.64, -0.5, -0.05, 0.86],
  [2.4, 0.42, 0.2, 0.88, -0.85, -0.12, 0.5],
  [2.65, -0.02, 0.12, 1, -0.8, -0.65, 0.2],
  [2.9, -0.22, -0.85, 0.42, -0.62, -0.6, 0.65],
  [3.12, -0.2, -0.95, 0.15, -0.5, -0.8, 0.42],
  [3.4, 0, -0.97, -0.2, 0, -0.97, 0.2],
]);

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

/** The sideways share of the walk, its slope and its bend along the way. */
function lane(u: number) {
  const w = 2 * Math.PI * u, b = 0.2, whole = 1 + b / 3;
  return {
    at: across * (u - (Math.sin(w) + b / 9 * Math.sin(3 * w)) / (2 * Math.PI * whole)),
    slope: across * (1 - Math.cos(w) + b / 3 * (1 - Math.cos(3 * w))) / whole / forward,
    bend: across * 2 * Math.PI * (Math.sin(w) + b * Math.sin(3 * w)) / whole / forward ** 2,
  };
}

export function roadsidePose(bike: T.Group, fork: T.Group) {
  const target = new T.Vector3(), hipJoint = new T.Vector3(), thigh = new T.Vector3(), shin = new T.Vector3();
  const side3 = new T.Vector3(), toe = new T.Vector3(), up = new T.Vector3();
  const basis = new T.Matrix4(), turned = new T.Quaternion(), euler = new T.Euler();
  let t = 0, stride = 0, release = 0, idle = 0, shift = 0, glance = 0, clock = 0;
  let travel = 0, contact = 0, steering = 0, pelvisYaw = 0, pelvisDrop = 0;
  let strolling = 0, cruising = 0, balance = 0, swing = 0;
  let direction = 1, advance = 0, support = 0, launch = 0;
  const heading = (u: number) => -direction * Math.atan(lane(u).slope);
  const headingShift = (u: number) => 0.5 * Math.sin(heading(u));
  const rise = (u: number) => 0.5 * (1 - Math.cos(heading(u)));
  /** A point beside the bike, `u` along its curve, from the bike's own x and z. */
  function beside(u: number, x: number, y: number, z: number) {
    const h = heading(u), sin = Math.sin(h), cos = Math.cos(h);
    return target.set(lane(u).at - headingShift(u) + x * cos + z * sin, y,
      -forward * u + rise(u) - x * sin + z * cos);
  }
  /** Points the front wheel along its own arc, a metre ahead of the rear one. */
  function steer(u: number) {
    const { slope, bend } = lane(u);
    return -Math.atan(bend / (1 + slope * slope) ** 1.5);
  }
  // Once rolling, the rider falls back beside the cranks, clear of the front wheel.
  const cruise = (u: number) => ease(u, 0, 0.33) - ease(u, 0.67, 1);

  function update(state: typeof riding, time: number, preparation: number) {
    t = state.seconds;
    clock = time;
    travel = walkProgress(t);
    direction = state.returning ? -1 : 1;
    advance = state.returning ? 2 * forward * (1 - travel) : 0;
    stride = steps * walkPhase(t);
    cruising = cruise(travel);
    strolling = ease(stride, 0, 0.9) - ease(stride, steps - 0.9, steps);
    // Even beats swing the right foot, so the left leg carries.
    balance = Math.sin(Math.PI * stride) * strolling;
    swing = direction * Math.cos(Math.PI * stride) * strolling;
    launch = state.returning ? pushDistance(t) : 0;
    support = Math.max(ease(t, 0, 0.9), preparation * 0.18);
    pelvisYaw = heading(travel) + pose(t, 5) * ease(t, 1.2, 1.8) - 0.35 * (ease(t, 1.5, 2.1) - ease(t, 2.5, 3.2))
      + 0.12 * cruising - 0.07 * swing;
    // Trace the rear contact patch. The frame follows its tangent.
    bike.position.set(lane(travel).at - headingShift(travel), 0, -forward * travel + rise(travel));
    contact = Math.sin(Math.PI * ease(t, park + 0.54, park + 0.86));
    const tip = ease(t, park + 0.03, park + 0.64);
    // The lean overshoots a touch into the post and settles back.
    const overshoot = 0.045 * Math.sin(Math.PI * ease(t, park + 0.35, park + 1));
    const tilt = (pose(t, 7) + 0.03 * strolling + 0.02 * cruising) * ease(t, 0, 0.9) * (1 - tip);
    bike.rotation.set(0, heading(travel), tilt - lean * tip * (1.5 - 0.5 * tip) - overshoot, 'YXZ');
    release = ease(t, park + 0.86, rest - 0.05);
    idle = ease(t, park + 0.78, rest);
    // Weight settles on one leg, then moves across to the other.
    shift = idle * Math.tanh(2.2 * Math.sin(time * 0.9));
    glance = idle * (0.43 * Math.sin(time * 1.1) + 0.16 * Math.sin(time * 2.31));
    pelvisDrop = 0.06 * (balance + shift);
    steering = steer(travel);
    return steering - 0.2 * ease(t, park + 0.15, park + 0.8);
  }

  function hip(start: T.Vector3, side: number, body: T.Mesh) {
    start.copy(body.position);
    start.x += side * 0.081 * Math.cos(pelvisYaw);
    start.z -= side * 0.081 * Math.sin(pelvisYaw);
    start.y += side * (pose(t, 8) - 0.081 * pelvisDrop) * support;
  }

  function torso(body: T.Mesh, head: T.Mesh, time: number) {
    const push = ease(t, park - 0.05, park + 0.58) - release;
    const drive = ease(launch, 0.06, 0.34);
    const preload = ease(launch, 0, 0.06) - drive;
    const breath = idle * 0.006 * Math.sin(time * 3);
    // Highest over the planted foot, lowest with both feet down.
    const bob = 0.0155 * strolling * (1 + Math.cos(2 * Math.PI * stride));
    beside(travel,
      pose(t, 1) - 0.02 * cruising - 0.025 * balance + 0.037 * shift
        - 0.138 * ease(t, park + 0.92, rest) + 0.15 * push + 0.017 * contact,
      pose(t, 2) - 0.015 * strolling - bob - 0.012 * contact - 0.04 * preload + 0.02 * drive
        + breath - 0.015 * push - 0.12 * idle * (1 - idle) - 0.012 * Math.abs(shift),
      pose(t, 3) + 0.1 * cruising - 0.07 * drive);
    body.position.lerp(target, support);
    euler.set(pose(t, 4) - 0.068 * strolling - 0.04 * cruising - 1.3 * (0.03 * strolling - bob)
      - 0.16 * push + 0.04 * idle - 0.12 * preload,
      heading(travel) + pose(t, 5) + 0.42 * idle + 0.25 * glance + 0.03 * swing + 0.35 * steering,
      pose(t, 6) - 0.06 * cruising + 0.08 * balance - 0.16 * push - 0.04 * idle + 0.03 * shift, 'YXZ');
    body.quaternion.slerp(turned.setFromEuler(euler), support);
    const check = ease(t, park + 0.15, park + 0.68) - ease(t, park + 1.13, rest);
    const watch = ease(t, 1.2, 1.9) - ease(t, 2.9, walk);
    head.rotation.y = heading(travel) - 0.12 * watch - 0.44 * check + 0.4 * idle + glance;
    head.rotation.x += -0.27 * watch - 0.2 * check + 0.05 * idle * Math.sin(time * 2) + 0.1 * strolling;
  }

  function foot(shoe: T.Mesh, side: number, bend: T.Vector3, body: T.Mesh) {
    const left = side < 0;
    // The left foot stands still through the whole crossing.
    const stance = left ? -0.385 : -0.235, ahead = left ? -0.17 : -0.13;
    if (left) {
      const off = direction < 0 ? ease(t, 0.1, 0.34) : ease(t, 0, 0.8);
      shoe.rotation.y = 0.2 * Math.sin(Math.PI * off);
      shoe.rotation.x = lerp(shoe.rotation.x, 0, off);
      shoe.position.lerp(target.set(stance, sole, ahead + launch), off);
      shoe.position.x -= 0.05 * Math.sin(off * Math.PI);
      shoe.position.y += 0.06 * Math.sin(off * Math.PI);
      // Pivot about the ball of the foot: up onto the toes as the leg crosses,
      // and again as the loaded crank starts to drive the bike.
      const heel = pose(t, 9) + 0.9 * ease(launch, 0.03, 0.3) * off;
      shoe.rotation.x -= heel;
      shoe.position.y += soleRise(-heel);
      shoe.position.z -= 0.064 * (1 - Math.cos(heel));
      bend.x -= 0.15 * off;
    } else if (t > 1.2) {
      thigh.set(leg(t, 1), leg(t, 2), leg(t, 3)).normalize();
      shin.set(leg(t, 4), leg(t, 5), leg(t, 6)).normalize();
      // The shoe follows the shin, with the toes a little pointed.
      toe.copy(thigh).addScaledVector(shin, 0.45 - thigh.dot(shin)).normalize();
      side3.crossVectors(toe, up.copy(shin).negate()).normalize();
      up.crossVectors(side3, toe);
      basis.makeBasis(side3, up, toe.negate());
      turned.setFromRotationMatrix(basis);
      const free = ease(t, 1.2, 1.55) - ease(t, 3, 3.45);
      const landed = t > 2.4;
      if (landed) {
        shoe.position.set(stance, sole, ahead);
        // Toes trail behind the standing leg, then level out to land.
        shoe.rotation.set(-0.9 * (1 - ease(t, 3, 3.4)), 0, 0);
      }
      // Blend ankles, not cleats, so a turning shoe never swings the leg.
      target.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion).add(shoe.position);
      hip(hipJoint, side, body);
      hipJoint.addScaledVector(thigh, 0.45).addScaledVector(shin, 0.44);
      target.lerp(hipJoint, free);
      if (landed) target.y += 0.05 * Math.sin(Math.PI * free);
      shoe.quaternion.slerp(turned, ease(t, 1.2, 1.55) - ease(t, 2.42, 2.88));
      shoe.position.copy(target).sub(hipJoint.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion));
      bend.lerp(hipJoint.copy(thigh).sub(shin), free);
    }
    if (!stride) return;
    // Alternating two-step intervals. The supporting foot stays in road coordinates.
    const beat = Math.min(steps - 1, Math.floor(stride));
    const moving = beat % 2 === (left ? 1 : 0);
    const from = stations[moving ? Math.max(0, beat - 1) : beat];
    const to = stations[moving ? Math.min(steps - 1, beat + 1) : beat];
    const k = moving ? ease(stride - beat, 0.06, 0.94) : 0;
    function place(u: number) {
      // The feet start and finish side by side, a touch staggered.
      beside(u, stance - 0.055 * (ease(u, 0, 0.04) - ease(u, 0.96, 1)), sole, ahead + 0.1 * cruise(u));
      if (direction < 0) target.z += advance - 2 * forward * (1 - u);
      return target;
    }
    shoe.position.copy(place(from)).lerp(place(to), k);
    const yaw = lerp(heading(from), heading(to), k);
    bend.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    // A half step towards the post carries the bike over. Then both feet step back.
    const reach = left ? 0 : ease(t, park + 0.08, park + 0.5);
    const away = left ? ease(t, park + 0.75, park + 1.1) : ease(t, park + 1.08, rest);
    shoe.position.x += 0.05 * reach - 0.21 * away;
    shoe.position.z += left ? 0 : 0.13 * away - 0.17 * reach;
    // Roll across each shoe through double support, with the heel and toe
    // anchored in road space on either side of the airborne interval.
    const phase = direction > 0 ? stride - beat : 1 - (stride - beat);
    const roll = moving
      ? lerp(-0.6, 0.26, ease(phase, 0.2, 0.84))
      : 0.26 * (1 - ease(phase, 0, 0.26)) - 0.6 * ease(phase, 0.55, 1);
    const rolling = ease(stride, 0, 0.34) - ease(stride, steps - 0.34, steps);
    // At rest the knee without the weight lets go, and its heel comes up.
    let pitch = roll * rolling - 0.24 * Math.max(0, -side * shift);
    // A trailing leg at full reach peels its heel further instead of stretching.
    if (pitch < 0 && rolling) {
      hip(hipJoint, side, body);
      const length = hipJoint.distanceTo(target.copy(shoe.position).setY(0.08 - pitch * 0.12));
      pitch -= 5 * Math.max(0, length - 0.86);
    }
    const pivotZ = pitch < 0 ? -0.064 : 0.15;
    const drift = pivotZ * (1 - Math.cos(pitch));
    shoe.rotation.set(pitch, yaw, 0, 'YXZ');
    shoe.position.x += drift * Math.sin(yaw);
    shoe.position.z += drift * Math.cos(yaw);
    shoe.position.y += soleRise(pitch) + 0.06 * Math.sin(Math.PI * k)
      + 0.046 * Math.sin(Math.PI * away) + 0.04 * Math.sin(Math.PI * reach);
  }

  function hand(end: T.Vector3, side: number, body: T.Mesh, bend: T.Vector3) {
    // Both hands stay on the bars: out to the brakes, then the far hand
    // slides in toward the stem. Rolling, the near hand holds the tops.
    end.lerp(target.set(side * 0.2, 0.936, -0.505), ease(t, 0.2, 0.9));
    if (side > 0) end.lerp(target.set(0.1, 0.923, -0.43), ease(t, 1.5, 2.2));
    else end.lerp(target.set(-0.15, 0.922, -0.44), ease(t, 3, walk + 0.2));
    end.applyQuaternion(fork.quaternion).add(fork.position).applyQuaternion(bike.quaternion).add(bike.position);
    target.set(side * 0.235, -0.083, -0.09 + 0.025 * idle * Math.sin(clock * 0.83 + side)).applyQuaternion(body.quaternion).add(body.position);
    // The hand nearest the post steadies the bike a moment longer.
    const free = side < 0 ? ease(t, park + 0.66, rest - 0.38) : ease(t, park + 0.96, rest - 0.06);
    end.lerp(target, free);
    end.x += side * 0.095 * Math.sin(Math.PI * free);
    end.y += 0.045 * Math.sin(Math.PI * free);
    // Soft elbows, pointing down and a little out.
    target.set(side * lerp(0.6, 0.41, free), -0.9 * (1 - free), lerp(0.55, 1, free)).applyAxisAngle(T.Object3D.DEFAULT_UP, body.rotation.y);
    bend.lerp(target, ease(t, 0.2, 0.9));
  }
  return { update, hip, torso, foot, hand };
}
