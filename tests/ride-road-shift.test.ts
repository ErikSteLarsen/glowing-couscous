import test from 'node:test';
import assert from 'node:assert/strict';

import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import {
  createFreeRideRecording, finishRecording, freeRidePlan, MAX_CLIMB_SHIFT_M, MAX_ROAD_SHIFT_M, pauseRecording, restoreRecording, resumeRecording,
  roadM, setCourse, shiftRoad, startRecording, summarizeRecording, tick, toImportPayload, type RideReading, type RideRecording,
} from '../lib/ride/recorder.ts';
import { decodeRows, draftState, draftStructure, encodeSamples, EMPTY_RIDE_DRAFT_DIGEST, joinRideDraft, parseRideDraftWrite } from '../lib/ride/ride-draft.ts';
import { courseForRide, elevationAt, gradientAt } from '../lib/ride/virtual-course.ts';
import { keepWithGroup } from '../lib/ride-together/group.ts';
import { buildActivityTcx } from '../lib/tcx-writer.ts';
import { parseActivityTelemetry } from '../lib/activity-metrics.ts';
import { validateActivityImport } from '../lib/activity-import-service.ts';

const START = Date.UTC(2026, 11, 23, 9);
const plan = freeRidePlan(250);
const lakeside = courseForRide({ id: 'lakeside', revision: 2 });
const pedal = (watts: number): RideReading => ({ powerWatts: watts, heartRateBpm: 140, cadenceRpm: 90, speedMetersPerSecond: null });
const still: RideReading = { powerWatts: 0, heartRateBpm: 100, cadenceRpm: 0, speedMetersPerSecond: 0 };

const begin = () => startRecording(createFreeRideRecording(250, { courseId: 'lakeside' }), plan, START);
const second = (recording: RideRecording, reading: RideReading) => tick(recording, plan, (recording.lastTickAtMs ?? START) + 1000, reading);
function ride(recording: RideRecording, seconds: number, reading = pedal(220), shiftM = 0) {
  for (let i = 0; i < seconds; i += 1) recording = shiftRoad(second(recording, reading), shiftM);
  return recording;
}

/** The 1.5 km climb: the longest stretch of the lap that only goes up. */
const climb = (() => {
  let best = { from: 0, to: 0 };
  let from = 0;
  for (let metre = 1; metre <= lakeside.lengthM; metre += 1) {
    if (gradientAt(metre, lakeside) < 0.01) from = metre;
    else if (metre - from > best.to - best.from) best = { from, to: metre };
  }
  return best;
})();

const gain = (recording: RideRecording) => summarizeRecording(recording, 250).elevationGainMeters!;

test('without a shift the road place is the distance, and shifting leaves the recording it was given alone', () => {
  const recording = ride(begin(), 30);
  assert.equal(roadM(recording), recording.distanceMeters);
  assert.ok(!('roadShiftM' in recording.course!));
  const before = serializeCheckpoint(recording, START);
  const moved = shiftRoad(recording, 500);
  assert.equal(serializeCheckpoint(recording, START), before);
  assert.equal(roadM(moved), recording.distanceMeters + 500);
  assert.equal(moved.distanceMeters, recording.distanceMeters);
  assert.equal(moved.samples, recording.samples);
  assert.equal(moved.laps, recording.laps);
  assert.equal(moved.status, recording.status);
  for (const nothing of [0, Number.NaN, Infinity, MAX_ROAD_SHIFT_M * 2]) assert.equal(shiftRoad(recording, nothing), recording);
});

test('a shift behind the start of the road adds whole laps', () => {
  const recording = ride(begin(), 10);
  for (const metres of [-recording.distanceMeters - 1, -100, -lakeside.lengthM * 3 - 5]) {
    const moved = shiftRoad(recording, metres);
    assert.ok(roadM(moved) >= 0);
    const off = (roadM(moved) - recording.distanceMeters - metres) / lakeside.lengthM;
    assert.ok(Math.abs(off - Math.round(off)) < 1e-9, `${off} laps`);
    assert.ok(Math.abs(second(moved, still).samples.at(-1)!.e! - second(recording, still).samples.at(-1)!.e!) < 0.3);
  }
});

test('the bike model rides the road place while distance grows only by the rider\'s own metres', () => {
  const foot = ride(begin(), 1);
  const onClimb = shiftRoad(foot, climb.from + 200 - roadM(foot));
  const flat = ride(foot, 60);
  const climbing = ride(onClimb, 60);
  assert.ok(climbing.distanceMeters < flat.distanceMeters - 50, 'the climb slows the rider');
  assert.ok(Math.abs((roadM(climbing) - roadM(onClimb)) - (climbing.distanceMeters - onClimb.distanceMeters)) < 1e-6);
});

test('gliding every second up the 1.5 km climb records the climbing of the rider\'s own metres', () => {
  assert.ok(climb.to - climb.from > 1200, `${climb.to - climb.from} m`);
  for (const glideM of [3, -2]) {
    let recording = ride(begin(), 20);
    recording = shiftRoad(recording, climb.from + 100 - roadM(recording));
    const before = gain(recording);
    let expected = 0;
    while (roadM(recording) > climb.from + 20 && roadM(recording) < climb.to - 20) {
      const next = second(recording, pedal(250));
      expected += elevationAt(roadM(next), lakeside) - elevationAt(roadM(recording), lakeside);
      recording = shiftRoad(next, glideM);
    }
    const own = recording.distanceMeters - ride(begin(), 20).distanceMeters;
    const climbed = gain(recording) - before;
    assert.ok(Math.abs(climbed - expected) <= 1, `${climbed} m against ${expected} m`);
    assert.ok(Math.abs(climbed / own - 0.06) < 0.012, `${climbed} m over ${own} m`);
    const steps = recording.samples.slice(21).map((sample, index) => sample.e! - recording.samples[20 + index].e!);
    assert.ok(steps.every((step) => step >= -0.05 && step < 1), 'elevation stays continuous');
  }
});

test('hops add no climbing', () => {
  let recording = ride(begin(), 30, still);
  for (const metres of [3000, -1700, 3000, climb.from, -2500, 9000]) {
    recording = second(shiftRoad(recording, metres), still);
  }
  assert.equal(gain(recording), 0);
  assert.equal(recording.distanceMeters, 0);
  assert.equal(new Set(recording.samples.map((sample) => sample.e)).size, 1);
});

test('hours of small shifts add no rounding noise', () => {
  let recording = ride(begin(), 5, still);
  // Stand on a decimetre boundary, where the smallest error would flip the recorded height.
  recording = { ...recording, course: { ...recording.course!, climbShiftM: Math.round(elevationAt(0, lakeside) * 10) / 10 + 0.05 - elevationAt(0, lakeside) } };
  recording = second(recording, still);
  const start = recording.samples.length - 1;
  for (let i = 0; i < 7200; i += 1) recording = second(shiftRoad(recording, i % 7 < 4 ? 3.7 : -1.9), still);
  assert.equal(new Set(recording.samples.slice(start).map((sample) => sample.e)).size, 1);
});

test('shifts work while paused, and checkpoints and drafts restore the same road place and elevation', () => {
  let recording = pauseRecording(ride(begin(), 40), plan, START + 40_000);
  recording = shiftRoad(shiftRoad(recording, 2500), -40);
  assert.equal(recording.status, 'paused');
  recording = ride(resumeRecording(recording, plan, START + 60_000), 20, pedal(220), 1.3);

  const checkpoint = parseCheckpoint(serializeCheckpoint(recording, START))!.recording;
  const write = {
    writerId: 'writer-123', rev: 1, savedAtMs: START, fromSec: 0, digest: EMPTY_RIDE_DRAFT_DIGEST, rows: encodeSamples(recording.samples),
    title: recording.sessionTitle, origin: null, state: draftState(recording), structure: draftStructure(recording),
  };
  const parsed = parseRideDraftWrite(JSON.parse(JSON.stringify(write)), START);
  assert.ok(parsed.ok);
  const joined = joinRideDraft(parsed.value.state, parsed.value.structure, decodeRows(parsed.value.rows, 0)!, START)!.recording;
  for (const restored of [checkpoint, joined]) {
    assert.deepEqual(restored.course, recording.course);
    assert.equal(roadM(restored), roadM(recording));
    const resumed = second(resumeRecording(restoreRecording(restored), plan, START + 90_000), pedal(220));
    const uninterrupted = second(recording, pedal(220));
    assert.equal(resumed.samples.at(-1)!.e, uninterrupted.samples.at(-1)!.e);
    assert.equal(roadM(resumed), roadM(uninterrupted));
  }

  for (const [key, bad] of [['roadShiftM', MAX_ROAD_SHIFT_M + 1], ['roadShiftM', '5'], ['roadShiftM', null], ['climbShiftM', -MAX_CLIMB_SHIFT_M - 1], ['climbShiftM', {}]] as const) {
    const course = { ...recording.course!, [key]: bad };
    assert.equal(parseCheckpoint(serializeCheckpoint({ ...recording, course: course as never }, START)), null, `${key} ${String(bad)}`);
    assert.equal(parseRideDraftWrite({ ...write, state: { ...write.state, course }, structure: undefined }, START).ok, false);
  }
  // A newer page may send fields this version doesn't know.
  const newer = { ...write, somethingNew: 1, state: { ...write.state, somethingNew: 1, course: { ...recording.course!, somethingNew: 1 } } };
  assert.ok(parseRideDraftWrite(newer, START).ok);
  assert.ok(parseCheckpoint(serializeCheckpoint({ ...recording, course: newer.state.course }, START)));
});

test('saving and exports carry only the rider\'s own distance and continuous elevation', () => {
  let recording = ride(begin(), 120);
  recording = ride(shiftRoad(recording, 3000), 120, pedal(220), 2);
  recording = finishRecording(recording, plan, recording.lastTickAtMs!);
  assert.equal(shiftRoad(recording, 100), recording, 'a finished ride stays put');
  const payload = toImportPayload(recording);
  assert.equal(payload.distanceMeters, Math.round(recording.distanceMeters));
  assert.equal(payload.points.at(-1)!.distanceMeters, recording.samples.at(-1)!.d);
  assert.ok(!JSON.stringify(payload).includes('Shift'));
  assert.ok(payload.points.every((point, index, points) => index === 0 || Math.abs(point.elevationMeters! - points[index - 1].elevationMeters!) < 2));
  const validated = validateActivityImport(payload);
  assert.ok(validated.ok);
  const { laps, distanceMeters, elevationGainMeters, distanceModel, points } = validated.value;
  const telemetry = parseActivityTelemetry(JSON.stringify({ version: 2, laps, distanceMeters, elevationGainMeters, distanceModel, points }))!;
  const xml = buildActivityTcx({ title: 'Ride', startedAt: new Date(START), durationSec: payload.durationSec, distanceMeters: telemetry.distanceMeters, points: telemetry.points, laps: telemetry.laps });
  const distances = [...xml.matchAll(/<DistanceMeters>([\d.]+)<\/DistanceMeters>/g)].map((match) => Number(match[1]));
  assert.ok(distances.length > 100 && Math.max(...distances) <= Math.ceil(recording.distanceMeters));
});

test('choosing another route before the start drops the place on the old one', () => {
  const ready = shiftRoad(createFreeRideRecording(250, { courseId: 'lakeside' }), 900);
  assert.equal(roadM(ready), 900);
  assert.equal(setCourse(ready, 'lakeside').course!.roadShiftM, 900);
  assert.equal(roadM(setCourse(ready, 'world')), 0);
});

test('an hour in an unequal group keeps the recorded altitude near the road and adds no climbing', () => {
  for (const courseId of ['lakeside', 'world', 'drammen'] as const) {
    for (const [leaderW, followerW] of [[300, 100], [100, 300]]) {
      const start = () => startRecording(createFreeRideRecording(250, { courseId }), plan, START);
      let leader = start();
      let follower = start();
      const route = courseForRide(follower.course!);
      let climbed = 0;
      let off = 0;
      /** The closest the record comes to the road in the last twenty minutes. */
      let back = Infinity;
      for (let i = 0; i < 3600; i += 1) {
        leader = second(leader, pedal(leaderW));
        const next = second(follower, pedal(followerW));
        climbed += Math.max(0, elevationAt(roadM(next), route) - elevationAt(roadM(follower), route));
        const move = keepWithGroup({ roadM: roadM(next), speedMps: next.course!.speedMps, leaderRoadM: roadM(leader), leaderSpeedMps: leader.course!.speedMps, place: 1, lapM: route.lengthM });
        follower = move.kind === 'stay' ? next : shiftRoad(next, move.metres);
        off = Math.max(off, Math.abs(follower.course!.climbShiftM ?? 0));
        if (i >= 2400) back = Math.min(back, Math.abs(follower.course!.climbShiftM ?? 0));
      }
      const label = `${courseId}, ${followerW} W behind ${leaderW} W`;
      // Within one climb the record may leave the road, as the rider's own climbing stays theirs. Going down it
      // comes back, so nothing adds up over the hour.
      assert.ok(off < (followerW > leaderW && courseId === 'lakeside' ? 170 : 60), `${label}: ${off} m from the road`);
      assert.ok(back < 3, `${label}: ${back} m from the road at its closest`);
      assert.ok(Math.abs(gain(follower) - climbed) <= 2, `${label}: ${gain(follower)} m against ${climbed} m`);
    }
  }
});

test('altitude owed to the road is paid back only going down, without ever making a rise', () => {
  for (const owed of [-80, 80]) {
    let recording = ride(begin(), 5);
    recording = { ...recording, course: { ...recording.course!, climbShiftM: owed } };
    for (let i = 0; i < 1800; i += 1) {
      const next = second(recording, pedal(220));
      const road = elevationAt(roadM(next), lakeside) - elevationAt(roadM(recording), lakeside);
      const recorded = road + next.course!.climbShiftM! - recording.course!.climbShiftM!;
      if (road >= 0) assert.equal(next.course!.climbShiftM, recording.course!.climbShiftM);
      else assert.ok(recorded <= 1e-9 && Math.abs(next.course!.climbShiftM!) <= Math.abs(recording.course!.climbShiftM!));
      recording = next;
    }
    assert.ok(Math.abs(recording.course!.climbShiftM!) < 10, `${recording.course!.climbShiftM} m left`);
  }
});
