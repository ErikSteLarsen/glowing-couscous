import * as T from 'three';
import { soleRise } from './shoe';
import { walkLength as forward, walkPhase, walkProgress, pushDistance, stopTiming, type riding } from '@/lib/ride/dismount';

const { smoothstep: ease, lerp } = T.MathUtils;
const across = 1.2;
const sole = -0.009;
const lean = 0.22;
const steps = 9;
const { walk, park, idle: rest } = stopTiming;
// Each support foot lands under the hips at the middle of its beat.
const stations = Array.from({ length: steps }, (_, i) =>
  i === 0 ? 0 : i === steps - 1 ? 1 : walkProgress((i + 0.5) / steps));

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

// Pelvis x/y/z, torso pitch/yaw/roll, frame tilt, left heel lift.
// Astride, leg out to the side, crossing, foot behind, standing.
const swing = track([
  [0.9, -0.15, 0.935, -0.08, -0.24, 0, 0.02, 0.1, 0],
  [1.05, -0.165, 0.95, -0.08, -0.26, 0, 0.03, 0.11, 0],
  [1.35, -0.22, 0.964, -0.08, -0.35, -0.025, 0.15, 0.13, 0],
  [1.75, -0.278, 1, -0.1, -0.62, -0.135, 0.25, 0.09, 0.08],
  [2.08, -0.303, 1.03, -0.217, -0.79, -0.21, 0.27, 0.055, 0.275],
  [2.32, -0.317, 1.04, -0.24, -0.86, -0.25, 0.285, -0.044, 0.30],
  [2.55, -0.355, 1.02, -0.214, -0.82, -0.23, 0.255, -0.11, 0.21],
  [2.84, -0.35, 0.98, -0.15, -0.56, -0.15, 0.14, 0.006, 0.05],
  [3.1, -0.333, 0.935, -0.155, -0.31, -0.08, 0.045, 0.04, 0],
  [3.28, -0.321, 0.935, -0.162, -0.25, -0.1, 0.03, 0.04, 0],
  [3.45, -0.302, 0.94, -0.171, -0.2, -0.22, 0.01, 0.04, 0],
  [walk, -0.3, 0.945, -0.17, -0.16, -0.3, 0, 0.04, 0],
]);
// Pelvic turn, hike and forward tilt, then hip flexion, abduction,
// axial rotation and knee hinge, in degrees. The heel trails the knee.
const leg = track([
  [0.9, 0, 0, 12, 48, 18, 0, 110],
  [1.2, 0, 0, 15, 52, 17, 0, 107],
  [1.5, 12, 13, 20, 57, 39, -14, 96],
  [1.8, 25, 31, 35, 54, 44, 15, 89],
  [2.06, 36, 40, 37, 32, 45, 10, 95],
  [2.28, 45, 42.8, 27, 17, 45, -9, 101],
  [2.405, 55, 40, 20, 10, 45, -24, 95],
  [2.63, 63, 25, 11, 3, 25, -24, 59],
  [2.82, 46, 16, 10, 1, 17, -21, 58],
  [3.06, 24, 9, 9, 15, 7, -16, 48],
  [3.23, 0, 1, 10, 26, 3, -5, 32],
  [3.5, 0, 0, 10, 32, 3, 0, 30],
]);

// Return clock runs backwards. Load the brakes and dip before lifting,
// then leave half a second astride before driving the crank.
const mount = track([
  [0, 0], [0.95, 0.95], [1.36, 1.2], [1.83, 1.65], [2.36, 2.235],
  [2.78, 2.655], [3.2, 3.15], [walk, walk],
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

export function roadsidePose(bike: T.Group, fork: T.Group, shoulder: number) {
  const target = new T.Vector3(), hipJoint = new T.Vector3(), thigh = new T.Vector3(), shin = new T.Vector3();
  const side3 = new T.Vector3(), toe = new T.Vector3(), up = new T.Vector3();
  const basis = new T.Matrix4(), turned = new T.Quaternion(), euler = new T.Euler();
  let t = 0, stride = 0, release = 0, idle = 0, shift = 0, glance = 0, clock = 0;
  let travel = 0, contact = 0, steering = 0;
  let strolling = 0, cruising = 0, balance = 0, counter = 0;
  let direction = 1, advance = 0, support = 0, launch = 0;
  let swingTime = 0, pivot = 0, turning = false;
  let resumed = 0, brace = 0, away = 0;
  const pelvis = new T.Quaternion(), joint = new T.Quaternion(), local = new T.Quaternion();
  const lateral = new T.Vector3(), neutral = new T.Quaternion();
  const radians = (column: number) => leg(swingTime, column) * Math.PI / 180;
  let restShape: T.BufferAttribute[] | undefined, twist = 0;
  const normal = new T.Vector3();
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
  const cruise = (u: number) => ease(u, 0, 0.42) - ease(u, 0.58, 1);

  /** A single swell between two moments, soft at both ends. */
  const hump = (from: number, to: number) => Math.sin(Math.PI * ease(t, from, to));
  /** A hop between two moments, with a knock at both ends. */
  const arc = (from: number, to: number) => Math.sin(Math.PI * T.MathUtils.clamp((t - from) / (to - from), 0, 1));

  function update(state: typeof riding, time: number, preparation: number) {
    t = state.seconds;
    // Picking the bike up has its own timing. Fade over to it, since power can return halfway through parking.
    const change = 6 * (time - clock) * (state.returning ? 1 : -1);
    resumed = t ? T.MathUtils.clamp(resumed + change, 0, 1) : 0;
    clock = time;
    direction = state.returning ? -1 : 1;
    // The first step grows out of the landing. Coming back, the bike stops first.
    const phase = walkPhase(t, state.returning ? walk : walk - 0.3);
    travel = walkProgress(phase);
    advance = state.returning ? 2 * forward * (1 - travel) : 0;
    stride = steps * phase;
    cruising = cruise(travel);
    strolling = ease(stride, 0, 0.9) - ease(stride, steps - 0.9, steps);
    // The rider shifts toward the loaded foot as each step begins.
    balance = direction * Math.sin(Math.PI * stride) * strolling;
    counter = Math.cos(Math.PI * stride) * strolling;
    launch = state.returning ? pushDistance(t) : 0;
    support = Math.max(ease(t, 0, 0.9), preparation * 0.18);
    swingTime = state.returning && t < walk ? mount(t, 1) : t;
    release = ease(t, park + 1.25, rest - 0.05);
    idle = ease(t, park + 1.15, rest);
    away = ease(t, park + 1.7, rest);
    // The rider hangs on the left leg, eases it a little, and once in a while changes over.
    shift = idle * (-0.72 + 0.32 * Math.sin(time * 0.9 + 0.8 * Math.sin(time * 0.37))
      + 1.6 * ease(Math.sin(time * 0.19 + 1.2), 0.75, 0.97));
    // The gaze rests, drifts a little, and once in a while looks along the road.
    glance = idle * (0.03 * Math.sin(time * 0.7) + 0.15 * ease(Math.sin(time * 0.55 + 3.47), 0.6, 0.92));
    // Waiting, the hip over the free leg sinks and its knee goes soft.
    const pelvisDrop = 0.06 * balance - 0.11 * shift;
    const pelvisYaw = heading(travel) - 0.3 * ease(swingTime, 3.15, walk) - radians(1)
      + 0.12 * cruising - 0.095 * counter + 0.2 * idle;
    pivot = -0.86 * radians(1);
    pelvis.setFromEuler(euler.set(-radians(3), pelvisYaw, radians(2) - pelvisDrop, 'YZX'));
    lateral.set(0.081, 0, 0).applyQuaternion(pelvis);
    // Trace the rear contact patch. The frame follows its tangent.
    bike.position.set(lane(travel).at - headingShift(travel), 0, -forward * travel + rise(travel));
    // The rider carries the bike over until it knocks against the post, and it bounces twice.
    // Coming back, it starts heavily and swings a touch past upright.
    const lower = T.MathUtils.clamp((t - park - 0.06) / 0.74, 0, 1);
    const tip = lerp(lower * lower * (2.1 - 1.1 * lower), ease(t, park + 0.04, park + 0.86), resumed);
    const bounce = (1 - resumed) * (0.016 * arc(park + 0.8, park + 1.03) + 0.006 * arc(park + 1.03, park + 1.18));
    const past = 0.035 * resumed * hump(park - 0.12, park + 0.4);
    contact = hump(park + 0.2, park + 1.05);
    // Knees and hips take the weight before the bike leaves the post.
    brace = resumed * hump(park + 0.25, park + 1.2);
    const tipIn = state.returning ? 0.115 * (ease(swingTime, 2.68, 3.12) - ease(swingTime, 3.12, walk)) : 0;
    const tilt = (swing(swingTime, 7) + tipIn + 0.03 * strolling + 0.02 * cruising) * ease(t, 0, 0.9) * (1 - tip);
    bike.rotation.set(0, heading(travel), tilt + past - lean * tip + bounce, 'YXZ');
    steering = steer(travel);
    return steering - 0.2 * ease(t, park + 0.15, park + 0.8) + 2 * bounce;
  }

  function hip(start: T.Vector3, side: number, body: T.Mesh) {
    start.copy(body.position).addScaledVector(lateral, side);
  }

  /** Turns a point on the trunk, and directions there, with the pelvis. */
  function spine(point: T.Vector3, ...directions: T.Vector3[]) {
    if (!twist) return;
    joint.slerpQuaternions(neutral, local, twist * (1 - ease(point.y, 0, 0.42)));
    point.applyQuaternion(joint);
    for (const direction of directions) direction.applyQuaternion(joint);
  }

  function torso(body: T.Mesh, head: T.Mesh, time: number) {
    // Pulling the bike up, the hips drop back first and the arms draw it after them.
    const push = ease(t, park - 0.05, park + lerp(0.7, 1.1, resumed)) - release;
    // The near shoulder goes first and takes the weight of the bike.
    const lead = ease(t, park - 0.09, park + lerp(0.42, 1, resumed)) - release;
    const drive = ease(launch, 0.06, 0.34);
    const preload = ease(launch, 0, 0.06) - drive;
    const breath = idle * 0.006 * Math.sin(time * 2.3 + 0.4 * Math.sin(time * 0.5));
    // Highest over the planted foot, lowest with both feet down.
    // Coming down late lets the knee and ankle give under the new weight.
    const bob = 0.0155 * strolling * (1 + Math.cos(2 * Math.PI * (stride - 0.05 * direction)));
    beside(travel,
      swing(swingTime, 1) - 0.02 * cruising - 0.025 * balance + 0.055 * shift
        - 0.138 * ease(t, park + 1.25, rest) + 0.15 * push + 0.01 * contact - 0.03 * brace,
      swing(swingTime, 2) - 0.015 * strolling - bob - 0.02 * contact - 0.03 * brace - 0.04 * preload + 0.02 * drive
        + breath - 0.015 * push - 0.17 * idle * (1 - idle) - 0.013 * idle + 0.006 * Math.abs(shift),
      swing(swingTime, 3) + 0.1 * cruising - 0.07 * drive);
    // Solve height above the planted ankle for a softly bent support knee.
    if (swingTime > 0.9 && swingTime < 3.18) {
      const heel = swing(swingTime, 8);
      const reach = 0.186 * Math.cos(heel) - 0.09 * Math.sin(heel);
      const dx = target.x - lateral.x + 0.385 - reach * Math.sin(pivot);
      const dz = target.z - lateral.z + 0.234 - reach * Math.cos(pivot);
      const ankle = sole + soleRise(-heel) + 0.09 * Math.cos(heel) + 0.122 * Math.sin(heel);
      const height = ankle + lateral.y + Math.sqrt(0.883 ** 2 - dx * dx - dz * dz);
      target.y = lerp(target.y, height, ease(swingTime, 0.9, 1.35) - ease(swingTime, 2.86, 3.18));
    }
    if (direction < 0) {
      const load = Math.sin(Math.PI * ease(swingTime, 2.88, walk));
      target.x -= 0.035 * load;
      target.y -= 0.012 * load;
      // On the return, move from the supporting foot toward the loaded crank.
      target.z += 0.038 * load - 0.032 * (ease(swingTime, 0.9, 1.5) - ease(swingTime, 1.65, 2.12));
    }
    body.position.lerp(target, support);
    // Let the shoulders follow the hip turn in either direction.
    const follow = swingTime - direction * 0.13;
    const turn = ease(swingTime, 1.15, 1.7) - ease(swingTime, 2.85, 3.24);
    const shoulderYaw = lerp(swing(swingTime, 5), -0.69 * leg(follow, 1) * Math.PI / 180, turn);
    euler.set(swing(swingTime, 4) - 0.01 * strolling - 0.04 * cruising - 1.8 * (0.03 * strolling - bob)
      - 0.16 * lead + 0.04 * idle + 1.8 * breath - 0.12 * preload,
      heading(travel) + shoulderYaw + 0.42 * idle + 0.25 * glance + 0.03 * counter + 0.35 * steering,
      swing(swingTime, 6) - 0.06 * cruising - 0.04 * balance - 0.18 * lead - 0.04 * idle + 0.1 * shift + 0.05 * brace, 'YXZ');
    // Compensate for the pitch and roll coupling in YXZ so that the
    // shoulder line carries the intended yaw in the horizontal plane.
    const crossing = ease(swingTime, 1.2, 1.9) - ease(swingTime, 2.64, 3.18);
    euler.y += crossing * Math.atan(Math.sin(euler.x) * Math.tan(euler.z));
    body.quaternion.slerp(turned.setFromEuler(euler), support);
    if (strolling) steadyArms(body);
    // The shorts share a mesh with the jersey. They follow the pelvis,
    // and the rotation fades out toward the rib cage.
    body.userData.pelvis = pelvis;
    twist = ease(swingTime, 0.9, 1.4);
    if (twist || turning) {
      turning = twist > 0;
      local.copy(body.quaternion).invert().multiply(pelvis);
      const cloth = body.geometry.getAttribute('position'), light = body.geometry.getAttribute('normal');
      restShape ??= [cloth.clone(), light.clone()] as T.BufferAttribute[];
      for (let i = 0; i < cloth.count; i++) {
        target.fromBufferAttribute(restShape[0], i);
        if (target.y >= 0.42) continue;
        spine(target, normal.fromBufferAttribute(restShape[1], i));
        cloth.setXYZ(i, target.x, target.y, target.z);
        light.setXYZ(i, normal.x, normal.y, normal.z);
      }
      cloth.needsUpdate = light.needsUpdate = true;
    }
    // The eyes find the bike before the hands do, and leave it last.
    const check = ease(t, park + 0.02, park + 0.55) - away;
    const watch = direction > 0
      ? ease(swingTime, 1.05, 1.82) - ease(swingTime, 2.82, 3.48)
      : ease(swingTime, 0.98, 1.58) - ease(swingTime, 2.6, 3.42);
    head.rotation.y = heading(travel) - 0.32 * watch - 0.44 * check + 0.4 * away + glance;
    head.rotation.x += -0.42 * watch - 0.2 * check + 0.05 * idle * Math.sin(time * 2) + 0.1 * strolling;
  }

  /** Leans and turns the chest a few degrees, so the shoulders follow the grips and the elbows stay quiet. */
  function steadyArms(body: T.Mesh) {
    const settled = ease(stride, 0, 2.8) - ease(stride, steps - 2.8, steps);
    side3.set(1, 0, 0).applyAxisAngle(T.Object3D.DEFAULT_UP, euler.y);
    // Half the elbow bend of each arm, standing and walking. The landing leaves the arms more bent.
    const landed = direction > 0 && stride < steps / 2;
    const standing = landed ? [0.31, 0.4] : [0.25, 0.27];
    const walking = [0.355, 0.385];
    // How far each arm is from its length, and what a lean or a turn does to it.
    const [left, right] = [-1, 1].map((side, i) => {
      const elbow = lerp(standing[i], walking[i], settled);
      toe.set(side * shoulder, 0.498, 0.014).applyQuaternion(body.quaternion);
      up.copy(grip(hipJoint, side)).sub(body.position).sub(toe);
      const length = up.length();
      up.divideScalar(length);
      return {
        error: 0.619 * Math.cos(elbow) - length,
        lean: -up.dot(shin.crossVectors(side3, toe)),
        turn: -up.dot(shin.crossVectors(T.Object3D.DEFAULT_UP, toe)),
      };
    });
    const scale = left.lean * right.turn - right.lean * left.turn;
    const leaning = (left.error * right.turn - right.error * left.turn) / scale;
    const turning = (left.lean * right.error - right.lean * left.error) / scale;
    // A little play stays in the elbows once the walk is steady.
    const firm = strolling * (1 - 0.6 * (ease(stride, 1.5, 3) - ease(stride, steps - 3, steps - 1.5)));
    const leaned = firm * 0.1 * Math.tanh(leaning / 0.1);
    // The hips give way for a third of it.
    body.position.x += 0.17 * leaned * Math.sin(euler.y);
    body.position.z += 0.17 * leaned * Math.cos(euler.y);
    turned.setFromAxisAngle(side3, 0.67 * leaned);
    body.quaternion.premultiply(turned);
    turned.setFromAxisAngle(T.Object3D.DEFAULT_UP, firm * 0.07 * Math.tanh(turning / 0.07));
    body.quaternion.premultiply(turned);
  }

  function foot(shoe: T.Mesh, side: number, bend: T.Vector3, body: T.Mesh) {
    const left = side < 0;
    // Turn on the ball of the planted foot. The heel sweeps around it.
    const stance = left ? -0.385 : -0.235, ahead = left ? -0.17 : -0.13;
    const landing = left ? ahead : direction > 0 ? -0.264 : 0;
    // Clear the spindle vertically before the shoe moves sideways.
    if (!left) shoe.position.y += 0.017 * ease(t, 0, 0.1);
    if (left) {
      const off = direction < 0 ? ease(t, 0.06, 0.52) : ease(t, 0, 0.8);
      shoe.rotation.y = 0.2 * Math.sin(Math.PI * off);
      shoe.rotation.x = lerp(shoe.rotation.x, 0, off);
      shoe.position.lerp(target.set(stance, sole, ahead + launch), off);
      shoe.position.x -= 0.05 * Math.sin(off * Math.PI);
      shoe.position.y += 0.06 * Math.sin(off * Math.PI)
        + 0.046 * Math.sin(Math.PI * ease(off, 0, 0.24))
        + 0.018 * ease(t, 0, 0.09) * (1 - off);
      // Pivot about the ball of the foot: up onto the toes as the leg crosses,
      // and again as the loaded crank starts to drive the bike.
      const heel = swing(swingTime, 8) + 0.9 * ease(launch, 0.03, 0.3) * off ** 4;
      shoe.rotation.x -= heel;
      shoe.position.y += soleRise(-heel);
      shoe.position.z -= 0.064 * (1 - Math.cos(heel));
      bend.x -= 0.15 * off;
      if (pivot) {
        shoe.rotation.set(-heel, pivot, 0, 'YXZ');
        shoe.position.x += 0.064 * Math.cos(heel) * Math.sin(pivot);
        shoe.position.z += 0.064 * Math.cos(heel) * (Math.cos(pivot) - 1);
        bend.applyAxisAngle(T.Object3D.DEFAULT_UP, pivot);
      }
    } else if (swingTime > 1.2) {
      // Swing the femur away from vertical. Rotate its hinge axis by
      // the hip twist, then flex the shin only in that plane.
      const flex = radians(4), out = radians(5);
      const arc = direction < 0 ? ease(swingTime, 1.2, 1.9) - ease(swingTime, 2.32, 3.15) : 0;
      joint.setFromAxisAngle(target.set(flex, 0, out).normalize(), Math.hypot(flex, out)).premultiply(pelvis);
      thigh.set(0, -1, 0).applyQuaternion(joint);
      const fold = direction < 0 ? ease(swingTime, 2.4, 2.67) - ease(swingTime, 2.7, 3.07) : 0;
      const knee = radians(7) + 0.06 * arc + 0.13 * fold;
      shin.set(0, -Math.cos(knee), Math.sin(knee)).applyAxisAngle(T.Object3D.DEFAULT_UP, radians(6)).applyQuaternion(joint);
      // The shoe follows the shin, with the toes a little pointed.
      toe.copy(thigh).addScaledVector(shin, 0.45 - thigh.dot(shin)).normalize();
      side3.crossVectors(toe, up.copy(shin).negate()).normalize();
      up.crossVectors(side3, toe);
      basis.makeBasis(side3, up, toe.negate());
      turned.setFromRotationMatrix(basis);
      const touch = direction > 0 ? 3.18 : 3.07;
      const free = ease(swingTime, 1.2, 1.55) - ease(swingTime, 2.72, touch);
      const landed = swingTime > 2.4;
      if (landed) {
        const pitch = lerp(-0.5, direction < 0 ? -0.2 : 0, ease(swingTime, touch, touch + 0.12));
        shoe.position.set(stance, sole + soleRise(pitch), landing - 0.064 * (1 - Math.cos(pitch)));
        shoe.rotation.set(pitch, 0, 0);
      }
      // Blend ankles, not cleats, so a turning shoe never swings the leg.
      target.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion).add(shoe.position);
      hip(hipJoint, side, body);
      hipJoint.addScaledVector(thigh, 0.45).addScaledVector(shin, 0.44);
      target.lerp(hipJoint, free);
      if (landed) target.y += 0.039 * Math.sin(Math.PI * free);
      else {
        target.y += 0.098 * Math.sin(Math.PI * free);
        target.x += 0.035 * Math.sin(Math.PI * free);
      }
      shoe.quaternion.slerp(turned, ease(swingTime, 1.2, 1.55) - ease(swingTime, 2.4, 2.94));
      shoe.position.copy(target).sub(hipJoint.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion));
      bend.x += (direction > 0 ? 0.32 : 0.31) * ease(swingTime, 2.77, 3.1);
      bend.lerp(hipJoint.copy(thigh).sub(shin), free);
    }
    if (!stride) return;
    // The right landing is the first support. The left passes it before
    // the normal alternating cadence takes over at the second station.
    const passEnd = 0.485;
    const step = direction > 0 && stride < 2 ? 2 * (stride - passEnd) / (2 - passEnd) : stride;
    if (step < 0) {
      if (left) {
        const pass = ease(stride, 0, passEnd);
        shoe.position.lerp(target.set(-0.405, sole, -0.43), pass);
        const pitch = -0.25 * Math.sin(2 * Math.PI * pass);
        shoe.position.y += soleRise(pitch) + 0.023 * Math.sin(Math.PI * pass);
        shoe.rotation.set(pitch, 0, 0);
        bend.x -= 0.05 * pass;
      }
      return;
    }
    // Alternating two-step intervals. The supporting foot stays in road coordinates.
    const beat = Math.min(steps - 1, Math.floor(step));
    const moving = beat % 2 === (left === direction > 0 ? 1 : 0);
    const from = stations[moving ? Math.max(0, beat - 1) : beat];
    const to = stations[moving ? Math.min(steps - 1, beat + 1) : beat];
    const k = moving ? ease(step - beat, 0.06, 0.94) : 0;
    function place(u: number) {
      if (direction > 0 && left && !u) return target.set(-0.405, sole, -0.43);
      // The feet start and finish close to the bike, and keep off the pedals and wheels between.
      const wide = ease(u, 0, direction > 0 ? 0.25 : 0.04) - ease(u, 0.96, 1);
      const behind = ease(u, 0, 0.2) - ease(u, 0.8, 1);
      beside(u, stance - (left ? 0.08 : 0.065) * wide, sole, (u ? ahead : landing) + 0.1 * behind);
      if (direction < 0) target.z += advance - 2 * forward * (1 - u);
      return target;
    }
    shoe.position.copy(place(from)).lerp(place(to), k);
    // The passing foot swings a little wide of the standing leg.
    shoe.position.x += (left ? -0.016 : 0.005) * Math.sin(Math.PI * k);
    const yaw = lerp(heading(from), heading(to), k);
    // Knees point slightly apart, so they pass without brushing.
    const splay = lerp(left ? -0.19 : 0.04, side * (left ? 0.22 : 0.24), ease(stride, 0, 0.3));
    bend.set(splay * Math.cos(yaw) - Math.sin(yaw), 0, -Math.cos(yaw) - splay * Math.sin(yaw));
    if (!left) bend.x += direction > 0 ? 0.12 * (1 - ease(stride, 0.55, 1)) : 0.31 * (1 - ease(stride, 0, 0.35));
    // A half step towards the post carries the bike over. Then both feet step back.
    const reach = left ? 0 : ease(t, park + 0.08, park + 0.5);
    const back = left ? ease(t, park + 1.2, park + 1.6) : ease(t, park + 1.6, park + 2.05);
    shoe.position.x += 0.05 * reach - (left ? 0.21 : 0.15) * back;
    // The free foot rests a little ahead.
    shoe.position.z += left ? 0.03 * back : 0.04 * back - 0.17 * reach;
    // Roll across each shoe through double support, with the heel and toe
    // anchored in road space on either side of the airborne interval.
    const phase = direction > 0 ? step - beat : 1 - (step - beat);
    const roll = moving
      ? lerp(-0.6, 0.26, ease(phase, 0.2, 0.84))
      : 0.26 * (1 - ease(phase, 0, 0.26)) - 0.6 * ease(phase, 0.55, 1);
    const rolling = ease(stride, 0, 0.34) - ease(stride, steps - 0.34, steps);
    // At rest the knee without the weight lets go, and its heel comes up.
    let pitch = roll * rolling * (direction > 0 ? ease(step, 0, 0.35) : 1) - 0.13 * Math.max(0, -side * shift);
    // A trailing leg at full reach peels its heel further instead of stretching.
    if (!left && direction < 0) pitch -= 0.2 * (1 - ease(stride, 0.3, 0.78));
    if (pitch <= 0 && rolling) {
      hip(hipJoint, side, body);
      const length = hipJoint.distanceTo(target.copy(shoe.position).setY(0.08 - pitch * 0.12));
      pitch -= 7 * Math.max(0, length - 0.86);
    }
    const pivotZ = pitch < 0 ? -0.064 : 0.15;
    const drift = pivotZ * (1 - Math.cos(pitch));
    // Planted feet point a little outward. They straighten to pass each other.
    const outward = 0.08 * lerp(Number(from > 0 && from < 1), Number(to > 0 && to < 1), k) * (1 - Math.sin(Math.PI * k))
      + (left ? 0.1 : 0.34) * back;
    shoe.rotation.set(pitch, yaw - side * outward, 0, 'YXZ');
    // Turn near the ankle, so the legs keep their distance and the right heel stays off the pedal.
    const aside = (left ? -0.122 : 0.075) * outward;
    shoe.position.x += aside * Math.cos(yaw) + drift * Math.sin(yaw);
    shoe.position.z += drift * Math.cos(yaw) - aside * Math.sin(yaw);
    shoe.position.y += soleRise(pitch) + 0.06 * Math.sin(Math.PI * k)
      + 0.046 * Math.sin(Math.PI * back) + 0.04 * Math.sin(Math.PI * reach);
  }

  const contactPoint = new T.Vector3();
  function grip(end: T.Vector3, side: number) {
    // Slide in from the hood to the tops as the rider folds over the bars.
    // Rolling, the near hand holds the tops.
    end.lerp(target.set(side * 0.2, 0.936, -0.505), ease(t, 0.2, 0.9));
    if (side > 0) {
      const back = ease(swingTime, 2.88, 3.35);
      const reach = ease(swingTime, 1.28, 1.6) - back;
      end.lerp(target.set(0.1 - 0.015 * reach, 0.923 + 0.01 * reach, -0.43 + 0.005 * reach), ease(swingTime, 1.28, 2.1));
    } else end.lerp(target.set(-0.15, 0.922, -0.44), ease(t, 3, walk + 0.2));
    contactPoint.copy(end);
    return end.applyQuaternion(fork.quaternion).add(fork.position).applyQuaternion(bike.quaternion).add(bike.position);
  }

  function hand(end: T.Vector3, side: number, body: T.Mesh, bend: T.Vector3) {
    grip(end, side);
    target.set(side < 0 ? -0.24 : 0.265, -0.083, -0.09 + 0.012 * idle * Math.sin(clock * 0.83 + side)).applyQuaternion(body.quaternion).add(body.position);
    // The hand nearest the post steadies the bike a moment longer, and takes hold of it first.
    const free = side < 0
      ? lerp(ease(t, park + 1.2, park + 1.8), ease(t, park + 0.98, rest - 0.15), resumed)
      : lerp(ease(t, park + 1.45, park + 2.2), ease(t, park + 1.05, rest), resumed);
    end.lerp(target, free);
    // The left hand passes in front of the body on its way.
    const swell = Math.sin(Math.PI * free);
    end.x += side * (side < 0 ? 0.12 : 0.095) * swell;
    end.y += 0.045 * swell;
    if (side < 0) end.z -= 0.05 * swell;
    // Soft elbows, pointing down and a little out.
    target.set(side * lerp(0.6, 0.41, free), -0.9 * (1 - free), lerp(0.55, 1, free)).applyAxisAngle(T.Object3D.DEFAULT_UP, body.rotation.y);
    bend.lerp(target, ease(t, 0.2, 0.9));
    return free;
  }
  return { update, hip, spine, torso, foot, hand, contactPoint };
}
