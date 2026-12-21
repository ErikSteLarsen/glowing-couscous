import assert from 'node:assert/strict';
import test from 'node:test';
import { Line3, Vector3 } from 'three';
import { bikeGaps, gap, loadRider, play, points, rightLeg } from './rider-clearance.mjs';

const rider = await loadRider();
const { walk, park, idle } = rider.stopTiming;
const axis = (mesh) => new Vector3(0, 1, 0).applyQuaternion(mesh.quaternion);
const way = (state) => state.returning ? 'mount' : 'dismount';

test('both leg swings clear the rider and bicycle at every film frame', () => {
  const bottle = new Line3(new Vector3(0, 0.968, 0.395), new Vector3(0, 1.02, 0.59));
  const least = {}, crossings = { dismount: 0, mount: 0 };
  play(rider, ({ state, parts }) => {
    if (state.seconds < 1.2 || state.seconds > park) return;
    const min = least[way(state)] ??= { torso: Infinity, arms: Infinity, thighs: Infinity, leg: Infinity, saddle: Infinity, bottle: Infinity, wheel: Infinity };
    const leg = rightLeg(parts);
    // The tops of the thighs hang side by side, so they pass closer than the rest.
    min.thighs = gap(leg, parts.thighL, min.thighs);
    for (const part of ['shinL', 'shoeL']) min.leg = gap(leg, parts[part], min.leg);
    if (state.seconds > walk) return;
    if (state.seconds >= 2.18 && state.seconds <= 2.38) {
      crossings[way(state)]++;
      const hips = parts.thighR.position.clone().sub(parts.thighL.position);
      const shoulders = new Vector3(1, 0, 0).applyQuaternion(parts.body.quaternion);
      assert.ok(Math.atan2(hips.z, hips.x) > 0.45);
      assert.ok(Math.atan2(shoulders.z, shoulders.x) > 0.2);
      const knee = axis(parts.thighL).angleTo(axis(parts.shinL)) * 180 / Math.PI;
      assert.ok(knee > 10 && knee < 15);
    }
    min.torso = gap(leg, parts.body, min.torso);
    for (const part of ['armL', 'forearmL', 'armR', 'forearmR']) min.arms = gap(leg, parts[part], min.arms);
    const inverse = parts.frame.matrixWorld.clone().invert();
    for (const p of [...leg, ...points(parts.thighR)]) {
      p.applyMatrix4(inverse);
      const z = Math.max(0.2, Math.min(0.37, p.z));
      const width = 0.035 + 0.043 * Math.min(1, (z - 0.2) / 0.09);
      // Include the narrow nose as well as the flared rear pad.
      const nose = Math.hypot(Math.max(0, Math.abs(p.x) - 0.035), p.y - 0.942, Math.max(0, Math.abs(p.z - 0.2) - 0.076)) - 0.019;
      min.saddle = Math.min(min.saddle, nose, Math.hypot(Math.max(0, Math.abs(p.x) - width), p.y - 0.943, p.z - z) - 0.025);
      min.bottle = Math.min(min.bottle, bottle.closestPointToPoint(p, true, new Vector3()).distanceTo(p) - 0.036);
      min.wheel = Math.min(min.wheel, Math.hypot(Math.max(0, Math.abs(p.x) - 0.014),
        Math.max(0, Math.hypot(p.y - 0.334, p.z - 0.5) - 0.334)));
    }
  });
  for (const phase of ['dismount', 'mount']) {
    assert.ok(crossings[phase] >= 5);
    for (const [part, distance] of Object.entries(least[phase])) {
      const needed = { saddle: 0.04, leg: 0.01, thighs: 0.005 }[part] ?? 0;
      assert.ok(distance > needed, `${phase} ${part} gap ${distance} m`);
    }
  }
});

test('shoes and shins stay 3 cm clear of the bike on both walks', () => {
  const frames = { dismount: 0, mount: 0 };
  play(rider, ({ state, parts }) => {
    if (state.seconds < walk || state.seconds > park) return;
    frames[way(state)]++;
    for (const [part, distance] of Object.entries(bikeGaps(parts)))
      assert.ok(distance >= 0.03, `${way(state)} at ${state.seconds.toFixed(2)} s: ${(distance * 100).toFixed(1)} cm from the ${part}`);
  });
  assert.ok(frames.dismount > 100 && frames.mount > 100);
});

/** Road positions of the parts that carry the eye, with the ride home's advance taken in. */
function stance({ parts, advance }) {
  return Object.fromEntries(Object.entries({ hips: 'body', head: 'head', bike: 'frame', handL: 'forearmL', handR: 'forearmR' })
    .map(([name, part]) => [name, parts[part].position.clone().setZ(parts[part].position.z - advance)]));
}

test('the walk keeps pace with the bike and both joins keep their momentum', () => {
  let last, lastPace;
  play(rider, (frame) => {
    const { seconds } = frame.state, now = stance(frame), pace = {};
    if (last) for (const part in now) pace[part] = now[part].clone().sub(last[part]).multiplyScalar(30);
    if (last && seconds > walk && seconds < park) {
      const [hips, bike] = [pace.hips, pace.bike].map((v) => v.clone().setY(0).length());
      assert.ok(hips < 1.35 && Math.abs(hips - bike) < 0.25, `hips ${hips.toFixed(2)}, bike ${bike.toFixed(2)} m/s`);
    }
    // Landing, the first steps, the last steps and the pause before getting on.
    if (lastPace?.hips && seconds > 2.9 && seconds < walk + 0.8) {
      for (const part of ['hips', 'head', 'bike']) {
        const push = pace[part].distanceTo(lastPace[part]) * 30;
        assert.ok(push < 8, `${way(frame.state)} ${part} jolts ${push.toFixed(1)} m/s2 at ${seconds.toFixed(2)} s`);
      }
      if (!frame.state.returning && seconds < walk + 0.8) assert.ok(pace.hips.length() > 0.05, 'the rider stops between landing and walking');
    }
    last = now;
    lastPace = pace;
  });
});

test('power can return at any moment across the joins without a jump', () => {
  const { createCyclist, advanceStop, riding, departureDistance } = rider;
  for (let after = 2.4; after <= idle + 0.6; after += 0.4) {
    const cyclist = createCyclist();
    let state = riding, last;
    for (let n = 0; n < 30 * 30; n++) {
      const power = n / 30 > 1.7 + after ? 200 : 0;
      state = advanceStop(state, 0, power, false, 1 / 30);
      const advance = state.returning ? departureDistance(state.seconds) : 0;
      cyclist.update('hoods', power ? 88 : 0, advance, 1 / 30, state.waiting > 0 || state.seconds > 0, state, !power);
      if (power && !state.seconds) break;
      const now = cyclist.group.children.map((part) => part.position.clone().setZ(part.position.z - advance));
      if (last && state.seconds) now.forEach((p, i) => {
        const speed = p.distanceTo(last[i]) * 30;
        assert.ok(speed < 6, `part ${i} moves ${speed.toFixed(1)} m/s at ${state.seconds.toFixed(2)} s, power after ${after.toFixed(1)} s`);
      });
      last = now;
    }
    assert.equal(state.seconds, 0);
  }
});

test('the ride home is under way within about ten seconds', () => {
  let state = { ...rider.riding, seconds: idle }, frames = 0;
  do { state = rider.advanceStop(state, 0, 200, false, 1 / 30); frames++; } while (state.seconds);
  assert.ok(frames / 30 < 10.4);
});
