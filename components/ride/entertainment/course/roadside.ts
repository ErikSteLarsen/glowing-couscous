import * as T from 'three';
import { walkLength as forward, walkProgress, pushDistance, type riding } from '@/lib/ride/dismount';

const { smoothstep: ease, lerp } = T.MathUtils;
const across = 1.6;
const sole = -0.009;
const steps = 9;
const lean = 0.22;

// Ankle passes outboard of the pedal, then above the rear bottle.
const swing = new T.CatmullRomCurve3([
  [0.33, 0.54, 0.15], [0.315, 0.72, 0.42], [0.15, 1.01, 0.64],
  [-0.07, 1.135, 0.739], [-0.35, 0.98, 0.63], [-0.36, 0.55, 0.42], [-0.26, sole + 0.09, 0.18],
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
  let direction = 1, advance = 0, support = 0, swingWeight = 0, launch = 0;
  const heading = (u: number) => -direction * Math.atan(6 * across * u * (1 - u) / forward);
  const headingShift = (u: number) => 0.5 * Math.sin(heading(u));
  const lift = (u: number) => 0.5 * (1 - Math.cos(heading(u)));

  function update(state: typeof riding, time: number, preparation: number) {
    t = state.seconds;
    const travel = walkProgress(t);
    direction = state.returning ? -1 : 1;
    advance = state.returning ? 2 * forward * (1 - travel) : 0;
    stride = steps * travel;
    launch = state.returning ? pushDistance(t) : 0;
    support = Math.max(ease(t, 0, 0.8), preparation * 0.18);
    swingWeight = ease(t, 0.45, 1.32) - ease(t, 1.76, 2.55);
    // Trace the rear contact patch. The frame follows its tangent.
    bike.position.set(across * ease(travel, 0, 1) - headingShift(travel), 0, -forward * travel + lift(travel));
    const settle = 0.008 * Math.sin(Math.PI * ease(t, 6.22, 6.46));
    bike.rotation.set(0, heading(travel), 0.16 * swingWeight - lean * ease(t, 5.65, 6.25) + settle, 'YXZ');
    release = ease(t, 6.42, 6.9);
    idle = ease(t, 6.38, 7);
    rock = idle * (0.68 + 0.32 * Math.sin(time * 1.52));
    const rolling = ease(t, 2.45, 2.99) - ease(t, 5.21, 5.75);
    return -0.48 * Math.cos(Math.PI * travel) * rolling;
  }

  function torso(body: T.Mesh, head: T.Mesh, time: number) {
    const over = ease(t, 0.66, 1.86), stand = ease(t, 1.85, 2.6);
    const push = ease(t, 5.55, 6.18) - release;
    const turn = Math.sin(Math.PI * stride / steps);
    const bob = Math.sin(Math.PI * stride);
    const shift = -0.03 * bob + 0.048 * rock;
    const compress = ease(t, 0.48, 0.88) - ease(t, 0.9, 1.48);
    const u = stride / steps;
    body.position.lerp(target.set(bike.position.x + 0.44 * headingShift(u) - 0.315 - 0.035 * over + shift + 0.055 * push - 0.05 * turn - 0.21 * idle,
      0.914 + 0.031 * swingWeight - 0.025 * compress - 0.025 * (1 - bob * bob) * turn + 0.014 * stand + idle * 0.006 * Math.sin(time * 3),
      bike.position.z - lift(u) + 0.063 + 0.076 * stand - direction * 0.19 * turn), support);
    const tilt = -0.8 - 0.24 * swingWeight + 0.27 * stand - 0.145 * turn + 0.47 * release - 0.12 * push;
    body.rotation.set(lerp(body.rotation.x, tilt, support), -0.18 * stand - direction * 0.76 * turn + 0.23 * idle
      - 0.24 * swingWeight, -0.12 * push - 0.08 * turn - 0.085 * rock + 0.07 * swingWeight, 'YXZ');
    head.rotation.y = -0.35 * stand - direction * 0.54 * turn + idle * (0.4 + 0.43 * Math.sin(time * 1.1) + 0.16 * Math.sin(time * 2.31));
    head.rotation.x += stand * 0.07 - 0.21 * (ease(t, 5.72, 6.2) - ease(t, 6.42, 6.9)) + idle * 0.05 * Math.sin(time * 2);
  }

  function foot(shoe: T.Mesh, side: number, bend: T.Vector3) {
    const left = side < 0;
    const off = left ? (direction < 0 ? ease(t, 0.04, 0.54) : support) : ease(t, 0.87, 1.23);
    const arc = ease(t, 1.08, 2.57);
    const high = left ? 0 : Math.sin(Math.PI * arc);
    shoe.rotation.y = (left ? -0.33 : 0.18) * Math.sin(Math.PI * off);
    shoe.rotation.x = lerp(shoe.rotation.x, -high * 1.26, off);
    if (left) {
      target.set(-0.44, sole, -0.07 + launch);
      shoe.position.lerp(target, off);
      shoe.position.y += 0.075 * Math.sin(off * Math.PI);
      // Pivot about the toe as the loaded crank starts to drive the bike.
      const push = 0.54 * ease(launch, 0, 0.1) * off;
      shoe.rotation.x -= push;
      shoe.position.y += 0.064 * Math.sin(push);
      shoe.position.z -= 0.064 * (1 - Math.cos(push));
    } else {
      swing.getPoint(arc, target);
      target.sub(ankle.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion));
      shoe.position.lerp(target, off);
      bend.set(0.04 + (1.45 - 3.3 * ease(arc, 0.32, 0.8)) * high, 1.28 * high, -1);
    }
    if (!stride) return;
    // Alternating two-step intervals. The supporting foot stays in road coordinates.
    const beat = Math.min(steps - 1, Math.floor(stride));
    const moving = beat % 2 === (left ? 1 : 0);
    const last = moving ? beat - 0.5 : beat + 0.5;
    const next = moving ? beat + 1.5 : last;
    const k = moving ? ease(stride - beat, 0, 1) : 0;
    const landing = (n: number) => T.MathUtils.clamp((n - 0.5) / (steps - 1), 0, 1);
    function place(u: number) {
      const turn = Math.sin(Math.PI * u);
      const offset = direction < 0 ? advance - 2 * forward * (1 - u) : 0;
      return target.set(across * ease(u, 0, 1) - 0.56 * headingShift(u) - 0.35 + side * 0.09 - 0.05 * turn, sole,
        -forward * u - direction * 0.19 * turn + offset + (left ? -0.07 : 0.058) * (1 - turn));
    }
    const from = landing(last), to = landing(next);
    shoe.position.copy(place(from)).lerp(place(to), k);
    shoe.rotation.y = lerp(heading(from), heading(to), k);
    bend.x -= Math.sin(shoe.rotation.y);
    const away = left ? ease(t, 6.3, 6.65) : ease(t, 6.65, 7);
    shoe.position.x -= 0.21 * away;
    const swingPhase = direction > 0 ? k : 1 - k;
    shoe.rotation.x = Math.sin(Math.PI * k) * (0.78 * swingPhase - 0.52);
    shoe.position.y += 0.102 * Math.sin(Math.PI * k) + 0.065 * Math.sin(Math.PI * away);
  }

  function hand(end: T.Vector3, side: number, body: T.Mesh, bend: T.Vector3) {
    const left = side < 0;
    end.lerp(target.set(-0.19, 0.923, -0.44), left ? 0 : ease(t, 1.35, 2.1));
    end.applyQuaternion(fork.quaternion).add(fork.position).applyQuaternion(bike.quaternion).add(bike.position);
    const free = left ? ease(t, 1.25, 2.04) : release;
    const swing = direction * Math.sin(Math.PI * (stride - 0.45)) * Math.sin(Math.PI * stride / steps);
    target.set(side * 0.235, -0.083, -0.09 + 0.105 * swing).applyQuaternion(body.quaternion).add(body.position);
    end.lerp(target, free);
    end.x += side * 0.095 * Math.sin(Math.PI * free);
    end.y += 0.045 * Math.sin(Math.PI * free);
    // Carry the elbow out and down as the shoulder passes over the bars.
    const relaxed = free * ease(t, 1.87, 2.6);
    target.set(side * (0.94 - 0.53 * relaxed), -1.6 * (1 - relaxed), 0.42 + 0.58 * relaxed).applyAxisAngle(bike.up, body.rotation.y);
    bend.lerp(target, ease(t, 0.34, 0.94));
  }
  return { update, torso, foot, hand };
}
