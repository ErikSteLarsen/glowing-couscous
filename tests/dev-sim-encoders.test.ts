import assert from 'node:assert/strict';
import test from 'node:test';
import { FtmsControlPoint, decodeControlPointMessage } from '../lib/dev-sim/control-point.ts';
import {
  encodeControlPointResponse,
  encodeCscMeasurement,
  encodeCyclingPowerMeasurement,
  encodeFitnessMachineFeature,
  encodeHeartRateMeasurement,
  encodeIndoorBikeData,
  encodeStatusTargetPower,
  encodeSupportedPowerRange,
  encodeSupportedResistanceRange,
  FTMS_RESULT,
  ticks1024,
  ticks2048,
  toHex,
} from '../lib/dev-sim/encoders.ts';
import { resolveCharacteristicUuid, resolveServiceUuid } from '../lib/dev-sim/uuid.ts';
import {
  cadenceFromCrank,
  parseCscMeasurement,
  parseCyclingPowerMeasurement,
  parseHeartRateMeasurement,
  parseIndoorBikeData,
} from '../lib/ride/ble-parsers.ts';
import { encodeSetIndoorBikeSimulation, encodeSetTargetPower, parseControlPointResponse, resistanceTarget } from '../lib/ride/ftms-control.ts';

// Every vector below is computed by hand from the Bluetooth SIG specification, not from the app's parsers.

test('Indoor Bike Data without heart rate: flags 0x0054, speed first, then cadence, distance, power', () => {
  // 30.00 km/h = 3000 = 0x0BB8; 90 rpm / 0.5 = 180 = 0xB4; 1234 m = 0x0004D2 (uint24); 200 W = 0xC8.
  const bytes = encodeIndoorBikeData({ speedKmh: 30, cadenceRpm: 90, totalDistanceMeters: 1234, powerWatts: 200 });
  assert.equal(toHex(bytes), '54 00 b8 0b b4 00 d2 04 00 c8 00');
});

test('Indoor Bike Data with heart rate adds bit 9 and the uint8 last', () => {
  const bytes = encodeIndoorBikeData({ speedKmh: 30, cadenceRpm: 90, totalDistanceMeters: 1234, powerWatts: 200, heartRateBpm: 138 });
  assert.equal(toHex(bytes), '54 02 b8 0b b4 00 d2 04 00 c8 00 8a');
});

test('More Data split: bit 0 set means no speed field, the second packet carries it', () => {
  assert.equal(toHex(encodeIndoorBikeData({ moreData: true, cadenceRpm: 90, totalDistanceMeters: 1234, powerWatts: 200 })), '55 00 b4 00 d2 04 00 c8 00');
  assert.equal(toHex(encodeIndoorBikeData({ speedKmh: 30, heartRateBpm: 138 })), '00 02 b8 0b 8a');
  assert.throws(() => encodeIndoorBikeData({ moreData: true, speedKmh: 30 }), RangeError);
});

test('Indoor Bike Data keeps every optional field in flag-bit order', () => {
  const bytes = encodeIndoorBikeData({
    speedKmh: 25.5, averageSpeedKmh: 24, cadenceRpm: 60, resistanceLevel: 50, powerWatts: 150,
    energy: { totalKcal: 100, perHourKcal: 600, perMinuteKcal: 10 }, elapsedSec: 300,
  });
  // flags: b1 + b2 + b5 + b6 + b8 + b11 = 0x0966
  assert.equal(toHex(bytes), '66 09 f6 09 60 09 78 00 32 96 00 64 00 58 02 0a 2c 01');
});

test('Fitness Machine Feature advertises cadence, distance, power and the three targets', () => {
  // machine: b1 + b2 + b14 = 0x4006; target: b2 + b3 + b13 = 0x200C
  const base = { cadence: true, totalDistance: true, powerMeasurement: true, resistanceTarget: true, powerTarget: true, indoorBikeSimulation: true };
  assert.equal(toHex(encodeFitnessMachineFeature(base)), '06 40 00 00 0c 20 00 00');
  assert.equal(toHex(encodeFitnessMachineFeature({ ...base, heartRate: true })), '06 44 00 00 0c 20 00 00');
});

test('Supported Power Range 0..2000 W step 1 and Resistance Level Range in both layouts', () => {
  assert.equal(toHex(encodeSupportedPowerRange({ min: 0, max: 2000, increment: 1 })), '00 00 d0 07 01 00');
  // 0.0 to 20.0 in steps of 1.0: 0, 200, 10 at 0.1 resolution.
  assert.equal(toHex(encodeSupportedResistanceRange({ min: 0, max: 200, increment: 10 })), '00 00 c8 00 0a 00');
  assert.equal(toHex(encodeSupportedResistanceRange({ min: 0, max: 100, increment: 10 }, 'legacy')), '00 64 0a');
  assert.equal(toHex(encodeSupportedResistanceRange({ min: 0, max: 200, increment: 10 }, 'legacy')), '00 7f 0a');
});

test('Control Point response is [0x80, request, result]', () => {
  assert.equal(toHex(encodeControlPointResponse(0x05, FTMS_RESULT.success)), '80 05 01');
  assert.equal(toHex(encodeControlPointResponse(0x04, FTMS_RESULT.invalidParameter)), '80 04 03');
  assert.equal(toHex(encodeStatusTargetPower(180)), '08 b4 00');
});

test('Cycling Power Measurement with crank data: flags 0x0020, power sint16, revolutions, time in 1/1024 s', () => {
  const bytes = encodeCyclingPowerMeasurement({ powerWatts: 200, crank: { revolutions: 100, eventTime1024: 2048 } });
  assert.equal(toHex(bytes), '20 00 c8 00 64 00 00 08');
  assert.equal(toHex(encodeCyclingPowerMeasurement({ powerWatts: -5 })), '00 00 fb ff');
  const both = encodeCyclingPowerMeasurement({ powerWatts: 200, wheel: { revolutions: 1000, eventTime: 4096 }, crank: { revolutions: 100, eventTime1024: 2048 } });
  assert.equal(toHex(both), '30 00 c8 00 e8 03 00 00 00 10 64 00 00 08');
});

test('crank revolutions wrap at 16 bits', () => {
  assert.equal(toHex(encodeCyclingPowerMeasurement({ powerWatts: 0, crank: { revolutions: 65535, eventTime1024: 65535 } })), '20 00 00 00 ff ff ff ff');
  assert.equal(toHex(encodeCyclingPowerMeasurement({ powerWatts: 0, crank: { revolutions: 65536, eventTime1024: 0 } })), '20 00 00 00 00 00 00 00');
});

test('event time ticks: 1/1024 s for crank and CSC, 1/2048 s for the CPS wheel, both modulo 65536', () => {
  assert.equal(ticks1024(64.5), 512); // 66048 mod 65536
  assert.equal(ticks1024(1), 1024);
  assert.equal(ticks2048(1), 2048);
  assert.equal(ticks2048(32), 0);
});

test('CSC Measurement with wheel and crank, and crank only', () => {
  // wheel 70000 revolutions = 0x00011170, event time 1024; crank 10 revolutions, event time 512.
  const both = encodeCscMeasurement({ wheel: { revolutions: 70000, eventTime: 1024 }, crank: { revolutions: 10, eventTime1024: 512 } });
  assert.equal(toHex(both), '03 70 11 01 00 00 04 0a 00 00 02');
  assert.equal(toHex(encodeCscMeasurement({ crank: { revolutions: 10, eventTime1024: 512 } })), '02 0a 00 00 02');
});

test('Heart Rate Measurement: uint8 and uint16 formats, contact bits and RR intervals in 1/1024 s', () => {
  // 853/1024 s = 0.8330078125 s is an 833 ms beat. flags 0x16 = contact supported and detected (b1,b2) + RR (b4).
  assert.equal(toHex(encodeHeartRateMeasurement({ bpm: 72, rrSeconds: [853 / 1024] })), '16 48 55 03');
  assert.equal(toHex(encodeHeartRateMeasurement({ bpm: 72, format: 'u16', rrSeconds: [853 / 1024] })), '17 48 00 55 03');
  assert.equal(toHex(encodeHeartRateMeasurement({ bpm: 72, rrSeconds: [0.5, 1] })), '16 48 00 02 00 04');
  assert.equal(toHex(encodeHeartRateMeasurement({ bpm: 0, contact: 'lost' })), '04 00');
  assert.equal(toHex(encodeHeartRateMeasurement({ bpm: 72, contact: 'unsupported' })), '00 48');
});

test('UUIDs resolve like BluetoothUUID: numbers to the base UUID, strings only when lowercase canonical', () => {
  assert.equal(resolveServiceUuid(0x1826), '00001826-0000-1000-8000-00805f9b34fb');
  assert.equal(resolveServiceUuid('00001826-0000-1000-8000-00805f9b34fb'), '00001826-0000-1000-8000-00805f9b34fb');
  assert.equal(resolveServiceUuid('heart_rate'), '0000180d-0000-1000-8000-00805f9b34fb');
  assert.equal(resolveCharacteristicUuid('heart_rate_measurement'), '00002a37-0000-1000-8000-00805f9b34fb');
  assert.throws(() => resolveServiceUuid('00001826-0000-1000-8000-00805F9B34FB'), TypeError);
  assert.throws(() => resolveServiceUuid('nonsense'), TypeError);
  assert.throws(() => resolveServiceUuid(-1), TypeError);
});

// ── Control Point procedures ─────────────────────────────────────────────────

function controlPoint(layout: 'spec' | 'legacy' = 'spec') {
  const range = layout === 'spec' ? { min: 0, max: 200, increment: 10 } : { min: 0, max: 100, increment: 10 };
  return new FtmsControlPoint({ powerRange: { min: 0, max: 2000, increment: 1 }, resistanceRange: range, resistanceLayout: layout });
}
const send = (cp: FtmsControlPoint, ...bytes: number[]) => toHex(cp.write(Uint8Array.from(bytes))!.response);

test('control point: nothing but Request Control works before control is granted', () => {
  const cp = controlPoint();
  assert.equal(send(cp, 0x05, 0xc8, 0x00), '80 05 05');
  assert.equal(send(cp, 0x07), '80 07 05');
  assert.equal(send(cp, 0x11, 0, 0, 0, 0, 40, 51), '80 11 05');
  assert.equal(send(cp, 0x00), '80 00 01');
  assert.equal(send(cp, 0x07), '80 07 01');
});

test('control point: unknown and unimplemented op codes answer 0x02', () => {
  const cp = controlPoint();
  assert.equal(send(cp, 0x7f), '80 7f 02');
  assert.equal(send(cp, 0x02, 0x10, 0x00), '80 02 02'); // Set Target Speed: not an indoor bike procedure
  send(cp, 0x00);
  assert.equal(send(cp, 0x03, 0, 0), '80 03 02');
});

test('control point: Set Target Power takes sint16 W inside the supported range', () => {
  const cp = controlPoint();
  send(cp, 0x00);
  assert.equal(send(cp, 0x05, 0xc8, 0x00), '80 05 01');
  assert.deepEqual(cp.mode, { kind: 'erg', watts: 200 });
  assert.equal(send(cp, 0x05, 0xd0, 0x07), '80 05 01'); // 2000
  assert.equal(send(cp, 0x05, 0xd1, 0x07), '80 05 03'); // 2001
  assert.equal(send(cp, 0x05, 0xff, 0xff), '80 05 03'); // -1
  assert.equal(send(cp, 0x05, 0xc8), '80 05 03'); // too short
  assert.equal(send(cp, 0x05, 0xc8, 0x00, 0x00), '80 05 03'); // too long
  assert.deepEqual(cp.mode, { kind: 'erg', watts: 2000 });
});

test('control point: Set Target Resistance Level is one UINT8 in 0.1 units within the range', () => {
  const cp = controlPoint();
  send(cp, 0x00);
  assert.equal(send(cp, 0x04, 0x32), '80 04 01'); // 5.0
  assert.deepEqual(cp.mode, { kind: 'resistance', level: 50 });
  assert.equal(send(cp, 0x04, 0xc8), '80 04 01'); // 20.0 = maximum
  assert.equal(send(cp, 0x04, 0xc9), '80 04 03'); // 20.1 is above the maximum
  assert.equal(send(cp, 0x04), '80 04 03');
  assert.equal(send(cp, 0x04, 0x32, 0x00), '80 04 03'); // the old sint16 form is wrong length
});

test('control point: the legacy range layout caps the usable maximum', () => {
  const cp = controlPoint('legacy');
  send(cp, 0x00);
  assert.equal(send(cp, 0x04, 0x64), '80 04 01'); // 10.0 = maximum of 0..100
  assert.equal(send(cp, 0x04, 0x65), '80 04 03');
});

test('control point: Set Indoor Bike Simulation takes wind, grade, Crr and Cw', () => {
  const cp = controlPoint();
  send(cp, 0x00);
  // wind 0; grade 0x01F4 = 500 -> 5.00 %; Crr 40 -> 0.0040; Cw 51 -> 0.51 kg/m
  assert.equal(send(cp, 0x11, 0x00, 0x00, 0xf4, 0x01, 0x28, 0x33), '80 11 01');
  assert.deepEqual(cp.mode, { kind: 'sim', windMps: 0, gradePercent: 5, crr: 0.004, cwKgPerM: 0.51 });
  assert.equal(send(cp, 0x11, 0x00, 0x00, 0xf4, 0x01, 0x28), '80 11 03');
  assert.equal(send(cp, 0x11, 0x00, 0x00, 0x0c, 0xfe, 0x28, 0x33), '80 11 01'); // -5.00 %
  assert.equal(cp.mode.kind === 'sim' && cp.mode.gradePercent, -5);
});

test('control point: Stop or Pause needs a 0x01 or 0x02 parameter and reports the status', () => {
  const cp = controlPoint();
  send(cp, 0x00);
  send(cp, 0x07);
  assert.equal(send(cp, 0x08), '80 08 03');
  const paused = cp.write(Uint8Array.of(0x08, 0x02))!;
  assert.deepEqual(paused.statuses.map(toHex), ['02 02']);
  const resumed = cp.write(Uint8Array.of(0x07))!;
  assert.deepEqual(resumed.statuses.map(toHex), ['04']);
});

test('control point: Reset releases control', () => {
  const cp = controlPoint();
  send(cp, 0x00);
  send(cp, 0x05, 0xc8, 0x00);
  assert.equal(send(cp, 0x01), '80 01 01');
  assert.equal(send(cp, 0x05, 0xc8, 0x00), '80 05 05');
});

test('control point messages decode for the log', () => {
  assert.equal(decodeControlPointMessage('request', Uint8Array.of(0x05, 0xc8, 0x00)).text, 'Set Target Power 200 W');
  assert.equal(decodeControlPointMessage('request', Uint8Array.of(0x04, 0x32)).text, 'Set Target Resistance Level 5.0');
  assert.equal(decodeControlPointMessage('response', Uint8Array.of(0x80, 0x05, 0x05)).text, 'Set Target Power → Control Not Permitted');
  assert.equal(decodeControlPointMessage('status', Uint8Array.of(0xff)).text, 'Status: control permission lost');
});

// ── The app's real decoders read the simulator's bytes ───────────────────────

test('the app parses Indoor Bike Data from the simulator, with and without More Data', () => {
  const whole = parseIndoorBikeData(encodeIndoorBikeData({ speedKmh: 30.25, cadenceRpm: 91.5, totalDistanceMeters: 70000, powerWatts: 245, heartRateBpm: 151 }));
  assert.deepEqual([whole.speedKmh, whole.cadenceRpm, whole.totalDistanceMeters, whole.powerWatts, whole.heartRateBpm], [30.25, 91.5, 70000, 245, 151]);
  const first = parseIndoorBikeData(encodeIndoorBikeData({ moreData: true, cadenceRpm: 88, totalDistanceMeters: 10, powerWatts: 180 }));
  assert.equal(first.speedKmh, null);
  assert.deepEqual([first.cadenceRpm, first.powerWatts], [88, 180]);
  const second = parseIndoorBikeData(encodeIndoorBikeData({ speedKmh: 28, heartRateBpm: 120 }));
  assert.deepEqual([second.speedKmh, second.powerWatts, second.heartRateBpm], [28, null, 120]);
  const everything = parseIndoorBikeData(encodeIndoorBikeData({
    speedKmh: 25.5, averageSpeedKmh: 24, cadenceRpm: 60, resistanceLevel: 50, powerWatts: 150,
    energy: { totalKcal: 100, perHourKcal: 600, perMinuteKcal: 10 }, elapsedSec: 300,
  }));
  assert.deepEqual([everything.averageSpeedKmh, everything.resistanceLevel, everything.totalEnergyKcal, everything.elapsedSec], [24, 50, 100, 300]);
});

test('the app reads cadence across the 16-bit crank wrap from the simulator', () => {
  const read = (revolutions: number, eventTime1024: number) => parseCyclingPowerMeasurement(encodeCyclingPowerMeasurement({ powerWatts: 200, crank: { revolutions, eventTime1024 } })).crank!;
  // One revolution in exactly 2/3 s = 683 ticks of 1/1024 s is 90 rpm, across both counters wrapping.
  const wrapped = cadenceFromCrank(read(65535, 65200), read(0, (65200 + 683) & 0xffff));
  assert.ok(wrapped !== null && Math.abs(wrapped - 90) < 0.2, String(wrapped));
});

test('the app parses CSC wheel and crank, and heart rate in both formats', () => {
  const csc = parseCscMeasurement(encodeCscMeasurement({ wheel: { revolutions: 70000, eventTime: 1024 }, crank: { revolutions: 10, eventTime1024: 512 } }));
  assert.deepEqual(csc, { wheel: { revolutions: 70000, eventTime: 1024 }, crank: { revolutions: 10, eventTime1024: 512 } });
  assert.equal(parseHeartRateMeasurement(encodeHeartRateMeasurement({ bpm: 142, rrSeconds: [0.42] })), 142);
  assert.equal(parseHeartRateMeasurement(encodeHeartRateMeasurement({ bpm: 142, format: 'u16' })), 142);
  assert.equal(parseHeartRateMeasurement(encodeHeartRateMeasurement({ bpm: 0, contact: 'lost' })), null);
});

test('the simulated control point accepts the app\'s own requests and answers in a form the app parses', () => {
  const cp = controlPoint();
  assert.equal(parseControlPointResponse(cp.write(Uint8Array.of(0x00))!.response)?.result, 'success');
  assert.equal(parseControlPointResponse(cp.write(encodeSetTargetPower(230))!.response)?.result, 'success');
  assert.deepEqual(cp.mode, { kind: 'erg', watts: 230 });
  assert.equal(parseControlPointResponse(cp.write(encodeSetIndoorBikeSimulation({ gradePercent: 3.5 }))!.response)?.result, 'success');
  assert.deepEqual(cp.mode, { kind: 'sim', windMps: 0, gradePercent: 3.5, crr: 0.004, cwKgPerM: 0.51 });
});

test('the app picks a valid UINT8 resistance target from both range layouts', () => {
  for (const layout of ['spec', 'legacy'] as const) {
    const range = layout === 'spec' ? { min: 0, max: 200, increment: 10 } : { min: 0, max: 100, increment: 10 };
    const cp = controlPoint(layout);
    cp.write(Uint8Array.of(0x00));
    const bytes = resistanceTarget(new DataView(encodeSupportedResistanceRange(range, layout).slice().buffer));
    assert.ok(bytes, layout);
    assert.equal(toHex(cp.write(bytes)!.response), '80 04 01', `${layout}: ${toHex(bytes)}`);
  }
});

test('a target only drives the flywheel after Start or Resume, unless the trainer is configured not to wait', () => {
  const strict = new FtmsControlPoint({ powerRange: { min: 0, max: 2000, increment: 1 }, resistanceRange: { min: 0, max: 200, increment: 10 }, resistanceLayout: 'spec' });
  strict.write(Uint8Array.of(0x00));
  strict.write(encodeSetTargetPower(200));
  assert.deepEqual(strict.mode, { kind: 'erg', watts: 200 });
  assert.deepEqual(strict.effectiveMode, { kind: 'free' });
  strict.write(Uint8Array.of(0x07));
  assert.deepEqual(strict.effectiveMode, { kind: 'erg', watts: 200 });

  const lenient = new FtmsControlPoint({ powerRange: { min: 0, max: 2000, increment: 1 }, resistanceRange: { min: 0, max: 200, increment: 10 }, resistanceLayout: 'spec', requireStart: false });
  lenient.write(Uint8Array.of(0x00));
  lenient.write(encodeSetTargetPower(150));
  assert.deepEqual(lenient.effectiveMode, { kind: 'erg', watts: 150 });
});
