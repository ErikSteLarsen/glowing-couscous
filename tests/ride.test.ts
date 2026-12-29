import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFile } from 'node:fs/promises';

import { cadenceFromCrank, parseCscMeasurement, parseCyclingPowerMeasurement, parseHeartRateMeasurement, parseIndoorBikeData, speedFromWheel } from '../lib/ride/ble-parsers.ts';
import { encodeRequestControl, encodeSetIndoorBikeSimulation, encodeSetTargetPower, encodeStartOrResume, parseControlPointResponse } from '../lib/ride/ftms-control.ts';
import { applyBias, createRidePlan, ergTargetChanged, planHasPowerTargets, targetWattsAt } from '../lib/ride/ride-plan.ts';
import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import {
  addReading, advanceStep, createFreeRideRecording, createRecording, downsampleSamples, freeRidePlan, finishRecording, pauseRecording, previousStep, recordReading,
  restoreRecording, resumeRecording, startRecording, summarizeRecording, tick, toImportPayload, type RideSample,
  followedWorkout, hasPreviousStep,
} from '../lib/ride/recorder.ts';
import { createSessionEditorBlock } from '../lib/session-editor.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { validateActivityImport } from '../lib/activity-import-service.ts';
import { normalizedPowerFrom } from '../lib/measured-power-load.ts';
import { rideTo } from './ride-ticks.ts';

function bytes(...values: number[]) {
  return Uint8Array.from(values);
}

test('indoor bike data decodes speed, cadence, power with the inverted more-data bit', () => {
  // flags 0x0044: speed present (bit0 clear), cadence (bit2), power (bit6)
  const data = parseIndoorBikeData(bytes(0x44, 0x00, 0xc4, 0x09, 0xb4, 0x00, 0xfa, 0x00));
  assert.equal(data.speedKmh, 25);
  assert.equal(data.cadenceRpm, 90);
  assert.equal(data.powerWatts, 250);
  assert.equal(data.heartRateBpm, null);
});

test('FTMS and wheel speed both accept 50 m/s and ignore higher readings', () => {
  assert.equal(parseIndoorBikeData(bytes(0, 0, 0x50, 0x46)).speedKmh, 180);
  assert.equal(parseIndoorBikeData(bytes(0, 0, 0x51, 0x46)).speedKmh, null);
  const start = { revolutions: 0, eventTime: 0 };
  assert.equal(speedFromWheel(start, { revolutions: 25, eventTime: 1024 }, 2, 1024), 50);
  assert.equal(speedFromWheel(start, { revolutions: 25, eventTime: 1023 }, 2, 1024), null);
});

test('indoor bike data decodes every optional field in order', () => {
  const packet = bytes(
    0xfe, 0x1f, // all flags except bit0 (speed present)
    0x10, 0x27, // speed 100.00 km/h
    0x88, 0x13, // avg speed 50.00
    0xa0, 0x00, // cadence 80
    0x96, 0x00, // avg cadence 75
    0x40, 0x42, 0x0f, // distance 1,000,000 m (uint24)
    0xf6, 0xff, // resistance -10
    0x2c, 0x01, // power 300
    0xc8, 0x00, // avg power 200
    0x64, 0x00, 0xff, 0xff, 0xff, // energy 100 kcal, per hour n/a, per minute n/a
    0x8c, // HR 140
    0x46, // MET 7.0
    0x10, 0x0e, // elapsed 3600
    0x2c, 0x01, // remaining 300
  );
  assert.deepEqual(parseIndoorBikeData(packet), {
    speedKmh: 100, averageSpeedKmh: 50, cadenceRpm: 80, averageCadenceRpm: 75, totalDistanceMeters: 1000000, resistanceLevel: -10,
    powerWatts: 300, averagePowerWatts: 200, totalEnergyKcal: 100, energyPerHourKcal: null, energyPerMinuteKcal: null,
    heartRateBpm: 140, metabolicEquivalent: 7, elapsedSec: 3600, remainingSec: 300,
  });
});

test('indoor bike data with more-data set omits speed and rejects truncated packets', () => {
  assert.equal(parseIndoorBikeData(bytes(0x41, 0x00, 0x64, 0x00)).powerWatts, 100);
  assert.equal(parseIndoorBikeData(bytes(0x41, 0x00, 0x64, 0x00)).speedKmh, null);
  assert.equal(parseIndoorBikeData(bytes(0x41, 0x00, 0xff, 0xff)).powerWatts, -1);
  assert.throws(() => parseIndoorBikeData(bytes(0x44, 0x00, 0xc4)), RangeError);
});

test('cycling power measurement reads power and crank data after optional fields', () => {
  // flags: balance (bit0), torque (bit2), wheel (bit4), crank (bit5) = 0x35
  const packet = bytes(0x35, 0x00, 0xe8, 0x03, 0x32, 0x10, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x08, 0x0a, 0x00, 0x00, 0x04);
  const result = parseCyclingPowerMeasurement(packet);
  assert.equal(result.powerWatts, 1000);
  assert.deepEqual(result.wheel, { revolutions: 1, eventTime: 0x0800 });
  assert.deepEqual(result.crank, { revolutions: 10, eventTime1024: 0x0400 });
  assert.deepEqual(parseCyclingPowerMeasurement(bytes(0x00, 0x00, 0x96, 0x00)), { powerWatts: 150, wheel: null, crank: null });
});

test('crank cadence handles uint16 rollover and repeated events', () => {
  assert.equal(cadenceFromCrank(null, { revolutions: 1, eventTime1024: 0 }), null);
  assert.equal(cadenceFromCrank({ revolutions: 10, eventTime1024: 1024 }, { revolutions: 11, eventTime1024: 1024 + 683 }), 90);
  assert.equal(cadenceFromCrank({ revolutions: 0xffff, eventTime1024: 0xff00 }, { revolutions: 0, eventTime1024: 0x0100 }), 120);
  assert.equal(cadenceFromCrank({ revolutions: 5, eventTime1024: 100 }, { revolutions: 5, eventTime1024: 100 }), null);
});

test('CSC measurement and wheel speed', () => {
  const both = parseCscMeasurement(bytes(0x03, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x04, 0x05, 0x00, 0x00, 0x08));
  assert.deepEqual(both, { wheel: { revolutions: 10, eventTime: 1024 }, crank: { revolutions: 5, eventTime1024: 2048 } });
  assert.deepEqual(parseCscMeasurement(bytes(0x02, 0x05, 0x00, 0x00, 0x08)), { wheel: null, crank: { revolutions: 5, eventTime1024: 2048 } });
  assert.equal(speedFromWheel({ revolutions: 0, eventTime: 0 }, { revolutions: 5, eventTime: 1024 }, 2.1, 1024), 10.5);
});

test('heart rate measurement reads uint8 and uint16 formats', () => {
  assert.equal(parseHeartRateMeasurement(bytes(0x00, 0x48)), 72);
  assert.equal(parseHeartRateMeasurement(bytes(0x01, 0x2c, 0x01)), 300);
});

test('FTMS control point encoders and responses', () => {
  assert.deepEqual([...encodeRequestControl()], [0x00]);
  assert.deepEqual([...encodeStartOrResume()], [0x07]);
  assert.deepEqual([...encodeSetTargetPower(300)], [0x05, 0x2c, 0x01]);
  assert.deepEqual([...encodeSetTargetPower(-5)], [0x05, 0xfb, 0xff]);
  assert.deepEqual([...encodeSetTargetPower(40000)], [0x05, 0xff, 0x7f]);
  assert.deepEqual([...encodeSetIndoorBikeSimulation({ gradePercent: 20 })], [0x11, 0x00, 0x00, 0xd0, 0x07, 40, 51]);
  assert.deepEqual([...encodeSetIndoorBikeSimulation({ gradePercent: -1.5 })], [0x11, 0x00, 0x00, 0x6a, 0xff, 40, 51]);
  assert.deepEqual(parseControlPointResponse(bytes(0x80, 0x05, 0x01)), { requestOpcode: 0x05, result: 'success' });
  assert.deepEqual(parseControlPointResponse(bytes(0x80, 0x00, 0x05)), { requestOpcode: 0x00, result: 'control-not-permitted' });
  assert.equal(parseControlPointResponse(bytes(0x05, 0x00)), null);
});

function profileWithFtp(ftpWatts: number | null) {
  const profile = createEmptyPerformanceProfile();
  return { ...profile, cycling: { ...profile.cycling, ftpWatts } };
}

function plan() {
  const warmup = createSessionEditorBlock({ kind: 'warmup', durationSec: 4, target: { metric: 'power' as const, mode: 'relative' as const, reference: 'ftp' as const, low: 50, high: 70 } });
  const work = createSessionEditorBlock({ kind: 'work', durationSec: 3, reps: 2, target: { metric: 'power' as const, mode: 'absolute' as const, reference: null, low: 280, high: 300 } });
  const easy = createSessionEditorBlock({ kind: 'recovery', durationSec: 2, target: null });
  return createRidePlan([warmup, work, easy], profileWithFtp(200));
}

test('ride plan resolves watts, expands reps, ramps warm-ups and leaves free-ride steps empty', () => {
  const ride = plan();
  assert.equal(ride.steps.length, 4);
  assert.equal(ride.totalSec, 12);
  assert.deepEqual(ride.steps.map((step) => [step.startSec, step.startWatts, step.endWatts]), [[0, 100, 140], [4, 290, 290], [7, 290, 290], [10, null, null]]);
  assert.equal(targetWattsAt(ride.steps[0], 2), 120);
  assert.equal(targetWattsAt(ride.steps[1], 1, 10), 319);
  assert.equal(targetWattsAt(ride.steps[3], 1), null);
  assert.equal(applyBias(200, -5), 190);
  assert.equal(planHasPowerTargets(ride), true);
  assert.equal(ergTargetChanged(100, 103), false);
  assert.equal(ergTargetChanged(100, 105), true);
  assert.equal(ergTargetChanged(null, 100), true);
});

test('relative power targets without FTP become free ride', () => {
  const warmup = createSessionEditorBlock({ kind: 'warmup', durationSec: 60, target: { metric: 'power' as const, mode: 'relative' as const, reference: 'ftp' as const, low: 50, high: 70 } });
  const ride = createRidePlan([warmup], profileWithFtp(null));
  assert.equal(ride.steps[0].startWatts, null);
  assert.equal(planHasPowerTargets(ride), false);
});

const reading = (powerWatts: number) => ({ powerWatts, heartRateBpm: 140, cadenceRpm: 90, speedMetersPerSecond: 10 });

test('recorder writes 1 Hz samples, follows steps as laps and pauses without moving time', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = addReading(rec, reading(100));
  rec = addReading(rec, reading(120));
  rec = tick(rec, ride, 1000);
  assert.equal(rec.samples[0].p, 110);
  assert.equal(rec.samples[0].tgt, 100);
  rec = tick(rec, ride, 4000, reading(130));
  assert.equal(rec.timerSec, 4);
  assert.equal(rec.stepIndex, 1);
  assert.deepEqual([rec.laps[0].stepIndex, rec.laps[0].startSec, rec.laps[0].endSec], [0, 0, 4]);
  assert.equal(rec.laps[0].step?.id, ride.steps[0].id);
  rec = pauseRecording(rec, ride, 4500);
  rec = tick(rec, ride, 9000);
  assert.equal(rec.timerSec, 4);
  assert.equal(rec.elapsedSec, 9);
  rec = resumeRecording(rec, ride, 9000);
  rec = advanceStep(rec, ride);
  assert.equal(rec.stepIndex, 2);
  rec = tick(rec, ride, 10000, reading(0));
  // Seconds 1 and 2 had no readings: a dropout, not moving. Second 4 has cadence > 0.
  assert.equal(rec.movingSec, 2 + 0 + 1);
  rec = finishRecording(rec, ride, 10000);
  assert.equal(rec.status, 'finished');
  assert.ok(rec.laps.every((lap) => lap.endSec !== null));
});

test('recorder after the plan keeps recording as a free-ride segment and lap', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = tick(rec, ride, 5000);
  rec = tick(rec, ride, 10000);
  rec = tick(rec, ride, 15000, reading(200));
  assert.deepEqual(rec.segments.map((segment) => [segment.kind, segment.startSec, segment.endSec]), [['workout', 0, 12], ['free', 12, null]]);
  assert.deepEqual(rec.laps.at(-1), { stepIndex: 0, startSec: 12, endSec: null, step: null });
  assert.equal(rec.samples.at(-1)?.tgt, null);
  // With no notifications during a stalled callback, only the latest second has a reading.
  assert.equal(rec.samples[3].p, null);
  assert.equal(rec.samples[10].p, null);
  assert.equal(rec.samples.at(-1)?.p, 200);
});

test('recorder carries partial active seconds across multiple pauses and includes a final pause', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = pauseRecording(rec, ride, 600);
  rec = resumeRecording(rec, ride, 1400);
  rec = pauseRecording(rec, ride, 2000, reading(100));
  assert.equal(rec.timerSec, 1);
  rec = finishRecording(rec, ride, 3500);
  assert.equal(rec.elapsedSec, 3);
  assert.deepEqual(rec.samples.map((sample) => sample.t), [0]);
});

test('summary computes power, heart rate, cadence, work and TSS', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  for (let second = 1; second <= 60; second += 1) rec = tick(addReading(rec, reading(200)), ride, second * 1000);
  const summary = summarizeRecording(rec, 200);
  assert.equal(summary.averagePowerWatts, 200);
  assert.equal(summary.normalizedPowerWatts, 200);
  assert.equal(summary.maxPowerWatts, 200);
  assert.equal(summary.averageHeartRateBpm, 140);
  assert.equal(summary.averageCadenceRpm, 90);
  assert.equal(summary.workKj, 12);
  assert.equal(summary.intensityFactor, 1);
  assert.equal(summary.tss, 2);
  // Distance comes from 200 W through the bike model from a standing start, not the trainer's 10 m/s.
  assert.ok(summary.distanceMeters > 400 && summary.distanceMeters < 520, String(summary.distanceMeters));
  assert.equal(normalizedPowerFrom(2, () => null), null);
});

test('ride save payload passes validation and downsamples long rides', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, Date.UTC(2026, 10, 20, 7));
  rec = rideTo(rec, ride, Date.UTC(2026, 10, 20, 7) + 13000, reading(210));
  rec = finishRecording(rec, ride, Date.UTC(2026, 10, 20, 7) + 13000);
  const payload = toImportPayload(rec);
  assert.equal(payload.startedAt, '2026-11-20T07:00:00.000Z');
  assert.equal(payload.durationSec, 13);
  assert.equal(payload.plannedSessionId, 7);
  assert.deepEqual(payload.laps.map((lap) => [lap.startSec, lap.endSec]), [[0, 4], [4, 7], [7, 10], [10, 12], [12, 13]]);
  const validated = validateActivityImport(payload);
  assert.equal(validated.ok, true, validated.ok ? '' : validated.error);
  // Ride marks its uploads so My activities lists them as recorded here.
  assert.equal(payload.recorder, 'ride');
  assert.equal(validated.ok && validated.value.recorder, 'ride');
  assert.equal(validateActivityImport({ ...payload, recorder: 'garmin' }).ok, false);
  assert.equal(validateActivityImport({ ...payload, recorder: undefined, distanceModel: undefined, rideExecution: undefined }).ok, false);

  const samples: RideSample[] = Array.from({ length: 45000 }, (_, t) => ({ t, p: t % 2 ? 100 : 200, hr: 150, cad: 90, spd: 9, d: t * 9, tgt: null }));
  const points = downsampleSamples(samples);
  assert.ok(points.length <= 20000);
  assert.equal(points.length, 15000);
  assert.deepEqual(points[1], { elapsedSec: 3, powerWatts: 133, heartRateBpm: 150, cadenceRpm: 90, speedMetersPerSecond: 9, distanceMeters: 45 });
});

test('empty ride still produces a valid payload', () => {
  const ride = plan();
  const rec = finishRecording(startRecording(createRecording(7, 'Threshold', ride), ride, 0), ride, 500);
  const validated = validateActivityImport(toImportPayload(rec));
  assert.equal(validated.ok, true);
});

test('checkpoint round-trips, rejects other versions and restores paused', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = tick(rec, ride, 3000, reading(150));
  const parsed = parseCheckpoint(serializeCheckpoint(rec, 3000));
  assert.ok(parsed);
  assert.equal(parsed.savedAtMs, 3000);
  assert.deepEqual(parsed.recording.samples, rec.samples);
  const restored = restoreRecording(parsed.recording);
  assert.equal(restored.status, 'paused');
  assert.equal(restored.lastTickAtMs, null);
  const resumed = tick(resumeRecording(restored, ride, 100000), ride, 101000, reading(150));
  assert.equal(resumed.timerSec, 4);

  assert.equal(parseCheckpoint(serializeCheckpoint(rec, 1).replace('"version":1,"savedAtMs"', '"version":2,"savedAtMs"')), null);
  assert.equal(parseCheckpoint('not json'), null);
  assert.equal(parseCheckpoint(JSON.stringify({ kind: 'tempo-ride', version: 1, savedAtMs: 1, recording: { ...rec, timerSec: 99 } })), null);
});

test('chart maps recorded power onto the plan timeline after a skip', async () => {
  const { planPositionSec, powerBuckets, complianceTone } = await import('../lib/ride/ride-chart.ts');
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = tick(tick(rec, ride, 1000, reading(100)), ride, 2000, reading(100));
  rec = advanceStep(rec, ride); // skip rest of warm-up → plan second 4
  rec = tick(rec, ride, 3000, reading(300));
  assert.equal(planPositionSec(rec, ride), 5);
  const buckets = powerBuckets(rec, ride, ride.totalSec, 100);
  assert.deepEqual(buckets.map((bucket) => [bucket.x, bucket.power, bucket.target]), [[0, 100, 100], [1, 100, 110], [4, 300, 290]]);
  assert.equal(complianceTone(300, 290), 'on');
  assert.equal(complianceTone(330, 290), 'over');
  assert.equal(complianceTone(200, 290), 'under');
  assert.equal(complianceTone(200, null), 'none');
});

test('step intensity zone follows %FTP and falls back to the authored zone', async () => {
  const { stepIntensityZone } = await import('../lib/ride/ride-chart.ts');
  const easy = { startWatts: 120, endWatts: 120, zone: 2 };
  assert.equal(stepIntensityZone(easy, 200), 1);
  assert.equal(stepIntensityZone(easy, 200, 10), 2);
  assert.equal(stepIntensityZone({ startWatts: 100, endWatts: 100, zone: 3 }, 250), 1);
  assert.equal(stepIntensityZone({ startWatts: 150, endWatts: 200, zone: 1 }, 250), 2);
  assert.equal(stepIntensityZone({ startWatts: 250, endWatts: 250, zone: 1 }, 250), 4);
  assert.equal(stepIntensityZone({ startWatts: 300, endWatts: 300, zone: 1 }, 250), 5);
  assert.equal(stepIntensityZone({ startWatts: null, endWatts: null, zone: 3 }, 250), 3);
  assert.equal(stepIntensityZone({ startWatts: 300, endWatts: 300, zone: 2 }, null), 2);
});

test('lap stats average each step and report the open lap', async () => {
  const { summarizeLaps, currentLapStats } = await import('../lib/ride/recorder.ts');
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 200;
  const blocks = [
    createSessionEditorBlock({ kind: 'work', durationSec: 3, target: { metric: 'power' as const, mode: 'relative' as const, reference: 'ftp' as const, low: 50, high: 50 } }),
    createSessionEditorBlock({ kind: 'recovery', durationSec: 10, target: null }),
  ];
  const plan = createRidePlan(blocks, profile);
  let recording = startRecording(createRecording(1, 'Laps', plan), plan, 0);
  for (const [second, power, hr] of [[1, 100, 120], [2, 110, 0], [3, 120, 130], [4, 300, 150], [5, 200, 140]] as const) {
    recording = tick(addReading(recording, { powerWatts: power, heartRateBpm: hr || null, cadenceRpm: 90, speedMetersPerSecond: null }), plan, second * 1000);
  }
  const laps = summarizeLaps(recording);
  assert.equal(laps.length, 2);
  assert.deepEqual(
    { ...laps[0] },
    { stepIndex: 0, startSec: 0, durationSec: 3, averagePowerWatts: 110, maxPowerWatts: 120, averageTargetWatts: 100, averageHeartRateBpm: 125, maxHeartRateBpm: 130, averageCadenceRpm: 90 },
  );
  const open = currentLapStats(recording);
  assert.equal(open?.stepIndex, 1);
  assert.equal(open?.durationSec, 2);
  assert.equal(open?.averagePowerWatts, 250);
  assert.equal(open?.maxHeartRateBpm, 150);
  assert.equal(currentLapStats(createRecording(1, 'x', plan)), null);
});

test('ride app launch detects OS and orders installers', async () => {
  const { detectRideOs, rideDownloadChoices, rideDownloadBase, rideAppLink, rideInstallHints, macArchitectureFromHints, RIDE_DESKTOP_VERSION } = await import('../lib/ride/launch.ts');
  assert.equal(detectRideOs({ platform: 'Windows' }), 'windows');
  assert.equal(detectRideOs({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit' }), 'macos');
  assert.equal(detectRideOs({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }), 'linux');
  assert.equal(detectRideOs({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), 'other');
  assert.equal(detectRideOs({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' }), 'other');
  assert.equal(detectRideOs({}), 'other');

  const desktopPackage = JSON.parse(await readFile(new URL('../desktop/package.json', import.meta.url), 'utf8'));
  assert.equal(RIDE_DESKTOP_VERSION, desktopPackage.version, 'lib/ride/launch.ts must link to the version in desktop/package.json');
  assert.equal(rideDownloadBase(null), `https://github.com/ErikSteLarsen/glowing-couscous/releases/download/desktop-v${desktopPackage.version}`);
  assert.equal(rideDownloadBase(' https://example.com/r/ '), 'https://example.com/r');

  const ids = (downloads: Array<{ id: string }>) => downloads.map((download) => download.id);
  const mac = rideDownloadChoices('macos', 'https://x');
  assert.deepEqual(ids(mac.recommended), ['macos-arm64', 'macos-x64']);
  assert.equal(mac.recommended[0].url, 'https://x/Tempo-Ride-macOS-arm64.dmg');
  assert.deepEqual(ids(rideDownloadChoices('macos', 'https://x', 'x86').recommended), ['macos-x64']);
  assert.deepEqual(ids(rideDownloadChoices('macos', 'https://x', 'arm').recommended), ['macos-arm64']);
  assert.ok(ids(rideDownloadChoices('macos', 'https://x', 'arm').others).includes('macos-x64'));
  assert.deepEqual(ids(rideDownloadChoices('linux').recommended), ['linux-appimage', 'linux-deb']);
  assert.deepEqual(ids(rideDownloadChoices('windows').recommended), ['windows']);
  assert.equal(rideDownloadChoices('windows').others.length, 4);
  assert.equal(rideDownloadChoices('other').recommended.length, 0);
  assert.equal(rideDownloadChoices('other').others.length, 5);
  assert.equal(macArchitectureFromHints({ architecture: 'arm' }), 'arm');
  assert.equal(macArchitectureFromHints({ architecture: 'x86' }), 'x86');
  assert.equal(macArchitectureFromHints({ architecture: '' }), null);
  assert.equal(macArchitectureFromHints(null), null);
  assert.equal(rideAppLink('https://t.app/athlete/ride/4'), 'tempo-ride://open?url=https%3A%2F%2Ft.app%2Fathlete%2Fride%2F4');
  assert.ok(rideInstallHints('linux').some((hint) => hint.includes('chmod +x')));
});

class MockCharacteristic extends EventTarget {
  value: DataView | null = null;
  writes: number[][] = [];
  async startNotifications() { return this; }
  async stopNotifications() { return this; }
  async writeValueWithResponse(value: ArrayBuffer) { this.writes.push([...new Uint8Array(value)]); }
  notify(...packet: number[]) {
    this.value = new DataView(bytes(...packet).buffer);
    this.dispatchEvent(new Event('characteristicvaluechanged'));
  }
}

function mockBluetooth(t: TestContext, characteristics: Map<number, MockCharacteristic>, service?: number) {
  const device = Object.assign(new EventTarget(), {
    id: 'mock-device',
    name: 'Mock device',
    gatt: {
      connect: async () => ({
        getPrimaryService: async (uuid: number) => {
          if (service !== undefined && uuid !== service) throw new Error('Missing service');
          return {
            getCharacteristic: async (uuid: number) => {
              const characteristic = characteristics.get(uuid);
              if (!characteristic) throw new Error('Missing characteristic');
              return characteristic;
            },
          };
        },
      }),
      disconnect() { device.dispatchEvent(new Event('gattserverdisconnected')); },
    },
  });
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => device } });
  t.after(() => Reflect.deleteProperty(navigator, 'bluetooth'));
  return device;
}

test('only a successful trainer connection remembers the device for setup', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  const { pairedTrainerKey } = await import('../lib/ride/paired-trainer-key.ts');
  const calls: [string, string][] = [];
  const window = { localStorage: { setItem(key: string, value: string) { calls.push([key, value]); } } };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: window });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  mockBluetooth(t, new Map([
    [0x2a37, new MockCharacteristic()],
    [0x2a5b, new MockCharacteristic()],
    [0x2ad2, new MockCharacteristic()],
    [0x2ad9, new MockCharacteristic()],
  ]));
  for (const role of ['heartRate', 'cadence', 'trainer'] as const) {
    await manager.connect(role);
    manager.disconnect(role);
    assert.equal(calls.length, role === 'trainer' ? 1 : 0);
  }
  const [[key, value]] = calls;
  assert.equal(key, pairedTrainerKey);
  const trainer = JSON.parse(value);
  assert.equal(trainer.id, 'mock-device');
  assert.equal(trainer.name, 'Mock device');
  assert.ok(trainer.pairedAt > 0);
});

const flushBluetooth = () => new Promise<void>((resolve) => setImmediate(resolve));

for (const { label, role, service, measurement, field, packet } of [
  { label: 'heart rate', role: 'heartRate', service: 0x180d, measurement: 0x2a37, field: 'hr', packet: (value: number) => [0, value] },
  { label: 'FTMS power', role: 'trainer', service: 0x1826, measurement: 0x2ad2, field: 'p', packet: (value: number) => [0x41, 0, value, 0] },
  { label: 'Cycling Power', role: 'trainer', service: 0x1818, measurement: 0x2a63, field: 'p', packet: (value: number) => [0, 0, value, 0] },
] as const) {
  test(`a ride keeps recording ${label} after reconnect with a retained notification session`, async (t) => {
    const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const original = new MockCharacteristic();
    const reconnected = new MockCharacteristic();
    const characteristics = new Map([[measurement, original]]);
    const device = mockBluetooth(t, characteristics, service);
    // Chromium can reuse a browser-side session and continue sending to its original characteristic.
    let recipient: MockCharacteristic | undefined;
    t.mock.method(original, 'startNotifications', async () => {
      recipient = original;
      return original;
    });
    t.mock.method(reconnected, 'startNotifications', async () => {
      recipient ??= reconnected;
      return reconnected;
    });
    t.mock.method(reconnected, 'stopNotifications', async () => {
      await Promise.resolve();
      recipient = undefined;
      return reconnected;
    });

    const manager = new RideDeviceManager();
    t.after(() => manager.dispose());
    const ride = plan();
    await manager.connect(role);
    let recording = startRecording(createRecording(7, 'Threshold', ride), ride, Date.now());
    t.after(manager.subscribeReadings((now) => {
      recording = recordReading(recording, ride, now, manager.getReading(now));
    }));

    recipient?.notify(...packet(120));
    t.mock.timers.tick(1000);
    recording = tick(recording, ride, Date.now(), manager.getReading());
    assert.equal(recording.samples[0][field], 120);

    device.gatt.disconnect();
    assert.equal(manager.getSnapshot()[role].status, 'reconnecting');
    characteristics.set(measurement, reconnected);
    t.mock.timers.tick(1000);
    await flushBluetooth();
    recording = tick(recording, ride, Date.now(), manager.getReading());
    assert.equal(manager.getSnapshot()[role].status, 'connected');

    original.notify(...packet(200));
    recipient?.notify(...packet(145));
    t.mock.timers.tick(1000);
    recording = tick(recording, ride, Date.now(), manager.getReading());
    recipient?.notify(...packet(151));
    t.mock.timers.tick(1000);
    recording = tick(recording, ride, Date.now(), manager.getReading());
    assert.deepEqual(recording.samples.map((sample) => sample[field]), [120, null, 145, 151]);
  });
}

test('a reconnect still subscribes when clearing the old notification session fails', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const reconnected = new MockCharacteristic();
  const characteristics = new Map([[0x2a37, new MockCharacteristic()]]);
  const device = mockBluetooth(t, characteristics, 0x180d);
  t.mock.method(reconnected, 'stopNotifications', async () => { throw new DOMException('GATT operation failed for unknown reason.', 'NetworkError'); });
  const started = t.mock.method(reconnected, 'startNotifications', async () => reconnected);
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('heartRate');

  device.gatt.disconnect();
  characteristics.set(0x2a37, reconnected);
  t.mock.timers.tick(1000);
  await flushBluetooth();
  assert.equal(manager.getSnapshot().heartRate.status, 'connected');
  assert.equal(started.mock.callCount(), 1);
});

test('reselecting the same sensor while it reconnects keeps the replacement subscription', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const original = new MockCharacteristic();
  const reconnecting = new MockCharacteristic();
  const replacement = new MockCharacteristic();
  const characteristics = new Map([[0x2a37, original]]);
  const device = mockBluetooth(t, characteristics);
  const finishStop = Promise.withResolvers<void>();
  let recipient: MockCharacteristic | undefined;
  t.mock.method(reconnecting, 'stopNotifications', async () => {
    await finishStop.promise;
    recipient = undefined;
    return reconnecting;
  });
  t.mock.method(replacement, 'startNotifications', async () => {
    recipient = replacement;
    return replacement;
  });

  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('heartRate');
  device.gatt.disconnect();
  characteristics.set(0x2a37, reconnecting);
  t.mock.timers.tick(1000);
  await flushBluetooth();
  manager.disconnect('heartRate');
  characteristics.set(0x2a37, replacement);
  const connect = manager.connect('heartRate');
  await flushBluetooth();
  finishStop.resolve();
  await connect;

  assert.equal(manager.getSnapshot().heartRate.status, 'connected');
  recipient?.notify(0, 138);
  assert.equal(manager.getReading().heartRateBpm, 138);
});

test('FTMS waits for control indications and reapplies the latest target after reconnect', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const control = new MockCharacteristic();
  const telemetry = new MockCharacteristic();
  const device = mockBluetooth(t, new Map([[0x2ad2, telemetry], [0x2ad9, control]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  manager.setCommand({ mode: 'erg', watts: 100 });
  await manager.connect('trainer');
  telemetry.notify(0x41, 0x00, 150, 0);
  assert.equal(manager.getReading().powerWatts, 150);
  telemetry.notify(0x41, 0x00, 0, 0);
  assert.equal(manager.getReading().powerWatts, 0);
  await flushBluetooth();
  manager.setCommand({ mode: 'erg', watts: 103 });
  assert.deepEqual(control.writes, [[0x00]]);
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07]]);
  control.notify(0x80, 0x07, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes.at(-1), [0x05, 103, 0]);
  control.notify(0x80, 0x05, 0x01);
  await flushBluetooth();

  device.gatt.disconnect();
  assert.equal(manager.getSnapshot().ergAvailable, false);
  t.mock.timers.tick(1000);
  await flushBluetooth();
  assert.deepEqual(control.writes.at(-1), [0x00]);
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  control.notify(0x80, 0x07, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes.at(-1), [0x05, 103, 0]);
});

async function connectErgTrainer(t: TestContext, watts = 100) {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const control = new MockCharacteristic();
  const device = mockBluetooth(t, new Map([[0x2ad2, new MockCharacteristic()], [0x2ad9, control]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  manager.setCommand({ mode: 'erg', watts });
  await manager.connect('trainer');
  await flushBluetooth();
  return { manager, control, device };
}

async function advance(t: TestContext, ms: number) {
  await flushBluetooth();
  t.mock.timers.tick(ms);
  await flushBluetooth();
}

test('FTMS ignores indications that do not answer the pending request', async (t) => {
  const { control } = await connectErgTrainer(t);
  assert.deepEqual(control.writes, [[0x00]]);
  control.notify(0x80, 0x07, 0x01);
  control.notify(0x80, 0x05, 0x01);
  control.notify(0x00, 0x00, 0x01);
  control.notify(0x80, 0x00);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00]]);
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07]]);
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07]]);
  control.notify(0x80, 0x07, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07], [0x05, 100, 0]]);
  control.notify(0x80, 0x05, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07], [0x05, 100, 0]]);
});

test('FTMS times out after 5 s, retries 2 s later and stops after three attempts', async (t) => {
  const { control } = await connectErgTrainer(t);
  assert.deepEqual(control.writes, [[0x00]]);
  await advance(t, 4999);
  assert.deepEqual(control.writes, [[0x00]]);
  await advance(t, 1);
  await advance(t, 1999);
  assert.deepEqual(control.writes, [[0x00]]);
  await advance(t, 1);
  assert.deepEqual(control.writes, [[0x00], [0x00]]);
  await advance(t, 5000);
  await advance(t, 2000);
  assert.deepEqual(control.writes, [[0x00], [0x00], [0x00]]);
  await advance(t, 5000);
  for (let second = 0; second < 60; second += 1) await advance(t, 1000);
  assert.deepEqual(control.writes, [[0x00], [0x00], [0x00]]);
});

test('FTMS retries a refused target from control request, then reports failure until the rider retries', async (t) => {
  const { control, manager } = await connectErgTrainer(t);
  assert.equal(manager.getSnapshot().trainerControl.kind, 'applying');
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  control.notify(0x80, 0x07, 0x01);
  await flushBluetooth();
  control.notify(0x80, 0x05, 0x04);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07], [0x05, 100, 0]]);
  assert.equal(manager.getSnapshot().trainerControl.kind, 'applying');
  await advance(t, 2000);
  assert.deepEqual(control.writes.at(-1), [0x00]);
  control.notify(0x80, 0x00, 0x05);
  await advance(t, 2000);
  assert.deepEqual(control.writes.slice(3), [[0x00], [0x00]]);
  control.notify(0x80, 0x00, 0x05);
  await advance(t, 60_000);
  assert.equal(control.writes.length, 5);
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'failed' });
  // A new target does not quietly restart the budget; the failure stays visible.
  manager.setCommand({ mode: 'free' });
  await advance(t, 60_000);
  assert.equal(control.writes.length, 5);
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'failed' });
  manager.retryControl();
  await flushBluetooth();
  assert.deepEqual(control.writes.at(-1), [0x00]);
  assert.equal(manager.getSnapshot().trainerControl.kind, 'applying');
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  control.notify(0x80, 0x07, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes.at(-1), [0x11, 0, 0, 0, 0, 40, 51]);
  control.notify(0x80, 0x11, 0x01);
  await flushBluetooth();
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'applied', command: { mode: 'free' } });
});

test('the acknowledged ERG target stays shown until the trainer accepts a newer one', async (t) => {
  const { control, manager } = await connectErgTrainer(t);
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  control.notify(0x80, 0x07, 0x01);
  await flushBluetooth();
  control.notify(0x80, 0x05, 0x01);
  await flushBluetooth();
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'applied', command: { mode: 'erg', watts: 100 } });
  manager.setCommand({ mode: 'erg', watts: 200 });
  await flushBluetooth();
  assert.deepEqual(control.writes.at(-1), [0x05, 200, 0]);
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'applied', command: { mode: 'erg', watts: 100 } });
  control.notify(0x80, 0x05, 0x01);
  await flushBluetooth();
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'applied', command: { mode: 'erg', watts: 200 } });
});

test('FTMS abandons a pending response on disconnect and replays the latest command after reconnect', async (t) => {
  const { control, manager, device } = await connectErgTrainer(t);
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07]]);
  device.gatt.disconnect();
  assert.equal(manager.getSnapshot().trainer.status, 'reconnecting');
  assert.equal(manager.getSnapshot().ergAvailable, false);
  manager.setCommand({ mode: 'slope', gradePercent: -5 });
  control.notify(0x80, 0x07, 0x01);
  await advance(t, 999);
  assert.deepEqual(control.writes, [[0x00], [0x07]]);
  await advance(t, 1);
  assert.equal(manager.getSnapshot().trainer.status, 'connected');
  assert.equal(manager.getSnapshot().ergAvailable, true);
  assert.deepEqual(control.writes, [[0x00], [0x07], [0x00]]);
  // The stale procedure's timeout and retry never fire a write.
  await advance(t, 4999);
  assert.deepEqual(control.writes, [[0x00], [0x07], [0x00]]);
  control.notify(0x80, 0x00, 0x01);
  await flushBluetooth();
  control.notify(0x80, 0x07, 0x01);
  await flushBluetooth();
  assert.deepEqual(control.writes, [[0x00], [0x07], [0x00], [0x07], [0x11, 0, 0, 0x0c, 0xfe, 40, 51]]);
  control.notify(0x80, 0x11, 0x01);
  await advance(t, 60_000);
  assert.equal(control.writes.length, 5);
});

test('cadence reads zero at idle, expires when crank notifications go silent and clears on disconnect', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const csc = new MockCharacteristic();
  mockBluetooth(t, new Map([[0x2a5b, csc]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('cadence');
  csc.notify(0x02, 10, 0, 0, 4);
  t.mock.timers.tick(1000);
  csc.notify(0x02, 11, 0, 0, 8);
  assert.equal(manager.getReading().cadenceRpm, 60);
  t.mock.timers.tick(2700);
  assert.equal(manager.getReading().cadenceRpm, 0);
  csc.notify(0x02, 11, 0, 0, 8);
  t.mock.timers.tick(2900);
  assert.equal(manager.getReading().cadenceRpm, 0);
  t.mock.timers.tick(200);
  assert.equal(manager.getReading().cadenceRpm, null);
  manager.disconnect('cadence');
  assert.equal(manager.getReading().cadenceRpm, null);
  csc.notify(0x02, 12, 0, 0, 12);
  assert.equal(manager.getReading().cadenceRpm, null);
});

test('a cancelled GATT connection is closed if it connects after a different device is chosen', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  const oldDevice = mockBluetooth(t, new Map());
  const oldServer = await oldDevice.gatt.connect();
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof oldDevice.gatt.connect>>>();
  t.mock.method(oldDevice.gatt, 'connect', () => pending.promise);
  let connected = false;
  t.mock.method(oldDevice.gatt, 'disconnect', () => { connected = false; });
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());

  const firstConnect = manager.connect('heartRate');
  await flushBluetooth();
  manager.disconnect('heartRate');
  const replacement = new MockCharacteristic();
  mockBluetooth(t, new Map([[0x2a37, replacement]]));
  await manager.connect('heartRate');
  connected = true;
  pending.resolve(oldServer);
  await firstConnect;

  assert.equal(connected, false);
  assert.equal(manager.getSnapshot().heartRate.status, 'connected');
  replacement.notify(0, 120);
  assert.equal(manager.getReading().heartRateBpm, 120);
});

test('skipping after a delayed tick counts elapsed seconds in the step they were ridden', () => {
  const ride = plan();
  const rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  const skipped = advanceStep(rec, ride, 3000, reading(100));
  assert.equal(skipped.stepIndex, 1);
  assert.equal(skipped.stepElapsedSec, 0);
  assert.deepEqual([skipped.laps[0].stepIndex, skipped.laps[0].startSec, skipped.laps[0].endSec], [0, 0, 3]);

  const crossed = advanceStep(rec, ride, 5000, reading(100));
  assert.equal(crossed.stepIndex, 1);
  assert.equal(crossed.stepElapsedSec, 1);
});

test('going back restarts the previous block in a new lap', () => {
  const ride = plan();
  const rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  const skipped = advanceStep(rec, ride, 3000, reading(100));
  const back = previousStep(skipped, ride, 5000, reading(100));
  assert.equal(back.stepIndex, 0);
  assert.equal(back.stepElapsedSec, 0);
  assert.deepEqual(back.laps.map(({ stepIndex, startSec, endSec }) => [stepIndex, startSec, endSec]), [[0, 0, 3], [1, 3, 5], [0, 5, null]]);
  assert.deepEqual(back.laps.map((lap) => lap.step?.id), [ride.steps[0].id, ride.steps[1].id, ride.steps[0].id]);
  assert.equal(previousStep(back, ride).stepIndex, 0);
  assert.equal(previousStep(back, ride).laps.length, 3);

  let freeRide = back;
  while (freeRide.segments.at(-1)?.kind === 'workout') freeRide = advanceStep(freeRide, ride);
  assert.equal(previousStep(freeRide, ride).stepIndex, ride.steps.length - 1);
  assert.equal(previousStep(createRecording(7, 'Threshold', ride), ride).status, 'ready');
});

test('telemetry records 1 Hz while the UI timer is suspended', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = recordReading(rec, ride, 900, reading(100));
  rec = recordReading(rec, ride, 1100, reading(200));
  rec = recordReading(rec, ride, 3200, reading(300));
  assert.deepEqual(rec.samples.map(({ t, p }) => [t, p]), [[0, 100], [1, 200], [2, null]]);
  rec = tick(rec, ride, 4000);
  assert.equal(rec.samples[3].p, 300);
});

test('checkpoint rejects overlapping laps, invalid clock anchors, and impossible timer counts', () => {
  const ride = plan();
  const rec = tick(startRecording(createRecording(7, 'Threshold', ride), ride, 0), ride, 5000, reading(150));
  assert.ok(parseCheckpoint(serializeCheckpoint(rec, 5000)));
  assert.equal(parseCheckpoint(serializeCheckpoint({
    ...rec,
    laps: [{ stepIndex: 0, startSec: 0, endSec: 4 }, { stepIndex: 1, startSec: 3, endSec: null }],
  }, 5000)), null);
  assert.equal(parseCheckpoint(serializeCheckpoint({ ...rec, movingSec: rec.timerSec + 1 }, 5000)), null);
  assert.equal(parseCheckpoint(serializeCheckpoint({ ...rec, elapsedSec: rec.timerSec - 1 }, 5000)), null);
  assert.equal(parseCheckpoint(serializeCheckpoint({ ...rec, activeRemainderMs: 1200 }, 5000)), null);
  assert.equal(parseCheckpoint(serializeCheckpoint(rec, 5000).replace('"savedAtMs":5000', '"savedAtMs":1e999')), null);
});

test('rider can upload valid telemetry when the total distance exceeds the import limit', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  rec = tick(rec, ride, 1000, reading(200));
  const payload = toImportPayload({ ...rec, distanceMeters: 2000001 });
  const result = validateActivityImport(payload);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
});

test('standard FTMS resistance uses one unsigned byte without shifting following values', () => {
  const data = parseIndoorBikeData(bytes(0x61, 0x02, 173, 0xc8, 0, 140));
  assert.equal(data.resistanceLevel, 173);
  assert.equal(data.powerWatts, 200);
  assert.equal(data.heartRateBpm, 140);
});

test('heart rate skips measurements flagged as having poor skin contact', () => {
  assert.equal(parseHeartRateMeasurement(bytes(0x04, 142)), null);
  assert.equal(parseHeartRateMeasurement(bytes(0x06, 142)), 142);
});

test('restoring a paused checkpoint starts both clocks on the same new boundary', () => {
  const ride = plan();
  const started = startRecording(createRecording(7, 'Threshold', ride), ride, 0);
  const paused = pauseRecording(tick(started, ride, 1000, reading(100)), ride, 1900);
  const saved = parseCheckpoint(serializeCheckpoint(paused, 1900));
  assert.ok(saved);
  const restored = restoreRecording(saved.recording);
  const resumed = tick(resumeRecording(restored, ride, 10000), ride, 10100, reading(100));
  assert.equal(resumed.timerSec, 1);
  assert.equal(resumed.elapsedSec, 1);
  assert.ok(parseCheckpoint(serializeCheckpoint(resumed, 10100)));
});

test('summarizes a ride at the upload duration limit without overflowing the stack', () => {
  const ride = plan();
  const timerSec = 36 * 60 * 60;
  const samples = Array.from({ length: timerSec }, (_, t) => ({ t, p: 200, hr: 140, cad: 90, spd: null, d: 0, tgt: 200 }));
  const recording = { ...createRecording(7, 'Endurance', ride), timerSec, elapsedSec: timerSec, samples };
  const summary = summarizeRecording(recording, 200);
  assert.equal(summary.maxPowerWatts, 200);
  assert.equal(summary.normalizedPowerWatts, 200);
  assert.equal(summary.workKj, 25920);
});

test('a ride ticked every second stops at the upload duration limit with a valid payload', () => {
  const ride = freeRidePlan(200);
  const started = startRecording(createFreeRideRecording(200), ride, 0);
  const limit = 36 * 60 * 60;
  const nearLimit = limit - 2;
  const samples = Array.from({ length: nearLimit }, (_, t) => ({ t, p: 200, hr: 140, cad: 90, spd: null, d: 0, tgt: null }));
  const recording = { ...started, timerSec: nearLimit, elapsedSec: nearLimit, movingSec: nearLimit, samples, lastTickAtMs: nearLimit * 1000, elapsedTickAtMs: nearLimit * 1000 };
  const finished = tick(recording, ride, (limit + 2) * 1000, reading(200));
  assert.equal(finished.status, 'finished');
  assert.equal(finished.timerSec, limit);
  assert.equal(finished.finishedAtMs, limit * 1000);
  assert.equal(finished.samples.at(-1)?.p, null);
  const payload = validateActivityImport(toImportPayload(finished));
  assert.equal(payload.ok, true, payload.ok ? '' : payload.error);
});

test('desktop launch preserves the same encoded return destination as the browser ride', async () => {
  const { rideAppLink, rideSessionPath } = await import('../lib/ride/launch.ts');
  const path = rideSessionPath(7, 'home');
  assert.equal(path, '/athlete/ride/7?from=home');
  const url = new URL(rideAppLink(new URL(path, 'https://tempo.example').href));
  assert.equal(url.searchParams.get('url'), 'https://tempo.example/athlete/ride/7?from=home');
  assert.equal(rideSessionPath(7, 'home&device=hr'), '/athlete/ride/7');
});

function installStorage(t: TestContext, local: Map<string, string>, desktop: Array<{ key: string; json: string }> = []) {
  const replace = (key: string, value: unknown) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  };
  const deleted: string[] = [];
  replace('localStorage', {
    get length() { return local.size; },
    key: (index: number) => [...local.keys()][index] ?? null,
    getItem: (key: string) => local.get(key) ?? null,
    setItem: (key: string, value: string) => { local.set(key, value); },
    removeItem: (key: string) => { local.delete(key); },
  });
  replace('window', { tempoDesktop: {
    listRecordings: async () => desktop,
    saveRecording: async () => undefined,
    deleteRecording: async (key: string) => { deleted.push(key); },
  } });
  return { deleted };
}

function recordedRide(sessionId: number, title = 'Threshold') {
  const ride = plan();
  return tick(startRecording(createRecording(sessionId, title, ride), ride, 0), ride, 1000, reading(150));
}

test('ride checkpoint keys are scoped per user and fit the desktop store key rule', async () => {
  const { rideStorageKey } = await import('../lib/ride/recording-store.ts');
  const key = rideStorageKey(2147483647, Number.MAX_SAFE_INTEGER);
  assert.match(key, /^[A-Za-z0-9_-]{1,120}$/);
  assert.notEqual(rideStorageKey(1, 7), rideStorageKey(2, 7));
});

test('recovery keeps the newest matching checkpoint and ignores records under the wrong session key', async (t) => {
  const { readStoredRides, rideStorageKey } = await import('../lib/ride/recording-store.ts');
  const rec = recordedRide(7);
  installStorage(t, new Map([[rideStorageKey(1, 7), serializeCheckpoint(rec, 1000)], [rideStorageKey(1, 8), serializeCheckpoint(rec, 3000)]]), [
    { key: rideStorageKey(1, 7), json: serializeCheckpoint(rec, 2000) },
  ]);
  assert.deepEqual((await readStoredRides(1)).rides.map(({ key, savedAtMs }) => [key, savedAtMs]), [[rideStorageKey(1, 7), 2000]]);
});

test('each checkpoint store retains its legacy backup until it saves a scoped replacement', async (t) => {
  const { saveRideCheckpoint, legacyRideStorageKey, rideStorageKey } = await import('../lib/ride/recording-store.ts');
  const recording = recordedRide(21);
  const legacyKey = legacyRideStorageKey(21);
  const scopedKey = rideStorageKey(1, 21);
  const local = new Map([[legacyKey, serializeCheckpoint(recording, 1000)]]);
  const { deleted } = installStorage(t, local);
  const localWrite = t.mock.method(localStorage, 'setItem', () => { throw new DOMException('Storage full', 'QuotaExceededError'); });
  const desktop = window.tempoDesktop;
  assert.ok(desktop);
  const desktopWrite = t.mock.method(desktop, 'saveRecording', async () => { throw new Error('Disk full'); });

  assert.equal(await saveRideCheckpoint(1, recording), false);
  assert.ok(local.has(legacyKey));
  assert.deepEqual(deleted, []);

  localWrite.mock.restore();
  assert.equal(await saveRideCheckpoint(1, recording), true);
  assert.ok(local.has(scopedKey));
  assert.ok(!local.has(legacyKey));
  assert.deepEqual(deleted, []);

  desktopWrite.mock.restore();
  await saveRideCheckpoint(1, recording);
  assert.deepEqual(deleted, [legacyKey]);
});

test('another user\'s checkpoints are never listed, and legacy checkpoints are flagged for ownership checks', async (t) => {
  const { readStoredRides, rideStorageKey, legacyRideStorageKey } = await import('../lib/ride/recording-store.ts');
  installStorage(t, new Map([
    [rideStorageKey(1, 7), serializeCheckpoint(recordedRide(7, 'Mine'), 1000)],
    [rideStorageKey(2, 9), serializeCheckpoint(recordedRide(9, 'Theirs'), 2000)],
    [legacyRideStorageKey(11), serializeCheckpoint(recordedRide(11, 'Unknown owner'), 3000)],
  ]));
  assert.deepEqual((await readStoredRides(1)).rides.map(({ recording, legacy }) => [recording.sessionTitle, legacy]), [['Unknown owner', true], ['Mine', false]]);
  assert.deepEqual((await readStoredRides(1, 9)).rides, []);
});

test('the notice offers only a local backup for an unverified legacy checkpoint', async () => {
  const { classifyStoredRides } = await import('../lib/ride/recording-store.ts');
  const stored = (sessionId: number, legacy: boolean) => ({ key: `k${sessionId}`, savedAtMs: sessionId, legacy, recording: recordedRide(sessionId) });
  const visible = classifyStoredRides(
    [stored(1, false), stored(2, false), stored(3, true), stored(4, true), stored(5, false)],
    new Map([[1, 'planned'], [3, 'planned'], [5, 'completed']]),
  );
  assert.deepEqual(visible.map(({ ride, state, resumable }) => [ride.recording.sessionId, state, resumable]), [
    [1, 'open', true], [2, 'closed', false], [3, 'open', true], [4, 'backup-only', false], [5, 'closed', false],
  ]);
});

test('clearing a checkpoint removes this user\'s copy and a legacy copy of the session but not another user\'s', async (t) => {
  const { clearRideCheckpoint, rideStorageKey, legacyRideStorageKey } = await import('../lib/ride/recording-store.ts');
  const local = new Map([
    [rideStorageKey(1, 7), 'a'], [legacyRideStorageKey(7), 'b'], [rideStorageKey(2, 7), 'c'],
  ]);
  const { deleted } = installStorage(t, local);
  assert.equal(await clearRideCheckpoint(1, 7), true);
  assert.deepEqual([...local.keys()], [rideStorageKey(2, 7)]);
  assert.deepEqual(deleted, [rideStorageKey(1, 7), legacyRideStorageKey(7), `${rideStorageKey(1, 7)}-saved`]);
});

test('ride session states only include sessions owned by the signed-in athlete', async () => {
  const { createAthleteService } = await import('../lib/athlete-service.ts');
  let where: unknown;
  const db = { session: { findMany: async (args: { where: unknown }) => {
    where = args.where;
    return [
      { id: 3, title: 'Ride', status: 'planned', activity: null },
      { id: 5, title: 'Ride', status: 'planned', activity: { id: 1 } },
    ];
  } } };
  const service = createAthleteService({ db: db as never });
  assert.deepEqual(await service.listRideSessionStates(1, [3, 5, 6]), [
    { id: 3, title: 'Ride', status: 'planned' }, { id: 5, title: 'Ride', status: 'completed' },
  ]);
  assert.deepEqual(where, { id: { in: [3, 5, 6] }, athleteId: 1, OR: [{ date: { not: null } }, { source: 'athlete-started' }] });
  assert.deepEqual(await service.listRideSessionStates(1, []), []);
});

test('CSC wheel event time rolls over, while a decreasing wheel counter is never a forward speed', () => {
  assert.equal(speedFromWheel({ revolutions: 10, eventTime: 0xff00 }, { revolutions: 11, eventTime: 0x0100 }, 2, 1024), 4);
  assert.equal(speedFromWheel({ revolutions: 0xffffffff, eventTime: 1024 }, { revolutions: 0, eventTime: 2048 }, 2, 1024), null);
});

test('a three-hour ride keeps its last checkpoint during a quota failure and retries with all samples', async (t) => {
  const { createRideCheckpointWriter, readStoredRides } = await import('../lib/ride/recording-store.ts');
  installStorage(t, new Map());
  const desktop = window.tempoDesktop;
  assert.ok(desktop);
  t.mock.method(desktop, 'saveRecording', async () => { throw new Error('Disk full'); });
  const writer = createRideCheckpointWriter(1);
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Endurance', ride), ride, 0);
  function rideUntil(endSec: number) {
    for (let second = rec.timerSec + 1; second <= endSec; second += 1) rec = tick(rec, ride, second * 1000, reading(150));
  }
  rideUntil(10790);
  assert.equal(await writer.write(rec, 10_790_000), true);
  const quota = t.mock.method(localStorage, 'setItem', () => { throw new DOMException('Storage full', 'QuotaExceededError'); });
  rideUntil(10795);
  assert.equal(await writer.write(rec, 10_795_000), false);
  assert.equal((await readStoredRides(1, 7)).rides[0].recording.timerSec, 10790);
  quota.mock.restore();
  rideUntil(10800);
  const finished = finishRecording(rec, ride, 10_800_000);
  assert.equal(await writer.write(finished, 10_800_000), true);
  const restored = (await readStoredRides(1, 7)).rides[0];
  const payload = toImportPayload(restored.recording);
  assert.equal(payload.points.length, 10800);
  assert.equal(payload.points.at(-1)?.elapsedSec, 10799);
  assert.equal(validateActivityImport(payload).ok, true);
});

test('the finish screen and the saved ride agree on power load: 250 W for an hour at 250 W FTP is 100 TSS', async () => {
  const { createActivityImportService } = await import('../lib/activity-import-service.ts');
  const ride = plan();
  const timerSec = 3600;
  const samples = Array.from({ length: timerSec }, (_, t) => ({ t, p: 250, hr: null, cad: 90, spd: null, d: 0, tgt: 250 }));
  const recording = { ...createRecording(7, 'Threshold', ride), status: 'finished' as const, timerSec, elapsedSec: timerSec, samples, startedAtMs: 0, finishedAtMs: timerSec * 1000 };
  const payload = toImportPayload(recording);
  assert.equal(summarizeRecording(recording, 250).tss, 100);
  let saved: Record<string, unknown> | null = null;
  // No lap has a block step, so there is no ridden timeline: the ride claims the workout it names.
  const session = {
    findFirst: async () => ({ id: 7, title: 'Threshold', status: 'planned', sport: 'BIKING', source: 'athlete', date: new Date(`${payload.localDay}T00:00:00.000Z`) }),
    updateMany: async () => ({ count: 1 }),
  };
  const activity = {
    findFirst: async () => null,
    create: async ({ data }: { data: Record<string, unknown> }) => {
      saved = data;
      return { id: 1 };
    },
  };
  const db = {
    user: { findUnique: async () => ({ performanceProfileJson: JSON.stringify({ cycling: { ftpWatts: 250 } }) }) },
    session, activity,
    $transaction: async <T>(operation: (tx: unknown) => Promise<T>) => operation({ session, activity }),
  };
  const result = await createActivityImportService({ db: db as never }).importForUser(1, payload);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
  assert.equal(result.ok && result.sessionId, 7);
  assert.equal((saved as unknown as Record<string, unknown>).tss, 100);
});

test('a ride from Sunday 23:45 to Monday 00:45 uploads its real finish time', () => {
  const ride = plan();
  const startedAtMs = Date.parse('2026-11-15T23:45:00.000Z');
  const finishedAtMs = Date.parse('2026-11-16T00:45:00.000Z');
  const samples = Array.from({ length: 3600 }, (_, t) => ({ t, p: 200, hr: null, cad: 90, spd: null, d: 0, tgt: 200 }));
  const recording = { ...createRecording(7, 'Threshold', ride), status: 'finished' as const, timerSec: 3600, elapsedSec: 3600, samples, startedAtMs, finishedAtMs };
  const payload = toImportPayload(recording);
  assert.equal(payload.startedAt, '2026-11-15T23:45:00.000Z');
  assert.equal(payload.finishedAt, '2026-11-16T00:45:00.000Z');
  const validated = validateActivityImport(payload);
  assert.equal(validated.ok, true, validated.ok ? '' : validated.error);
});

test('a standalone payload is the same upload without a planned session, so it keeps power load and finish time', () => {
  const ride = plan();
  let rec = startRecording(createRecording(7, 'Threshold', ride), ride, Date.UTC(2026, 10, 20, 7));
  rec = rideTo(rec, ride, Date.UTC(2026, 10, 20, 7) + 13000, reading(210));
  rec = finishRecording(rec, ride, Date.UTC(2026, 10, 20, 7) + 13000);
  const { plannedSessionId, ...planned } = toImportPayload(rec);
  assert.equal(plannedSessionId, 7);
  const standalone = toImportPayload(rec, { standalone: true });
  assert.equal('plannedSessionId' in standalone, false);
  assert.deepEqual(standalone, { ...planned, standalone: true });
  const validated = validateActivityImport(standalone);
  assert.equal(validated.ok && validated.value.plannedSessionId, null);
});

test('every Bluetooth role asks for its services and name prefixes so Chrome on Linux lists devices', async () => {
  const { requestOptions } = await import('../lib/ride/bluetooth.ts');
  const roles = { trainer: [0x1826, 0x1818], heartRate: [0x180d], cadence: [0x1816] } as const;
  for (const [role, services] of Object.entries(roles) as [keyof typeof roles, readonly number[]][]) {
    const { filters = [], optionalServices = [] } = requestOptions(role);
    for (const service of services) {
      assert.ok(filters.some((filter) => filter.services?.length === 1 && filter.services[0] === service), `${role} filters on ${service}`);
      assert.ok(optionalServices.includes(service), `${role} can read ${service}`);
    }
    assert.ok(filters.some((filter) => filter.namePrefix), `${role} has a name filter`);
  }
  assert.ok(requestOptions('trainer').filters?.some((filter) => filter.namePrefix === 'Tacx'));
});

test('connecting a trainer passes the role request options to the chooser', async (t) => {
  const { RideDeviceManager, requestOptions } = await import('../lib/ride/bluetooth.ts');
  let received: RequestDeviceOptions | null = null;
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async (options: RequestDeviceOptions) => { received = options; throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError'); } } });
  t.after(() => Reflect.deleteProperty(navigator, 'bluetooth'));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('trainer');
  assert.deepEqual(received, requestOptions('trainer'));
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
});

test('picking a device already connected in another role leaves that role connected', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  mockBluetooth(t, new Map([[0x2a37, new MockCharacteristic()]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('heartRate');
  assert.equal(manager.getSnapshot().heartRate.status, 'connected');
  await manager.connect('trainer');
  assert.equal(manager.getSnapshot().heartRate.status, 'connected');
  assert.deepEqual(
    { status: manager.getSnapshot().trainer.status, message: manager.getSnapshot().trainer.message },
    { status: 'error', message: 'Mock device is already connected as your heart-rate sensor.' },
  );
});

test('desktop apps before 0.5.0 cannot finish Google sign-in', async () => {
  const { desktopAppCannotFinishGoogleSignIn, RIDE_DESKTOP_VERSION } = await import('../lib/ride/launch.ts');
  for (const version of ['0.2.2', '0.3.0', '0.4.0', undefined, null, '', 'dev']) {
    assert.equal(desktopAppCannotFinishGoogleSignIn(version), true, String(version));
  }
  for (const version of ['0.5.0', '0.5.1', '0.12.0', '1.0.0', RIDE_DESKTOP_VERSION]) {
    assert.equal(desktopAppCannotFinishGoogleSignIn(version), false, version);
  }
});

test('the all-devices chooser lists every device and still asks for the role services', async () => {
  const { requestOptions } = await import('../lib/ride/bluetooth.ts');
  assert.deepEqual(requestOptions('trainer', true), { acceptAllDevices: true, optionalServices: [0x1826, 0x1818, 0x1816, 0x180d] });
  assert.deepEqual(requestOptions('heartRate', true), { acceptAllDevices: true, optionalServices: [0x180d] });
  const names = requestOptions('trainer').filters?.map((filter) => filter.namePrefix);
  for (const name of ['VANRYSEL-HT-', 'Volt', 'TACX', 'WAHOO KICKR']) assert.ok(names?.includes(name), name);
});

test('closing the filtered chooser offers every device, and that chooser uses acceptAllDevices', async (t) => {
  const { RideDeviceManager, requestOptions } = await import('../lib/ride/bluetooth.ts');
  const received: RequestDeviceOptions[] = [];
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async (options: RequestDeviceOptions) => { received.push(options); throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError'); } } });
  t.after(() => Reflect.deleteProperty(navigator, 'bluetooth'));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  assert.equal(manager.getSnapshot().trainer.offerAllDevices, false);
  await manager.connect('trainer');
  assert.equal(manager.getSnapshot().trainer.offerAllDevices, true);
  await manager.connect('trainer', { allDevices: true });
  assert.deepEqual(received, [requestOptions('trainer'), requestOptions('trainer', true)]);
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
});

test('a picked device without the role service explains what it lacks', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  const device = Object.assign(new EventTarget(), {
    id: 'speaker',
    name: 'Speaker',
    gatt: {
      connect: async () => ({ getPrimaryService: async () => { throw new DOMException('No Services matching UUID found in Device.', 'NotFoundError'); } }),
      disconnect() {},
    },
  });
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => device } });
  t.after(() => Reflect.deleteProperty(navigator, 'bluetooth'));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('trainer', { allDevices: true });
  assert.equal(manager.getSnapshot().trainer.status, 'error');
  assert.equal(manager.getSnapshot().trainer.message, 'This device doesn’t send power, so it can’t be used as a trainer.');
  assert.equal(manager.getSnapshot().trainer.offerAllDevices, true);
  await manager.connect('heartRate', { allDevices: true });
  assert.equal(manager.getSnapshot().heartRate.message, 'This device doesn’t send heart rate.');
});

test('checkpoints the first second and every five seconds, and restores only the committed samples after interruption', async (t) => {
  const { createRideCheckpointWriter, readStoredRides } = await import('../lib/ride/recording-store.ts');
  installStorage(t, new Map());
  const writer = createRideCheckpointWriter(1);
  const ride = plan();
  const started = startRecording(createRecording(23, 'Recovery', ride), ride, 10_000);
  const first = tick(started, ride, 11_000, reading(180));
  const recent = tick(first, ride, 16_000, reading(225));
  const interrupted = tick(recent, ride, 19_000);

  assert.equal(await writer.write(first, 11_000), true);
  assert.equal(writer.write(tick(first, ride, 15_000), 15_000), undefined);
  assert.equal(await writer.write(recent, 16_000), true);
  assert.equal(writer.write(interrupted, 19_000), undefined);

  const { rides: [checkpoint] } = await readStoredRides(1, 23);
  assert.equal(checkpoint.savedAtMs, 16_000);
  assert.deepEqual(checkpoint.recording.samples, recent.samples);
  assert.deepEqual(checkpoint.recording.laps, recent.laps);
  const restored = restoreRecording(checkpoint.recording);
  assert.equal(restored.status, 'paused');
  const restarted = resumeRecording(restored, ride, 500_000);
  const resumed = tick(restarted, ride, 501_000, reading(212));
  assert.equal(resumed.elapsedSec, recent.elapsedSec + 1);
  assert.deepEqual(resumed.samples.slice(0, -1), recent.samples);
  assert.equal(resumed.samples.at(-1)?.p, 212);
});

test('checkpoint writer waits for in-flight desktop saves before deleting and reports a failed cleanup', async (t) => {
  const { createRideCheckpointWriter, readStoredRides } = await import('../lib/ride/recording-store.ts');
  installStorage(t, new Map());
  const desktop = window.tempoDesktop;
  assert.ok(desktop);
  const disk = new Map<string, string>();
  let finishWrite = () => {};
  const canWrite = new Promise<void>((resolve) => { finishWrite = resolve; });
  t.mock.method(desktop, 'saveRecording', async (key: string, json: string) => {
    await canWrite;
    disk.set(key, json);
  });
  t.mock.method(desktop, 'listRecordings', async () => [...disk].map(([key, json]) => ({ key, json })));
  const deletion = t.mock.method(desktop, 'deleteRecording', async () => { throw new Error('Disk unavailable'); });
  const writer = createRideCheckpointWriter(1);
  const write = writer.write(recordedRide(24), 1000);
  const discard = writer.clear(24);
  assert.equal(deletion.mock.callCount(), 0);

  finishWrite();
  assert.equal(await write, true);
  assert.equal(await discard, false);
  assert.equal((await readStoredRides(1, 24)).rides.length, 1);
  deletion.mock.restore();
  t.mock.method(desktop, 'deleteRecording', async (key: string) => { disk.delete(key); });

  assert.equal(await writer.clear(24), true);
  assert.deepEqual((await readStoredRides(1, 24)).rides, []);
});

test('a save receipt identifies an older desktop copy after deletion fails', async (t) => {
  const { clearRideCheckpoint, readStoredRides, rideStorageKey, saveStoredRide } = await import('../lib/ride/recording-store.ts');
  const key = rideStorageKey(1, 25);
  const older = recordedRide(25);
  const newer = rideTo(older, plan(), 61_000, reading(200));
  const local = new Map([[key, serializeCheckpoint(newer, 61_000)]]);
  installStorage(t, local, [{ key, json: serializeCheckpoint(older, 1000) }]);
  const desktop = window.tempoDesktop;
  assert.ok(desktop);
  t.mock.method(desktop, 'saveRecording', async () => { throw new Error('Disk full'); });
  const deleteOnDisk = t.mock.method(desktop, 'deleteRecording', async () => { throw new Error('Disk unavailable'); });

  const result = await saveStoredRide(1, newer, { standalone: false, savedAtMs: 61_000 }, async (_url, init) => {
    assert.equal(JSON.parse(String(init?.body)).durationSec, 61);
    return Response.json({ sessionId: 25 });
  });
  assert.deepEqual(result, { ok: true, sessionId: 25, duplicate: false, cleanupPending: true });
  assert.equal(local.has(key), false);
  const { rides: [remaining] } = await readStoredRides(1, 25);
  assert.equal(remaining.recording.timerSec, 1);
  assert.equal(remaining.savedSessionId, 25);

  deleteOnDisk.mock.restore();
  t.mock.method(desktop, 'listRecordings', async () => []);
  assert.equal(await clearRideCheckpoint(1, 25), true);
  assert.deepEqual(local, new Map());
});

test('an unreadable store leaves a fallback available and a partial save keeps every checkpoint', async (t) => {
  const { readStoredRides, rideStorageKey, saveRideCheckpoint, saveStoredRide } = await import('../lib/ride/recording-store.ts');
  const local = new Map<string, string>();
  installStorage(t, local);
  Object.defineProperty(window, 'indexedDB', {
    get() { throw new DOMException('IndexedDB permission denied', 'SecurityError'); },
  });
  const recording = recordedRide(26);
  assert.equal(await saveRideCheckpoint(1, recording, 1000), true);
  const { rides: [available], complete } = await readStoredRides(1, 26);
  assert.equal(complete, false);
  assert.equal(available.recording.timerSec, 1);

  assert.deepEqual(
    await saveStoredRide(1, available.recording, { standalone: false, savedAtMs: available.savedAtMs, keepCheckpoint: !complete }, async () => Response.json({ sessionId: 26 })),
    { ok: true, sessionId: 26, duplicate: false, cleanupPending: true },
  );
  assert.ok(local.has(rideStorageKey(1, 26)));
  const { rides: [retained] } = await readStoredRides(1, 26);
  assert.equal(retained.savedSessionId, 26);

  const longer = tick(recording, plan(), 2000, reading(200));
  local.set(rideStorageKey(1, 26), serializeCheckpoint(longer, 2000));
  const { rides: [discovered] } = await readStoredRides(1, 26);
  assert.equal(discovered.recording.timerSec, 2);
  assert.equal(discovered.savedSessionId, undefined);
});

test('forced block, pause, hidden, pagehide and finish checkpoints bypass the cadence', async (t) => {
  const { createRideCheckpointWriter, readStoredRides, subscribeToRideCheckpointEvents } = await import('../lib/ride/recording-store.ts');
  installStorage(t, new Map());
  const lifecycle = new EventTarget();
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  t.mock.property(globalThis, 'window', Object.assign(lifecycle, window));
  Object.defineProperty(globalThis, 'document', { configurable: true, value: document });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
  const writer = createRideCheckpointWriter(1);
  const first = recordedRide(23);
  let current = first;
  let now = 1000;
  const unsubscribe = subscribeToRideCheckpointEvents((persist) => { writer.write(current, now, persist); });
  assert.equal(await writer.write(first, now), true);

  now = 2000;
  current = advanceStep(tick(current, plan(), now), plan());
  assert.equal(await writer.write(current, now, true), true);
  now = 2500;
  current = pauseRecording(current, plan(), now);
  assert.equal(await writer.write(current, now, true), true);
  now = 2700;
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  await writer.flush();
  assert.equal((await readStoredRides(1, 23)).rides[0].savedAtMs, 2700);
  now = 2900;
  lifecycle.dispatchEvent(new Event('pagehide'));
  await writer.flush();
  assert.equal((await readStoredRides(1, 23)).rides[0].savedAtMs, 2900);
  now = 3000;
  assert.equal(await writer.write(finishRecording(current, plan(), now), now, true), true);
  unsubscribe();
  now = 3500;
  lifecycle.dispatchEvent(new Event('pagehide'));
  const { rides: [saved] } = await readStoredRides(1, 23);
  assert.equal(saved.savedAtMs, 3000);
  assert.equal(saved.recording.status, 'finished');
});

test('the ride lock excludes another tab and releases after the recording writer returns', async (t) => {
  const { rideStorageKey, withRideLock } = await import('../lib/ride/recording-store.ts');
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const name = rideStorageKey(42, 7);
  const held = new Set([name]);
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { locks: { async request(key: string, options: { ifAvailable: boolean }, callback: (lock: object | null) => Promise<unknown>) {
      assert.equal(options.ifAvailable, true);
      if (held.has(key)) return callback(null);
      held.add(key);
      try { return await callback({ name: key }); } finally { held.delete(key); }
    } } },
  });
  t.after(() => { if (original) Object.defineProperty(globalThis, 'navigator', original); else Reflect.deleteProperty(globalThis, 'navigator'); });

  assert.equal(await withRideLock(42, 7, async () => assert.fail('another tab owns the ride')), null);
  assert.equal(await withRideLock(43, 7, async () => 'other account'), 'other account');
  assert.equal(await withRideLock(42, 8, async () => 'other session'), 'other session');
  held.delete(name);

  const release = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  const current = withRideLock(42, 7, async () => { started.resolve(); await release.promise; return 'flushed'; });
  await started.promise;
  assert.ok(held.has(name));
  const remount = withRideLock(42, 7, async () => 'reacquired');
  release.resolve();
  assert.equal(await current, 'flushed');
  assert.equal(await remount, 'reacquired');
  assert.ok(!held.has(name));
});

test('an impossible FTMS speed without power leaves a recoverable ride', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  const data = new MockCharacteristic();
  mockBluetooth(t, new Map([[0x2ad2, data]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('trainer');
  const ride = freeRidePlan(null);
  const recording = startRecording(createFreeRideRecording(null), ride, 0);
  data.notify(4, 0, 0xff, 0xff, 150, 0);
  const recorded = tick(recording, ride, 1000, manager.getReading());
  const checkpoint = parseCheckpoint(serializeCheckpoint(recorded, 1000));
  assert.ok(checkpoint);
  const restored = restoreRecording(checkpoint.recording);
  assert.equal(restored.samples[0].cad, 75);
  assert.equal(restored.distanceMeters, 0);
  assert.equal(manager.getReading().speedMetersPerSecond, null);
});

test('missing watts never interrupts live trainer speed and cadence, then full silence recovers once', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const data = new MockCharacteristic();
  const stop = t.mock.method(data, 'stopNotifications');
  mockBluetooth(t, new Map([[0x2ad2, data]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('trainer');
  manager.setRunning(true);
  for (let second = 0; second < 20; second++) {
    data.notify(4, 0, 0xb8, 0x0b, 150, 0);
    await advance(t, 1000);
  }
  assert.equal(manager.getSnapshot().trainer.dataStatus, 'silent');
  assert.equal(manager.getReading().cadenceRpm, 75);
  assert.equal(manager.getReading().speedMetersPerSecond, 30 / 3.6);
  assert.equal(stop.mock.callCount(), 0);
  await advance(t, 30000);
  assert.equal(stop.mock.callCount(), 1);
});

test('a silent trainer refreshes only its power subscription once and zero watts restores health', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const data = new MockCharacteristic();
  const start = t.mock.method(data, 'startNotifications');
  const stop = t.mock.method(data, 'stopNotifications');
  mockBluetooth(t, new Map([[0x2ad2, data]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('trainer');
  const health = () => manager.getSnapshot().trainer.dataStatus;
  assert.equal(health(), 'waiting');
  await advance(t, 10000);
  assert.equal(health(), 'waiting');
  assert.equal(stop.mock.callCount(), 0);
  manager.setRunning(true);
  data.notify(0x41); // truncated
  await advance(t, 10000);
  assert.equal(health(), 'silent');
  assert.equal(start.mock.callCount(), 2);
  await advance(t, 30000);
  assert.equal(stop.mock.callCount(), 1);
  data.notify(0x41, 0, 0, 0);
  assert.equal(manager.getReading().powerWatts, 0);
  assert.equal(health(), 'live');
  await advance(t, 3001);
  assert.equal(health(), 'waiting');
  await advance(t, 10000);
  assert.equal(health(), 'waiting');
  manager.setRunning(false);
  await advance(t, 30000);
  assert.equal(stop.mock.callCount(), 1);
  manager.setRunning(true);
  data.notify(0x41, 0, 180, 0);
  await advance(t, 10000);
  assert.equal(stop.mock.callCount(), 2);
});

test('manual trainer recovery reuses the device, leaving heart rate and recording subscriptions intact', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const data = new MockCharacteristic();
  mockBluetooth(t, new Map([[0x2a63, data]]), 0x1818);
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('trainer');
  const strap = new MockCharacteristic();
  const heart = mockBluetooth(t, new Map([[0x2a37, strap]]));
  heart.id = 'strap';
  manager.setRunning(true);
  await manager.connect('heartRate');
  await advance(t, 10000);
  strap.notify(0, 140);
  await manager.reconnectTrainer();
  assert.equal(manager.getReading().heartRateBpm, 140);
  let samples = 0;
  manager.subscribeReadings(() => samples++);
  data.notify(0, 0, 220, 0);
  assert.equal(samples, 1);
  assert.equal(manager.getReading().powerWatts, 220);
  assert.equal(manager.getSnapshot().trainer.dataStatus, 'live');
  manager.finish();
  assert.equal(manager.getSnapshot().heartRate.status, 'disconnected');
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
  await manager.connect('heartRate');
  assert.equal(manager.getSnapshot().heartRate.status, 'connected');
});

test('ERG acknowledgement cannot verify power and finish waits for free mode before disconnect', async (t) => {
  const { manager, control, device } = await connectErgTrainer(t);
  const disconnect = t.mock.method(device.gatt, 'disconnect');
  for (const opcode of [0, 7, 5]) {
    control.notify(0x80, opcode, 1);
    await flushBluetooth();
  }
  assert.equal(manager.getSnapshot().trainerControl.kind, 'applied');
  manager.setRunning(true);
  await advance(t, 10000);
  assert.equal(manager.getSnapshot().trainer.dataStatus, 'silent');
  manager.finish();
  await flushBluetooth();
  assert.equal(control.writes.at(-1)?.[0], 0x11);
  assert.equal(disconnect.mock.callCount(), 0);
  control.notify(0x80, 0x11, 1);
  await flushBluetooth();
  assert.equal(disconnect.mock.callCount(), 1);
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
  await advance(t, 30000);
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
});

test('finish bounds an unanswered release and cancels outstanding reconnects', async (t) => {
  const { manager, device } = await connectErgTrainer(t);
  manager.finish();
  await advance(t, 5000);
  await advance(t, 4999);
  assert.equal(manager.getSnapshot().trainer.status, 'connected');
  await advance(t, 1);
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
  manager.setCommand(null);
  await manager.connect('trainer');
  device.gatt.disconnect();
  assert.equal(manager.getSnapshot().trainer.status, 'reconnecting');
  manager.finish();
  await advance(t, 30000);
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
});

/** A trainer that acknowledged 100 W and has not yet answered the next target. */
async function unansweredTarget(t: TestContext) {
  const rig = await connectErgTrainer(t);
  for (const opcode of [0x00, 0x07, 0x05]) {
    rig.control.notify(0x80, opcode, 0x01);
    await flushBluetooth();
  }
  rig.manager.setCommand({ mode: 'erg', watts: 200 });
  await flushBluetooth();
  return { ...rig, disconnect: t.mock.method(rig.device.gatt, 'disconnect') };
}

const flatRoad = [0x11, 0, 0, 0, 0, 40, 51];

test('finish with a target unanswered writes free mode before disconnecting', async (t) => {
  for (const answers of [true, false]) {
    await t.test(answers ? 'and the trainer answers it' : 'and the trainer has stopped answering', async (t) => {
      const { manager, control, disconnect } = await unansweredTarget(t);
      await advance(t, 1500);
      manager.finish();
      await advance(t, 3499);
      assert.deepEqual(control.writes.at(-1), [0x05, 200, 0], 'one procedure at a time');
      await advance(t, 1);
      await advance(t, 1);
      assert.deepEqual(control.writes.at(-1), flatRoad);
      assert.equal(disconnect.mock.callCount(), 0);
      if (answers) control.notify(0x80, 0x11, 0x01);
      // Ten seconds after Finish.
      else await advance(t, 6499);
      await flushBluetooth();
      assert.equal(disconnect.mock.callCount(), 1);
    });
  }
});

test('finish does not wait out a retry delay, and asks for control again if the release is refused', async (t) => {
  const { manager, control, disconnect } = await unansweredTarget(t);
  await advance(t, 5000);
  manager.finish();
  await flushBluetooth();
  assert.deepEqual(control.writes.at(-1), flatRoad);
  control.notify(0x80, 0x11, 0x05);
  await advance(t, 1);
  for (const opcode of [0x00, 0x07]) {
    assert.deepEqual(control.writes.at(-1), [opcode]);
    control.notify(0x80, opcode, 0x01);
    await flushBluetooth();
  }
  assert.deepEqual(control.writes.at(-1), flatRoad);
  assert.equal(disconnect.mock.callCount(), 0);
  control.notify(0x80, 0x11, 0x01);
  await flushBluetooth();
  assert.equal(disconnect.mock.callCount(), 1);
});

test('a write that never settles after its answer does not block later targets', async (t) => {
  const { manager, control } = await unansweredTarget(t);
  control.notify(0x80, 0x05, 0x01);
  await flushBluetooth();
  t.mock.method(control, 'writeValueWithResponse', () => new Promise<never>(() => {}), { times: 1 });
  manager.setCommand({ mode: 'erg', watts: 210 });
  await flushBluetooth();
  control.notify(0x80, 0x05, 0x01);
  await flushBluetooth();
  manager.setCommand({ mode: 'erg', watts: 80 });
  await advance(t, 5000);
  await advance(t, 2000);
  for (const opcode of [0x00, 0x07, 0x05]) {
    control.notify(0x80, opcode, 0x01);
    await flushBluetooth();
  }
  assert.deepEqual(control.writes.at(-1), [0x05, 80, 0]);
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'applied', command: { mode: 'erg', watts: 80 } });
});

test('a resistance range that never arrives falls back to a flat road', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const control = new MockCharacteristic();
  const range = Object.assign(new MockCharacteristic(), { readValue: () => new Promise<never>(() => {}) });
  mockBluetooth(t, new Map([[0x2ad2, new MockCharacteristic()], [0x2ad9, control], [0x2ad6, range]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  manager.setCommand({ mode: 'resistance' });
  await manager.connect('trainer');
  for (const opcode of [0x00, 0x07]) {
    control.notify(0x80, opcode, 0x01);
    await flushBluetooth();
  }
  await advance(t, 5000);
  assert.deepEqual(control.writes.at(-1), flatRoad);
  control.notify(0x80, 0x11, 0x01);
  await flushBluetooth();
  assert.deepEqual(manager.getSnapshot().trainerControl, { kind: 'applied', command: { mode: 'free' } });
});

test('a failed manual reconnect retries the same trainer without a chooser', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const data = new MockCharacteristic();
  const device = mockBluetooth(t, new Map([[0x2ad2, data]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  manager.setRunning(true);
  await manager.connect('trainer');
  await advance(t, 10000);
  t.mock.method(device.gatt, 'connect', async () => { throw new Error('Out of range'); }, { times: 1 });
  await manager.reconnectTrainer();
  assert.equal(manager.getSnapshot().trainer.status, 'reconnecting');
  await advance(t, 1000);
  data.notify(0x41, 0, 172, 0);
  assert.equal(manager.getSnapshot().trainer.dataStatus, 'live');
  assert.equal(manager.getReading().powerWatts, 172);
});

test('a hung notification cleanup cannot block reconnecting the same trainer forever', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const data = new MockCharacteristic();
  const replacement = new MockCharacteristic();
  const characteristics = new Map([[0x2ad2, data]]);
  mockBluetooth(t, characteristics);
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  t.mock.method(data, 'stopNotifications', () => new Promise(() => {}));
  manager.setRunning(true);
  await manager.connect('trainer');
  await advance(t, 10000);
  characteristics.set(0x2ad2, replacement);
  const reconnect = manager.reconnectTrainer();
  await advance(t, 3000);
  await reconnect;
  replacement.notify(0x41, 0, 205, 0);
  assert.equal(manager.getReading().powerWatts, 205);
});

/** A connected trainer whose link or subscription can be made to stop answering, once, on the next attempt. */
async function stallingTrainer(t: TestContext) {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const data = new MockCharacteristic();
  const strap = new MockCharacteristic();
  const device = mockBluetooth(t, new Map([[0x2ad2, data], [0x2a37, strap]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  await manager.connect('trainer');
  const server = await device.gatt.connect();
  const connect = t.mock.method(device.gatt, 'connect');
  const disconnect = t.mock.method(device.gatt, 'disconnect', () => {});
  const drop = () => { device.dispatchEvent(new Event('gattserverdisconnected')); };
  const stall = (stage: 'link' | 'services' | 'subscription') => {
    const hung = Promise.withResolvers<never>();
    if (stage === 'link') connect.mock.mockImplementationOnce(() => hung.promise);
    else if (stage === 'services') connect.mock.mockImplementationOnce(async () => ({ getPrimaryService: () => hung.promise }));
    else t.mock.method(data, 'startNotifications', () => hung.promise, { times: 1 });
    return { fail: () => hung.reject(new Error('late failure')), answer: () => hung.resolve(server as never) };
  };
  const assertLive = (watts: number) => {
    assert.equal(manager.getSnapshot().trainer.status, 'connected');
    assert.equal(getEventListeners(data, 'characteristicvaluechanged').length, 1);
    data.notify(0x41, 0, watts, 0);
    assert.equal(manager.getReading().powerWatts, watts);
  };
  return { manager, data, strap, device, connect, disconnect, drop, stall, assertLive };
}

for (const stage of ['link', 'services', 'subscription'] as const) {
  test(`a reconnect whose ${stage} never answers is abandoned for a new attempt`, async (t) => {
    const { manager, connect, disconnect, drop, stall, assertLive } = await stallingTrainer(t);
    const hung = stall(stage);
    // Past the link stage the browser is connected, so disconnecting reports a lost link.
    if (stage !== 'link') disconnect.mock.mockImplementation(drop);
    drop();
    await advance(t, 1000);
    await advance(t, 29_999);
    assert.equal(connect.mock.callCount(), 1);
    assert.equal(disconnect.mock.callCount(), 0);
    await advance(t, 1);
    assert.equal(manager.getSnapshot().trainer.status, 'reconnecting');
    assert.equal(disconnect.mock.callCount(), 1);
    await advance(t, 1000);
    assert.equal(connect.mock.callCount(), 2);
    assertLive(180);
    hung.fail();
    await advance(t, 120_000);
    assert.equal(connect.mock.callCount(), 2);
    assert.equal(disconnect.mock.callCount(), 1);
    assertLive(185);
  });
}

test('an abandoned reconnect cannot disturb the newer connection, however it ends', async (t) => {
  for (const end of ['fail', 'answer'] as const) {
    await t.test(end, async (t) => {
      const { connect, disconnect, drop, stall, assertLive } = await stallingTrainer(t);
      const old = stall('subscription');
      drop();
      await advance(t, 1000);
      drop();
      await advance(t, 2000);
      assertLive(190);
      old[end]();
      await advance(t, 120_000);
      assert.equal(connect.mock.callCount(), 2);
      assert.equal(disconnect.mock.callCount(), 0);
      assertLive(195);
    });
  }
});

test('a first pairing that fails late leaves the reconnected trainer alone', async (t) => {
  const { manager, disconnect, drop, stall, assertLive } = await stallingTrainer(t);
  manager.disconnect('trainer');
  const first = stall('subscription');
  const pairing = manager.connect('trainer');
  await flushBluetooth();
  drop();
  await advance(t, 1000);
  assertLive(200);
  const disconnects = disconnect.mock.callCount();
  first.fail();
  await pairing;
  assert.equal(disconnect.mock.callCount(), disconnects);
  assertLive(205);
});

test('a first pairing has no deadline, while a manual reconnect does', async (t) => {
  const { manager, connect, disconnect, stall, assertLive } = await stallingTrainer(t);
  manager.setRunning(true);
  await advance(t, 10_000);
  stall('link');
  void manager.reconnectTrainer();
  const disconnects = disconnect.mock.callCount();
  await advance(t, 30_000);
  assert.equal(manager.getSnapshot().trainer.status, 'reconnecting');
  assert.equal(disconnect.mock.callCount(), disconnects + 1);
  await advance(t, 1000);
  assertLive(210);

  manager.disconnect('trainer');
  stall('link');
  void manager.connect('trainer');
  await advance(t, 300_000);
  assert.equal(manager.getSnapshot().trainer.status, 'connecting');
  assert.equal(connect.mock.callCount(), 3);
});

test('disconnecting during a reconnect leaves no deadline, retry or link behind', async (t) => {
  const { manager, data, connect, disconnect, drop, stall } = await stallingTrainer(t);
  const hung = stall('link');
  drop();
  await advance(t, 1000);
  manager.disconnect('trainer');
  assert.equal(disconnect.mock.callCount(), 1);
  await advance(t, 120_000);
  assert.equal(connect.mock.callCount(), 1);
  assert.equal(disconnect.mock.callCount(), 1);
  hung.answer();
  await flushBluetooth();
  assert.equal(disconnect.mock.callCount(), 2, 'a link answered with no owner is closed');
  assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
  assert.equal(getEventListeners(data, 'characteristicvaluechanged').length, 0);
});

test('an abandoned trainer reconnect leaves the same device alone once it is the heart-rate sensor', async (t) => {
  for (const end of ['fail', 'answer'] as const) {
    await t.test(end, async (t) => {
      const { manager, strap, disconnect, drop, stall } = await stallingTrainer(t);
      const old = stall('link');
      drop();
      await advance(t, 1000);
      manager.disconnect('trainer');
      await manager.connect('heartRate');
      const disconnects = disconnect.mock.callCount();
      old[end]();
      await advance(t, 120_000);
      assert.equal(disconnect.mock.callCount(), disconnects);
      assert.equal(manager.getSnapshot().trainer.status, 'disconnected');
      assert.equal(manager.getSnapshot().heartRate.status, 'connected');
      strap.notify(0, 130);
      assert.equal(manager.getReading().heartRateBpm, 130);
    });
  }
});

test('manual ERG refresh rejects stale, recovered, paused or superseded targets', async (t) => {
  const { RideDeviceManager } = await import('../lib/ride/bluetooth.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const control = new MockCharacteristic();
  const data = new MockCharacteristic();
  mockBluetooth(t, new Map([[0x2ad2, data], [0x2ad9, control]]));
  const manager = new RideDeviceManager();
  t.after(() => manager.dispose());
  manager.setRunning(true);
  manager.setCommand({ mode: 'erg', watts: 265 });
  await manager.connect('trainer');
  await flushBluetooth();
  for (const opcode of [0, 7, 5]) {
    control.notify(0x80, opcode, 1);
    await flushBluetooth();
  }
  const expectIgnored = async () => {
    manager.reapplyErg(265);
    await flushBluetooth();
    assert.equal(control.writes.length, 3);
  };
  data.notify(0x45, 0, 150, 0, 234, 0);
  await advance(t, 3500);
  await expectIgnored();
  data.notify(0x45, 0, 150, 0, 9, 1);
  await expectIgnored();
  data.notify(0x45, 0, 150, 0, 234, 0);
  manager.setRunning(false);
  await expectIgnored();
  manager.setRunning(true);
  manager.setCommand({ mode: 'erg', watts: 220 });
  await flushBluetooth();
  control.notify(0x80, 5, 1);
  await flushBluetooth();
  data.notify(0x45, 0, 150, 0, 180, 0);
  manager.reapplyErg(265);
  await flushBluetooth();
  assert.deepEqual(control.writes.slice(2), [[5, 9, 1], [5, 220, 0]]);
});

test('Previous is offered exactly when going back would do something', () => {
  const ride = plan();
  const ready = createRecording(7, 'Threshold', ride);
  const first = startRecording(ready, ride, 0);
  const second = advanceStep(first, ride, 3000, reading(100));
  let free = second;
  while (free.segments.at(-1)?.kind === 'workout') free = advanceStep(free, ride);
  for (const [recording, expected] of [[first, false], [second, true], [pauseRecording(second, ride, 4000), true], [free, true]] as const) {
    assert.equal(followedWorkout(recording)?.sessionId, 7);
    assert.equal(hasPreviousStep(recording, ride), expected);
    assert.equal(previousStep(recording, ride) !== recording, expected);
  }
  const onlyFree = startRecording(createFreeRideRecording(250), freeRidePlan(250), 0);
  assert.equal(followedWorkout(onlyFree), null);
  assert.equal(hasPreviousStep(onlyFree, undefined), false);
  assert.equal(previousStep(onlyFree, freeRidePlan(250)), onlyFree);
});
