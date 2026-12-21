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

// Pelvis x/y/z, torso pitch/yaw/roll, frame tilt, free-hip hike, left heel lift.
// Astride, leg out to the side, crossing, foot behind, standing.
const swing = track([
  [0.9, -0.15, 0.935, -0.08, -0.24, 0, 0.02, 0.1, 0, 0],
  [1.05, -0.165, 0.95, -0.08, -0.26, 0, 0.03, 0.11, 0, 0],
  [1.35, -0.22, 0.964, -0.08, -0.33, -0.025, 0.15, 0.13, 0.008, 0],
  [1.75, -0.278, 1, -0.065, -0.47, -0.135, 0.25, 0.16, 0.032, 0.09],
  [2.08, -0.303, 1.03, -0.048, -0.55, -0.21, 0.27, 0.17, 0.063, 0.21],
  [2.32, -0.317, 1.04, -0.035, -0.59, -0.25, 0.285, 0.145, 0.062, 0.23],
  [2.55, -0.339, 1.02, -0.053, -0.565, -0.23, 0.255, 0.095, 0.046, 0.17],
  [2.84, -0.35, 0.98, -0.09, -0.42, -0.15, 0.14, 0.055, 0.018, 0],
  [3.1, -0.333, 0.935, -0.132, -0.29, -0.08, 0.045, 0.04, 0, 0],
  [3.28, -0.321, 0.924, -0.145, -0.25, -0.1, 0.03, 0.04, 0, 0],
  [3.45, -0.302, 0.94, -0.16, -0.2, -0.22, 0.01, 0.04, 0, 0],
  [walk, -0.3, 0.945, -0.17, -0.16, -0.3, 0, 0.04, 0, 0],
]);
// Thigh and shin directions of the free leg. The knee leads out to the side,
// and the shin trails around behind the saddle.
const leg = track([
  [1.2, 0.35, -0.3, -0.88, 0.05, -0.95, 0.3],
  [1.5, 0.77, -0.28, -0.53, 0.27, -0.87, 0.42],
  [1.8, 0.98, -0.035, -0.08, 0.31, -0.32, 0.9],
  [2.08, 0.77, 0.065, 0.62, -0.54, -0.03, 0.84],
  [2.36, 0.44, 0.17, 0.88, -0.85, -0.17, 0.49],
  [2.54, 0.046, -0.018, 0.99, -0.81, -0.53, 0.18],
  [2.72, -0.062, -0.52, 0.87, -0.56, -0.82, 0.16],
  [2.84, 0.16, -0.91, 0.38, -0.51, -0.79, 0.35],
  [2.96, 0.14, -0.99, -0.055, -0.16, -0.87, 0.48],
  [3.13, 0, -0.99, -0.15, -0.03, -0.91, 0.4],
]);

// Return clock runs backwards. Load the brakes and dip before lifting,
// then leave half a second astride before driving the crank.
const mount = track([
  [0, 0], [0.95, 0.95], [1.43, 1.2], [1.87, 1.65], [2.36, 2.29],
  [2.78, 2.68], [3.2, 3.15], [walk, walk],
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
  let strolling = 0, cruising = 0, balance = 0, counter = 0;
  let direction = 1, advance = 0, support = 0, launch = 0;
  let swingTime = 0, twist = 0;
  let restShape: T.BufferAttribute | undefined;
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

  function update(state: typeof riding, time: number, preparation: number) {
    t = state.seconds;
    clock = time;
    direction = state.returning ? -1 : 1;
    // The first step grows out of the landing. Coming back, the bike stops first.
    const phase = walkPhase(t, state.returning ? walk : walk - 0.3);
    travel = walkProgress(phase);
    advance = state.returning ? 2 * forward * (1 - travel) : 0;
    stride = steps * phase;
    cruising = cruise(travel);
    strolling = ease(stride, 0, 0.9) - ease(stride, steps - 0.9, steps);
    // The landed right foot steps off first. Coming back it stays behind,
    // so the left foot settles last and frees it for the swing.
    balance = direction * Math.sin(Math.PI * stride) * strolling;
    counter = Math.cos(Math.PI * stride) * strolling;
    launch = state.returning ? pushDistance(t) : 0;
    support = Math.max(ease(t, 0, 0.9), preparation * 0.18);
    swingTime = state.returning && t < walk ? mount(t, 1) : t;
    const open = ease(swingTime, 1.21, 1.98) - ease(swingTime, 2.61, 3.19);
    // Follow the heel farther around as it clears the bottle, so the
    // thigh can drop without forcing the hip into deep extension.
    const follow = ease(swingTime, 2.14, 2.56) - ease(swingTime, 2.63, 2.96);
    pelvisYaw = heading(travel) - 0.3 * ease(swingTime, 3.15, walk)
      - open * (state.returning ? 0.53 : 0.51) - 0.31 * follow
      + 0.12 * cruising - 0.095 * counter;
    // Trace the rear contact patch. The frame follows its tangent.
    bike.position.set(lane(travel).at - headingShift(travel), 0, -forward * travel + rise(travel));
    contact = Math.sin(Math.PI * ease(t, park + 0.46, park + 0.82));
    // The bike tips over, then settles its last degrees against the post.
    const settle = 0.05 * (1 - ease(t, park + 0.5, park + 0.8));
    const tip = ease(t, park + 0.06, park + 0.58);
    const tipIn = state.returning ? 0.115 * (ease(swingTime, 2.68, 3.12) - ease(swingTime, 3.12, walk)) : 0;
    const tilt = (swing(swingTime, 7) + tipIn + 0.03 * strolling + 0.02 * cruising) * ease(t, 0, 0.9) * (1 - tip);
    bike.rotation.set(0, heading(travel), tilt - (lean - settle) * tip * (1.5 - 0.5 * tip), 'YXZ');
    release = ease(t, park + 0.98, rest);
    idle = ease(t, park + 0.78, rest);
    // Weight settles on one leg and crosses over now and then, never on a beat.
    shift = idle * Math.tanh(2 * Math.sin(time * 0.8 + 0.9 * Math.sin(time * 0.31)));
    // The gaze rests, drifts a little, and once in a while looks along the road.
    glance = idle * (0.03 * Math.sin(time * 0.7) + 0.15 * ease(Math.sin(time * 0.55 + 3.47), 0.6, 0.92));
    // Waiting, the hip over the free leg sinks and its knee goes soft.
    pelvisDrop = 0.06 * balance - 0.02 * shift;
    steering = steer(travel);
    return steering - 0.2 * ease(t, park + 0.15, park + 0.8);
  }

  function hip(start: T.Vector3, side: number, body: T.Mesh) {
    start.copy(body.position);
    start.x += side * 0.081 * Math.cos(pelvisYaw);
    start.z -= side * 0.081 * Math.sin(pelvisYaw);
    start.y += side * (swing(swingTime, 8) - 0.081 * pelvisDrop) * support;
  }

  function torso(body: T.Mesh, head: T.Mesh, time: number) {
    const push = ease(t, park - 0.05, park + 0.58) - release;
    // The near shoulder goes first and takes the weight of the bike.
    const lead = ease(t, park - 0.09, park + 0.38) - release;
    const drive = ease(launch, 0.06, 0.34);
    const preload = ease(launch, 0, 0.06) - drive;
    const breath = idle * 0.0065 * Math.sin(time * 2.3 + 0.4 * Math.sin(time * 0.5));
    // Highest over the planted foot, lowest with both feet down.
    // Coming down late lets the knee and ankle give under the new weight.
    const bob = 0.0155 * strolling * (1 + Math.cos(2 * Math.PI * (stride - 0.05 * direction)));
    beside(travel,
      swing(swingTime, 1) - 0.02 * cruising - 0.025 * balance + 0.037 * shift
        - 0.138 * ease(t, park + 0.98, rest) + 0.15 * push + 0.017 * contact,
      swing(swingTime, 2) - 0.015 * strolling - bob - 0.012 * contact - 0.04 * preload + 0.02 * drive
        + breath - 0.015 * push - 0.12 * idle * (1 - idle) - 0.006 * idle + 0.006 * Math.abs(shift),
      swing(swingTime, 3) + 0.1 * cruising - 0.07 * drive);
    // Solve height above the planted ankle for a softly bent support knee.
    if (swingTime > 0.9 && swingTime < 3.18) {
      const heel = swing(swingTime, 9);
      const dx = target.x - 0.081 * Math.cos(pelvisYaw) + 0.385;
      const dz = target.z + 0.081 * Math.sin(pelvisYaw) + 0.234
        - 0.186 * Math.cos(heel) + 0.09 * Math.sin(heel);
      const ankle = sole + soleRise(-heel) + 0.09 * Math.cos(heel) + 0.122 * Math.sin(heel);
      const height = ankle + swing(swingTime, 8) + Math.sqrt(0.885 ** 2 - dx * dx - dz * dz);
      target.y = lerp(target.y, height, ease(swingTime, 0.9, 1.35) - ease(swingTime, 2.86, 3.18));
    }
    if (direction < 0) target.y -= 0.006 * Math.sin(Math.PI * ease(swingTime, 3.06, walk));
    body.position.lerp(target, support);
    euler.set(swing(swingTime, 4) - 0.01 * strolling - 0.04 * cruising - 1.8 * (0.03 * strolling - bob)
      - 0.16 * lead + 0.04 * idle - 0.12 * preload,
      heading(travel) + swing(swingTime, 5) + 0.42 * idle + 0.25 * glance + 0.03 * counter + 0.35 * steering,
      swing(swingTime, 6) - 0.06 * cruising - 0.04 * balance - 0.18 * lead - 0.04 * idle + 0.03 * shift, 'YXZ');
    // Compensate for the pitch and roll coupling in YXZ so that the
    // shoulder line carries the intended yaw in the horizontal plane.
    const crossing = ease(swingTime, 1.2, 1.9) - ease(swingTime, 2.64, 3.18);
    euler.y += crossing * Math.atan(Math.sin(euler.x) * Math.tan(euler.z));
    body.quaternion.slerp(turned.setFromEuler(euler), support);
    if (strolling) steadyArms(body);
    // The shorts share a mesh with the jersey. Turn them with the hip
    // sockets and taper the rotation to zero below the rib cage.
    const yaw = (pelvisYaw - swing(swingTime, 5)) * (ease(swingTime, 1.2, 1.65) - ease(swingTime, 2.85, 3.2));
    if (yaw !== twist) {
      const skin = body.geometry.getAttribute('position');
      restShape ??= skin.clone() as T.BufferAttribute;
      for (let i = 0; i < skin.count; i++) {
        const y = restShape.getY(i);
        if (y >= 0.32) continue;
        const angle = yaw * (1 - ease(y, 0.04, 0.32));
        const x = restShape.getX(i), z = restShape.getZ(i);
        skin.setXYZ(i, x * Math.cos(angle) + z * Math.sin(angle), y, z * Math.cos(angle) - x * Math.sin(angle));
      }
      skin.needsUpdate = true;
      body.geometry.computeVertexNormals();
      twist = yaw;
    }
    // The eyes find the bike before the hands do, and leave it last.
    const away = ease(t, park + 1.2, rest);
    const check = ease(t, park + 0.05, park + 0.55) - away;
    const watch = ease(swingTime, 1.05, 1.82) - ease(swingTime, 2.66, 3.35);
    head.rotation.y = heading(travel) - 0.12 * watch - 0.44 * check + 0.4 * away + glance;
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
      toe.set(side * 0.166, 0.498, 0.014).applyQuaternion(body.quaternion);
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
    const firm = strolling * (1 - 0.45 * (ease(stride, 1.5, 3) - ease(stride, steps - 3, steps - 1.5)));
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
    // The left foot stands still through the whole crossing.
    const stance = left ? -0.385 : -0.235, ahead = left ? -0.17 : -0.13;
    const landing = direction > 0 && !left ? -0.045 : ahead;
    if (left) {
      const off = direction < 0 ? ease(t, 0.06, 0.52) : ease(t, 0, 0.8);
      shoe.rotation.y = 0.2 * Math.sin(Math.PI * off);
      shoe.rotation.x = lerp(shoe.rotation.x, 0, off);
      shoe.position.lerp(target.set(stance, sole, ahead + launch), off);
      shoe.position.x -= 0.05 * Math.sin(off * Math.PI);
      shoe.position.y += 0.06 * Math.sin(off * Math.PI);
      // Pivot about the ball of the foot: up onto the toes as the leg crosses,
      // and again as the loaded crank starts to drive the bike.
      const heel = swing(swingTime, 9) + 0.9 * ease(launch, 0.03, 0.3) * off;
      shoe.rotation.x -= heel;
      shoe.position.y += soleRise(-heel);
      shoe.position.z -= 0.064 * (1 - Math.cos(heel));
      bend.x -= 0.15 * off;
    } else if (swingTime > 1.2) {
      thigh.set(leg(swingTime, 1), leg(swingTime, 2), leg(swingTime, 3)).normalize();
      shin.set(leg(swingTime, 4), leg(swingTime, 5), leg(swingTime, 6)).normalize();
      if (direction < 0) {
        const arc = ease(swingTime, 1.2, 1.9) - ease(swingTime, 2.32, 3.15);
        thigh.setY(thigh.y + 0.016 * arc).normalize();
        shin.setZ(shin.z + 0.075 * arc).normalize();
      }
      // The shoe follows the shin, with the toes a little pointed.
      toe.copy(thigh).addScaledVector(shin, 0.45 - thigh.dot(shin)).normalize();
      side3.crossVectors(toe, up.copy(shin).negate()).normalize();
      up.crossVectors(side3, toe);
      basis.makeBasis(side3, up, toe.negate());
      turned.setFromRotationMatrix(basis);
      const free = ease(swingTime, 1.2, 1.55) - ease(swingTime, 2.96, 3.15);
      const landed = swingTime > 2.4;
      if (landed) {
        shoe.position.set(stance, sole, landing);
        // Toes trail behind the standing leg, then level out to land.
        shoe.rotation.set(-0.9 * (1 - ease(swingTime, 2.87, 3.15)), 0, 0);
      }
      // Blend ankles, not cleats, so a turning shoe never swings the leg.
      target.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion).add(shoe.position);
      hip(hipJoint, side, body);
      hipJoint.addScaledVector(thigh, 0.45).addScaledVector(shin, 0.44);
      target.lerp(hipJoint, free);
      if (landed) target.y += 0.012 * Math.sin(Math.PI * free);
      shoe.quaternion.slerp(turned, ease(swingTime, 1.2, 1.55) - ease(swingTime, 2.4, 2.86));
      shoe.position.copy(target).sub(hipJoint.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion));
      bend.lerp(hipJoint.copy(thigh).sub(shin), free);
    }
    if (!stride) return;
    // Alternating two-step intervals. The supporting foot stays in road coordinates.
    const beat = Math.min(steps - 1, Math.floor(stride));
    const moving = beat % 2 === (left === direction > 0 ? 1 : 0);
    const from = stations[moving ? Math.max(0, beat - 1) : beat];
    const to = stations[moving ? Math.min(steps - 1, beat + 1) : beat];
    const k = moving ? ease(stride - beat, 0.06, 0.94) : 0;
    function place(u: number) {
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
    const splay = lerp(left ? -0.19 : 0.04, side * 0.24, ease(stride, 0, 0.3));
    bend.set(splay * Math.cos(yaw) - Math.sin(yaw), 0, -Math.cos(yaw) - splay * Math.sin(yaw));
    // A half step towards the post carries the bike over. Then both feet step back.
    const reach = left ? 0 : ease(t, park + 0.08, park + 0.5);
    const away = left ? ease(t, park + 0.98, park + 1.32) : ease(t, park + 1.14, rest);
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
    let pitch = roll * rolling - 0.13 * Math.max(0, -side * shift);
    // A trailing leg at full reach peels its heel further instead of stretching.
    if (pitch < 0 && rolling) {
      hip(hipJoint, side, body);
      const length = hipJoint.distanceTo(target.copy(shoe.position).setY(0.08 - pitch * 0.12));
      pitch -= 5 * Math.max(0, length - 0.86);
    }
    const pivotZ = pitch < 0 ? -0.064 : 0.15;
    const drift = pivotZ * (1 - Math.cos(pitch));
    // Planted feet point a little outward. They straighten to pass each other.
    const outward = 0.08 * strolling * (1 - Math.sin(Math.PI * k));
    shoe.rotation.set(pitch, yaw - side * outward, 0, 'YXZ');
    // Turn near the ankle, so the legs keep their distance and the right heel stays off the pedal.
    const aside = (left ? -0.122 : 0.075) * outward;
    shoe.position.x += aside * Math.cos(yaw) + drift * Math.sin(yaw);
    shoe.position.z += drift * Math.cos(yaw) - aside * Math.sin(yaw);
    shoe.position.y += soleRise(pitch) + 0.06 * Math.sin(Math.PI * k)
      + 0.046 * Math.sin(Math.PI * away) + 0.04 * Math.sin(Math.PI * reach);
  }

  function grip(end: T.Vector3, side: number) {
    // Both hands stay on the bars: out to the brakes, then the far hand
    // slides in toward the stem. Rolling, the near hand holds the tops.
    end.lerp(target.set(side * 0.2, 0.936, -0.505), ease(t, 0.2, 0.9));
    if (side > 0) {
      const reach = ease(swingTime, 1.28, 1.6) - ease(swingTime, 2.88, 3.35);
      end.lerp(target.set(0.1 - 0.015 * reach, 0.923 + 0.012 * reach, -0.43), ease(swingTime, 1.28, 2.1));
    } else end.lerp(target.set(-0.15, 0.922, -0.44), ease(t, 3, walk + 0.2));
    return end.applyQuaternion(fork.quaternion).add(fork.position).applyQuaternion(bike.quaternion).add(bike.position);
  }

  function hand(end: T.Vector3, side: number, body: T.Mesh, bend: T.Vector3) {
    grip(end, side);
    target.set(side * 0.235, -0.083, -0.09 + 0.025 * idle * Math.sin(clock * 0.83 + side)).applyQuaternion(body.quaternion).add(body.position);
    // The hand nearest the post steadies the bike a moment longer.
    const free = side < 0 ? ease(t, park + 0.98, rest - 0.14) : ease(t, park + 1.07, rest);
    end.lerp(target, free);
    end.x += side * 0.095 * Math.sin(Math.PI * free);
    end.y += 0.045 * Math.sin(Math.PI * free);
    // Soft elbows, pointing down and a little out.
    target.set(side * lerp(0.6, 0.41, free), -0.9 * (1 - free), lerp(0.55, 1, free)).applyAxisAngle(T.Object3D.DEFAULT_UP, body.rotation.y);
    bend.lerp(target, ease(t, 0.2, 0.9));
  }
  return { update, hip, torso, foot, hand };
}
