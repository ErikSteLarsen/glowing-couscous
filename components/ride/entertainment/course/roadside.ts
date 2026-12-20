import * as T from 'three';
import { walkLength as forward, walkProgress, pushDistance, type riding } from '@/lib/ride/dismount';

const { smoothstep: ease, lerp } = T.MathUtils;
const across = 1.6;
const sole = -0.009;
const steps = 7;
const lean = 0.22;

// Ankle passes outboard of the pedal, then above the rear bottle.
const swing = new T.CatmullRomCurve3([
  [0.33, 0.54, 0.15], [0.32, 0.72, 0.46], [0.14, 0.98, 0.69],
  [-0.09, 1.12, 0.792], [-0.35, 0.97, 0.69], [-0.36, 0.55, 0.42], [-0.26, sole + 0.09, 0.18],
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

export function roadsidePose(bike: T.Group) {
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
    release = ease(t, 6.28, 6.83);
    idle = ease(t, 6.38, 7);
    rock = idle * (0.68 + 0.32 * Math.sin(time * 1.52));
    const slope = 6 * across * travel * (1 - travel) / forward;
    const curvature = 6 * across * (1 - 2 * travel) / (forward ** 2 * (1 + slope ** 2) ** 1.5);
    return -Math.atan(curvature) * (ease(t, 2.33, 2.8) - ease(t, 5.42, 5.86));
  }

  function torso(body: T.Mesh, head: T.Mesh, time: number) {
    const over = ease(t, 0.66, 1.86), stand = ease(t, 1.85, 2.6);
    const push = ease(t, 5.55, 6.18) - release;
    const turn = Math.sin(Math.PI * stride / steps);
    const bob = Math.sin(Math.PI * stride);
    const shift = -0.034 * bob + 0.042 * rock;
    body.position.lerp(target.set(bike.position.x - 0.27 - 0.08 * over + shift + 0.055 * push - 0.08 * turn - 0.21 * idle,
      0.914 + 0.031 * swingWeight - 0.025 * bob * bob + 0.029 * stand + idle * 0.006 * Math.sin(time * 3),
      bike.position.z + 0.05 + 0.089 * stand - direction * 0.26 * turn), support);
    const tilt = -0.8 - 0.34 * swingWeight + 0.27 * stand + 0.47 * release - 0.12 * push;
    body.rotation.set(lerp(body.rotation.x, tilt, support), -0.18 * stand - direction * 0.76 * turn + 0.23 * idle
      - 0.44 * swingWeight, -0.12 * push - 0.05 * rock + 0.07 * swingWeight, 'YXZ');
    head.rotation.y = -0.35 * stand - direction * 0.54 * turn + idle * (0.4 + 0.43 * Math.sin(time * 1.1) + 0.16 * Math.sin(time * 2.31));
    head.rotation.x += stand * 0.07 + idle * 0.05 * Math.sin(time * 2);
  }

  function foot(shoe: T.Mesh, side: number, bend: T.Vector3) {
    const left = side < 0;
    const off = left ? (direction < 0 ? ease(t, 0.04, 0.54) : support) : ease(t, 0.87, 1.23);
    const arc = ease(t, 1.12, 2.56);
    const high = left ? 0 : Math.sin(Math.PI * arc);
    shoe.rotation.y = (left ? -0.33 : 0.18) * Math.sin(Math.PI * off);
    shoe.rotation.x = lerp(shoe.rotation.x, -high * 0.88, off);
    if (left) {
      target.set(-0.44, sole, -0.07 + launch);
      shoe.position.lerp(target, off);
      shoe.position.y += 0.075 * Math.sin(off * Math.PI);
    } else {
      swing.getPoint(arc, target);
      target.sub(ankle.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion));
      shoe.position.lerp(target, off);
      bend.set(0.04 + 1.45 * high, 1.05 * high, -1);
    }
    if (!stride) return;
    // Alternating two-step intervals. The supporting foot stays in road coordinates.
    const beat = Math.min(steps - 1, Math.floor(stride));
    const moving = beat % 2 === (left ? 1 : 0);
    const last = moving ? beat - 0.5 : beat + 0.5;
    const next = moving ? beat + 1.5 : last;
    const k = moving ? ease(stride - beat, 0, 1) : 0;
    function place(n: number) {
      const u = T.MathUtils.clamp((n <= 0.5 ? 0 : n >= steps - 0.5 ? steps : n) / steps, 0, 1);
      const turn = Math.sin(Math.PI * u);
      return target.set(across * ease(u, 0, 1) - headingShift(u) - 0.35 + side * 0.09 - 0.08 * turn, sole,
        -forward * u + lift(u) - direction * 0.26 * turn + (direction < 0 ? advance - 2 * forward * (1 - u) : 0) + (left ? -0.07 : 0.058));
    }
    shoe.position.copy(place(last)).lerp(place(next), k);
    bend.x += direction * 0.8 * Math.sin(Math.PI * stride / steps);
    const away = left ? ease(t, 6.3, 6.65) : ease(t, 6.65, 7);
    shoe.position.x -= 0.21 * away;
    const swingPhase = direction > 0 ? k : 1 - k;
    shoe.rotation.x = -0.43 * Math.sin(Math.PI * k) * (1 - swingPhase);
    shoe.position.y += 0.102 * Math.sin(Math.PI * k) + 0.065 * Math.sin(Math.PI * away);
  }

  function hand(end: T.Vector3, side: number, body: T.Mesh) {
    const left = side < 0;
    end.applyQuaternion(bike.quaternion);
    end.lerp(target.set(-0.19, 0.923, -0.44).applyQuaternion(bike.quaternion).add(bike.position),
      left ? ease(t, 1.68, 2.25) : ease(t, 1.35, 2.1));
    const free = left ? ease(t, 1.32, 1.93) : release;
    target.set(side * 0.235, -0.083, -0.09 + 0.13 * Math.sin(Math.PI * stride)).applyQuaternion(body.quaternion).add(body.position);
    end.lerp(target, free);
    end.y += 0.11 * Math.sin(Math.PI * free);
  }
  return { update, torso, foot, hand };
}
