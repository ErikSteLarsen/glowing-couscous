import test from 'node:test';
import assert from 'node:assert/strict';

import { createRidePlan } from '../lib/ride/ride-plan.ts';
import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import {
  createRecording, finishRecording, restoreRecording, setCourse, startRecording, summarizeRecording,
  tick, toImportPayload, type RideReading, type RideRecording,
} from '../lib/ride/recorder.ts';
import { COURSES, lapClimbM, stopsRiding, type CourseId } from '../lib/ride/virtual-course.ts';
import { createSessionEditorBlock } from '../lib/session-editor.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { validateActivityImport } from '../lib/activity-import-service.ts';
import { parseActivityTelemetry } from '../lib/activity-metrics.ts';
import { buildActivityTcx } from '../lib/tcx-writer.ts';
import { describeRideDistance } from '../lib/ride/distance-model.ts';
import { MAX_ACTIVITY_IMPORT_DISTANCE_METERS } from '../lib/activity-import-limits.ts';

const START = Date.UTC(2026, 10, 20, 7);

function hourPlan() {
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 250;
  return createRidePlan([createSessionEditorBlock({ kind: 'work', durationSec: 3600, target: { metric: 'power' as const, mode: 'absolute' as const, reference: null, low: 200, high: 200 } })], profile);
}

/** Replays one reading per second for `seconds` and finishes the ride. */
function replay(seconds: number, read: (second: number) => Partial<RideReading>, options: { courseId?: CourseId; riderKg?: number | null } = {}): RideRecording {
  const plan = hourPlan();
  let rec = startRecording(createRecording(7, 'Sweet spot', plan, options), plan, START);
  for (let second = 0; second < seconds; second += 1) {
    const reading: RideReading = { powerWatts: null, heartRateBpm: 140, cadenceRpm: 90, speedMetersPerSecond: null, ...read(second) };
    rec = tick(rec, plan, START + (second + 1) * 1000, reading);
  }
  return finishRecording(rec, plan, START + seconds * 1000);
}

const steady = () => ({ powerWatts: 200 });

test('an hour at 200 W covers road-like distance and climbs every lap of the route', () => {
  const lakeside = summarizeRecording(replay(3600, steady), 250);
  assert.ok(lakeside.distanceMeters > 28_500 && lakeside.distanceMeters < 30_000, String(lakeside.distanceMeters));
  const laps = lakeside.distanceMeters / COURSES.lakeside.lengthM;
  assert.ok(Math.abs(lakeside.elevationGainMeters! - laps * lapClimbM(COURSES.lakeside)) < 0.6 * lapClimbM(COURSES.lakeside));
  assert.deepEqual(lakeside.distanceModel, { source: 'power', courseId: 'lakeside', riderKg: 75 });

  const riverside = summarizeRecording(replay(3600, steady, { courseId: 'riverside' }), 250);
  assert.ok(riverside.distanceMeters > 33_000 && riverside.distanceMeters < 34_200, String(riverside.distanceMeters));
  assert.ok(riverside.elevationGainMeters! < lakeside.elevationGainMeters! / 2);
  // The climbing explains the shorter distance on the hilly route.
  assert.ok(lakeside.distanceMeters < riverside.distanceMeters);
});

test('trainer speed does not change distance while power is reported (ERG gear, dropouts)', () => {
  const base = replay(1800, steady).distanceMeters;
  // ERG in a small gear: the trainer reports 15 km/h whatever the effort.
  assert.equal(replay(1800, () => ({ powerWatts: 200, speedMetersPerSecond: 15 / 3.6 })).distanceMeters, base);
  // Speed drops out every other second.
  assert.equal(replay(1800, (s) => ({ powerWatts: 200, speedMetersPerSecond: s % 2 ? null : 4 })).distanceMeters, base);
});

test('samples agree: per-second speed sums to the distance and elevation follows the route', () => {
  const rec = replay(900, steady);
  const fromSpeed = rec.samples.reduce((sum, sample) => sum + (sample.spd ?? 0), 0);
  assert.ok(Math.abs(fromSpeed - rec.distanceMeters) / rec.distanceMeters < 0.01, `${fromSpeed} vs ${rec.distanceMeters}`);
  assert.ok(rec.samples.every((sample, index) => index === 0 || sample.d >= rec.samples[index - 1].d));
  assert.ok(rec.samples.every((sample) => typeof sample.e === 'number'));
});

test('weight slows climbs: a heavier rider covers less of the hilly route', () => {
  const light = replay(1800, steady, { riderKg: 60 }).distanceMeters;
  const heavy = replay(1800, steady, { riderKg: 95 }).distanceMeters;
  assert.ok(light > heavy + 300, `${light} vs ${heavy}`);
});

test('without power, trainer speed moves the rider; with nothing, the rider coasts to a stop', () => {
  const trainerOnly = replay(600, () => ({ speedMetersPerSecond: 8 }));
  assert.ok(Math.abs(trainerOnly.distanceMeters - 4800) < 1);
  assert.equal(summarizeRecording(trainerOnly, 250).distanceModel?.source, 'trainer');
  assert.match(describeRideDistance(summarizeRecording(trainerOnly, 250).distanceModel!), /trainer speed/);

  // A power dropout with trainer speed still reported uses that speed for those seconds.
  const mixed = replay(600, (s) => (s >= 300 ? { speedMetersPerSecond: 8 } : { powerWatts: 200 }));
  const powerOnly = replay(300, steady);
  assert.ok(Math.abs(mixed.distanceMeters - (powerOnly.distanceMeters + 2400)) < 1);
  assert.equal(summarizeRecording(mixed, 250).distanceModel?.source, 'power');

  const noSensors = replay(600, (s) => (s < 120 ? { powerWatts: 200 } : { cadenceRpm: null, heartRateBpm: null }));
  const after = noSensors.samples.at(-1)!;
  assert.equal(after.spd, 0);
  assert.ok(noSensors.distanceMeters < replay(120, steady).distanceMeters + 400);
});

test('at zero power the rider brakes to a stop, but a dropout, a brief dip or a descent keeps them rolling', () => {
  const stopped = replay(330, (s) => ({ powerWatts: s < 300 ? 200 : 0 }), { courseId: 'riverside' }).samples;
  assert.ok(stopped[301].spd! > stopped[299].spd! - 1, 'the first seconds coast');
  const stop = stopped.findIndex((sample) => sample.t >= 300 && sample.spd === 0);
  assert.ok(stop > 303 && stop < 312, `stopped at ${stop}`);
  assert.equal(stopped.at(-1)!.d, stopped[stop].d);

  const dropout = replay(330, (s) => (s < 300 ? steady() : {}), { courseId: 'riverside' }).samples;
  assert.ok(dropout.at(-1)!.spd! > 2);
  const dips = replay(330, (s) => ({ powerWatts: s < 300 || s % 3 === 0 ? 200 : 0 }), { courseId: 'riverside' }).samples;
  assert.ok(dips.at(-1)!.spd! > 5);

  assert.equal(stopsRiding(3, 0), true);
  assert.equal(stopsRiding(9, -0.04), false);
  assert.equal(stopsRiding(10, -0.04), true);
});

test('TempoBuilder totals equal the TCX sent to Strava', () => {
  const rec = replay(3600, (s) => ({ powerWatts: s < 1800 ? 180 : 230 }));
  const summary = summarizeRecording(rec, 250);
  const payload = toImportPayload(rec);
  assert.equal(payload.distanceMeters, summary.distanceMeters);
  assert.equal(payload.elevationGainMeters, summary.elevationGainMeters);
  assert.ok(summary.elevationGainMeters! > 100);
  const validated = validateActivityImport(payload);
  assert.equal(validated.ok, true, validated.ok ? '' : validated.error);
  if (!validated.ok) return;
  assert.deepEqual(validated.value.distanceModel, payload.distanceModel);

  // What the importer stores, read back the way the Strava post reads it.
  const telemetry = parseActivityTelemetry(JSON.stringify({ version: 2, laps: validated.value.laps, distanceMeters: validated.value.distanceMeters, elevationGainMeters: validated.value.elevationGainMeters, distanceModel: validated.value.distanceModel, points: validated.value.points }));
  assert.ok(telemetry);
  assert.deepEqual(telemetry.distanceModel, payload.distanceModel);
  const xml = buildActivityTcx({ title: 'Ride', startedAt: new Date(START), durationSec: payload.durationSec, distanceMeters: telemetry.distanceMeters, points: telemetry.points, laps: telemetry.laps });

  const trackDistances = [...xml.matchAll(/<Trackpoint>.*?<DistanceMeters>([\d.]+)<\/DistanceMeters>/g)].map((match) => Number(match[1]));
  assert.ok(Math.abs(trackDistances.at(-1)! - summary.distanceMeters) <= 1, `${trackDistances.at(-1)} vs ${summary.distanceMeters}`);
  const lapDistances = [...xml.matchAll(/<Lap [^>]*><TotalTimeSeconds>[\d.]+<\/TotalTimeSeconds><DistanceMeters>([\d.]+)<\/DistanceMeters>/g)].map((match) => Number(match[1]));
  assert.ok(Math.abs(lapDistances.reduce((sum, value) => sum + value, 0) - summary.distanceMeters) <= 1);
  const altitudes = [...xml.matchAll(/<AltitudeMeters>([\d.-]+)<\/AltitudeMeters>/g)].map((match) => Number(match[1]));
  assert.equal(altitudes.length, trackDistances.length);
  let gain = 0;
  for (let i = 1; i < altitudes.length; i += 1) gain += Math.max(0, altitudes[i] - altitudes[i - 1]);
  assert.equal(Math.round(gain), summary.elevationGainMeters);
});

test('long rides that are downsampled still send the climbing TempoBuilder shows', () => {
  const rec = replay(6 * 3600, steady);
  assert.ok(rec.samples.length > 20_000);
  const payload = toImportPayload(rec);
  assert.ok(payload.points.length <= 20_000);
  let gain = 0;
  for (let i = 1; i < payload.points.length; i += 1) gain += Math.max(0, (payload.points[i].elevationMeters ?? 0) - (payload.points[i - 1].elevationMeters ?? 0));
  assert.equal(Math.round(gain), payload.elevationGainMeters);
  assert.equal(summarizeRecording(rec, 250).elevationGainMeters, payload.elevationGainMeters);
  assert.ok(Math.abs(payload.points.at(-1)!.distanceMeters! - payload.distanceMeters!) <= 1);
});

test('a ride with trainer speed and a sensor gap is not labelled as power-based', () => {
  const rec = replay(300, (s) => (s === 150 ? { cadenceRpm: null } : { speedMetersPerSecond: 8 }));
  assert.equal(summarizeRecording(rec, 250).distanceModel?.source, 'trainer');
});

test('distance stops at the import limit so the saved total and the file agree', () => {
  const plan = hourPlan();
  let rec = startRecording(createRecording(7, 'Ride', plan), plan, START);
  rec = { ...rec, distanceMeters: MAX_ACTIVITY_IMPORT_DISTANCE_METERS - 10 };
  for (let second = 1; second <= 5; second += 1) rec = tick(rec, plan, START + second * 1000, { powerWatts: null, heartRateBpm: null, cadenceRpm: 90, speedMetersPerSecond: 18 });
  assert.equal(rec.distanceMeters, MAX_ACTIVITY_IMPORT_DISTANCE_METERS);
  assert.equal(toImportPayload({ ...rec, status: 'finished', finishedAtMs: START + 5000 }).distanceMeters, MAX_ACTIVITY_IMPORT_DISTANCE_METERS);
});

test('checkpoints keep the course, and older checkpoints without one still restore', () => {
  const plan = hourPlan();
  let rec = setCourse(createRecording(7, 'Ride', plan), 'riverside');
  rec = startRecording(rec, plan, START);
  assert.equal(setCourse(rec, 'lakeside').course?.id, 'riverside');
  rec = tick(rec, plan, START + 60_000, { powerWatts: 220, heartRateBpm: null, cadenceRpm: 90, speedMetersPerSecond: null });
  const parsed = parseCheckpoint(serializeCheckpoint(rec, START + 60_000));
  assert.ok(parsed);
  assert.deepEqual(parsed.recording.course, rec.course);
  const resumed = tick({ ...restoreRecording(parsed.recording), status: 'running', lastTickAtMs: START + 60_000 }, plan, START + 61_000, { powerWatts: 220, heartRateBpm: null, cadenceRpm: 90, speedMetersPerSecond: null });
  assert.ok(resumed.distanceMeters > rec.distanceMeters);

  const legacy = structuredClone(rec) as RideRecording;
  delete legacy.course;
  for (const sample of legacy.samples) delete sample.e;
  const restored = parseCheckpoint(serializeCheckpoint(legacy, START + 60_000));
  assert.ok(restored);
  const legacyRide = tick({ ...restoreRecording(restored.recording), status: 'running', lastTickAtMs: START + 60_000 }, plan, START + 61_000, { powerWatts: 220, heartRateBpm: null, cadenceRpm: 90, speedMetersPerSecond: 7 });
  assert.ok(Math.abs(legacyRide.distanceMeters - (legacy.distanceMeters + 7)) < 0.01);
  const payload = toImportPayload({ ...legacyRide, status: 'finished', finishedAtMs: START + 61_000 });
  assert.equal(payload.elevationGainMeters, null);
  assert.equal(payload.distanceModel, undefined);
  assert.equal(validateActivityImport(payload).ok, true);

  const bad = JSON.parse(serializeCheckpoint(rec, START)) as { recording: { course: { id: string } } };
  bad.recording.course.id = 'moon';
  assert.equal(parseCheckpoint(JSON.stringify(bad)), null);
  const huge = JSON.parse(serializeCheckpoint(rec, START)) as { recording: { distanceMeters: number } };
  huge.recording.distanceMeters = 1e300;
  assert.equal(parseCheckpoint(JSON.stringify(huge)), null);
});

test('resuming an original Lakeside checkpoint at rest keeps the old road elevation', () => {
  const plan = hourPlan();
  const ride = startRecording(createRecording(7, 'Tempo', plan, { courseId: 'lakeside' }), plan, START);
  assert.equal(ride.course?.revision, 2);
  delete ride.course!.revision;
  ride.distanceMeters = 3310;
  const saved = parseCheckpoint(serializeCheckpoint(ride, START));
  assert.ok(saved);
  const reading = { powerWatts: null, heartRateBpm: null, cadenceRpm: null, speedMetersPerSecond: 0 };
  const resumed = tick(saved.recording, plan, START + 1000, reading);
  assert.equal(resumed.samples.at(-1)?.e, 121.5);
  assert.equal(resumed.distanceMeters, 3310);
});
