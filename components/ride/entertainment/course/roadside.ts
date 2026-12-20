import * as T from 'three';
import { stopTiming } from '@/lib/ride/dismount';

const { smoothstep: ease, lerp } = T.MathUtils;
const across = 1.6, forward = 2.4;
const sole = -0.009;
const steps = 8;
const lean = 0.22;

// Ankle passes outboard of the pedal, then above the rear bottle.
const swing = new T.CatmullRomCurve3([
  [0.31, 0.46, 0.2], [0.39, 0.7, 0.62], [0.24, 1.09, 0.815],
  [-0.03, 1.225, 0.893], [-0.32, 1.12, 0.865], [-0.36, 0.62, 0.54], [-0.28, sole + 0.09, 0.18],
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
  function update(seconds: number, time: number) {
    t = seconds;
    const progress = T.MathUtils.clamp((t - stopTiming.walk) / (stopTiming.park - stopTiming.walk), 0, 1);
    // Short acceleration ramps at either end, steady pace between them.
    const ramp = 0.12;
    const rampDistance = (u: number) => u * u / (2 * ramp * (1 - ramp));
    if (progress < ramp) stride = steps * rampDistance(progress);
    else if (progress > 1 - ramp) stride = steps * (1 - rampDistance(1 - progress));
    else stride = steps * (progress - ramp / 2) / (1 - ramp);
    const travel = stride / steps;
    bike.position.set(across * ease(travel, 0, 1), 0, -forward * travel);
    bike.rotation.set(0, -Math.atan(6 * across * travel * (1 - travel) / forward), -lean * ease(t, 5.65, 6.25), 'YXZ');
    release = ease(t, 6.22, 6.83);
    idle = ease(t, 6.45, 7);
    rock = idle * Math.sin(time * 1.52);
    return forward * travel * (1 + 0.285 * ease(travel, 0, 1));
  }

  function torso(body: T.Mesh, head: T.Mesh, time: number) {
    const plant = ease(t, 0.1, 0.95), over = ease(t, 0.83, 1.85), stand = ease(t, 1.75, 2.6);
    const push = ease(t, 5.55, 6.18) - release;
    const turn = Math.sin(Math.PI * stride / steps);
    const bob = Math.sin(Math.PI * stride);
    body.position.lerp(target.set(bike.position.x - 0.165 - 0.225 * over + 0.046 * rock + 0.055 * push - 0.13 * turn - 0.21 * idle,
      0.946 + 0.044 * Math.sin(over * Math.PI) - 0.026 * bob * bob + idle * 0.007 * Math.sin(time * 3),
      bike.position.z + 0.065 + 0.074 * stand - 0.23 * turn), plant);
    const tilt = -0.76 - 0.22 * over + 0.47 * stand + 0.44 * release - 0.12 * push;
    body.rotation.set(lerp(body.rotation.x, tilt, plant), -0.18 * stand - 0.75 * turn + 0.23 * idle, -0.12 * push + 0.04 * rock, 'YXZ');
    head.rotation.y = -0.35 * stand + idle * (0.38 + 0.55 * Math.sin(time * 1.1));
    head.rotation.x += stand * 0.07 + idle * 0.05 * Math.sin(time * 2);
  }

  function foot(shoe: T.Mesh, side: number, bend: T.Vector3) {
    const left = side < 0;
    const off = left ? ease(t, 0.14, 0.91) : ease(t, 0.87, 1.23);
    const arc = ease(t, 1.22, 2.55);
    const high = left ? 0 : Math.sin(Math.PI * arc);
    shoe.rotation.x = lerp(shoe.rotation.x, -high * 1.16, off);
    if (left) {
      target.set(-0.5, sole, -0.07);
      shoe.position.lerp(target, off);
      shoe.position.y += 0.075 * Math.sin(off * Math.PI);
    } else {
      swing.getPoint(arc, target);
      target.sub(ankle.set(0, 0.09, 0.122).applyQuaternion(shoe.quaternion));
      shoe.position.lerp(target, off);
      bend.set(0.04 + 1.3 * high, 0.9 * high, -1);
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
      return target.set(across * ease(u, 0, 1) - 0.39 + side * 0.11 - 0.13 * turn - 0.21 * idle, sole,
        -forward * u - 0.23 * turn + (left ? -0.07 : 0.058));
    }
    shoe.position.copy(place(last)).lerp(place(next), k);
    bend.x += 0.8 * Math.sin(Math.PI * stride / steps);
    const away = left ? ease(t, 6.3, 6.65) : ease(t, 6.65, 7);
    shoe.position.x -= 0.21 * away;
    shoe.position.y += 0.102 * Math.sin(Math.PI * k) + 0.065 * Math.sin(Math.PI * away);
  }

  function hand(end: T.Vector3, side: number, body: T.Mesh) {
    const left = side < 0;
    end.lerp(target.set(-0.19, 0.923, -0.44).applyQuaternion(bike.quaternion).add(bike.position),
      left ? ease(t, 1.68, 2.25) : ease(t, 1.35, 2.1));
    const free = left ? ease(t, 1.32, 1.93) : release;
    target.set(side * 0.235, -0.083, -0.09).applyQuaternion(body.quaternion).add(body.position);
    end.lerp(target, free);
    end.y += 0.11 * Math.sin(Math.PI * free);
  }
  return { update, torso, foot, hand };
}
