import * as THREE from 'three';
import { defaultLook, swatch, type RiderLook } from '@/lib/ride/rider-look';
import { riding } from '@/lib/ride/dismount';
import { roadsidePose } from './roadside';
import { addHair } from './hair';
import { riderHand } from './rider-hand';
import { cyclingShoe } from './shoe';
import { face, helmet, neck, visor } from './rider-head';
import { aeroGrip, bicycle, graphite, hub, pad, radius } from './bicycle';
import { part, type Point } from './shapes';
import { lowerArm, lowerLeg, shortsLeg, sleeve } from './rider-limbs';
import { torso, trunk } from './rider-torso';
import type { RiderPosition } from '@/lib/ride/rider-pose';

const V = THREE.Vector3;
const tau = Math.PI * 2;
const ink = 0x192330;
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

type Colors = ReturnType<typeof kitColors>;

function rider(group: THREE.Group, kit: Colors, female: boolean) {
  const body = torso(kit, female);
  group.add(body);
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

function limbs(group: THREE.Group, shape: ReturnType<typeof trunk>, side: number, kit: Colors, female: boolean) {
  const crank = part(group, ({ tube, loft }) => {
    tube(graphite, [side * -0.012, 0, 0], [side * 0.008, 0, 0], 0.024);
    loft(graphite, [[0, -0.012, 0, 0.019, 0.042], [0, 0.02, 0, 0.02, 0.044], [0, 0.09, 0, 0.017, 0.031], [0, 0.16, 0, 0.016, 0.027], [0, 0.178, 0, 0.015, 0.022]], 16);
    tube(graphite, [0, 0.172, 0], [side * 0.068, 0.172, 0], 0.0085);
  });
  crank.position.set(side * 0.064, hub.y, hub.z);
  const shoe = cyclingShoe(group, side, kit.shoes);
  const shorts = shortsLeg(shape, kit, side, female);
  const leg = lowerLeg(kit, skin, side, female);
  const arm = sleeve(shape, kit, side, female);
  const reach = lowerArm(ink, skin, side, female);
  const thigh = shorts.mesh, shin = leg.mesh, forearm = reach.mesh;
  group.add(thigh, shin, arm, forearm);
  return { side, crank, shoe, thigh, shin, arm, forearm, shorts, bendKnee: leg.bend, bendElbow: reach.bend, hand: riderHand(side, ink, skin) };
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
  const fitHair = female ? addHair(look.hair, body, head) : null;
  const shape = trunk(female);
  const sides = [-1, 1].map((side) => limbs(group, shape, side, kit, female));
  for (const { crank } of sides) frame.add(crank);
  for (const { hand } of sides) group.add(hand.mesh);
  const grip = poses.hoods.grip.clone();
  let pedalling = 0, aero = 0, hood = 1, drop = 0;
  let phase = Math.PI / 2, angle = poses.hoods.angle, standing = 0, time = 0;

  const axis = new V(), bend = new V(), joint = new V(), start = new V(), end = new V();
  const hinge = new V(), front = new V(), basis = new THREE.Matrix4();
  // y runs down the bone and z faces the outside of the bend, so both bones share the hinge across them.
  function orient(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, length: number) {
    axis.subVectors(to, from);
    mesh.position.copy(from);
    mesh.scale.y = axis.length() / length;
    front.copy(bend).addScaledVector(axis.normalize(), -bend.dot(axis)).normalize();
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(hinge.crossVectors(axis, front), axis, front));
  }
  /** How far the joint that was just solved is folded. Zero is straight. */
  function fold() {
    return axis.subVectors(joint, start).angleTo(front.subVectors(end, joint));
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
      // The pads move the elbow, and with it the side the arm folds towards.
      bend.multiplyScalar(0.02).add(joint).sub(start).addScaledVector(axis, axis.dot(start) - axis.dot(joint));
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

    for (const { side, crank, shoe, thigh, shin, arm, forearm, shorts, bendKnee, bendElbow, hand } of sides) {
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
      bendKnee(fold());
      shorts.fit(body, thigh, seconds || preparation > 0.001 ? stop.spine : undefined);

      start.set(side * (shoulder - 0.014 * aero), 0.498, 0.014).applyQuaternion(body.quaternion).add(body.position);
      end.set(side * grip.x, grip.y, grip.z);

      // The loaded elbow opens a little while the opposite arm relaxes. Grips stay fixed.
      const load = side * pull * (0.03 + standing * 0.045);
      bend.set(side * (0.32 + load), -0.45 + load, 1);
      const free = seconds ? stop.hand(end, side, body, bend) : 0;
      solveJoint(0.303, 0.316, aero);
      arm.fit(body, start, joint);
      orient(forearm, joint, end, 0.316);
      bendElbow(fold());
      const contact = seconds ? stop.contactPoint : grip;
      const onHood = seconds ? (1 - aero - drop) * THREE.MathUtils.smoothstep(-contact.z, 0.44, 0.505) : hood;
      hand.fit(end, forearm, frame, fork, body, contact, onHood, aero, drop, free);
    }
  }

  update('hoods', 0, 0, 0);
  return { group, frame, update };
}
