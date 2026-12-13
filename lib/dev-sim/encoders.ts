/**
 * Byte encoders for the Bluetooth SIG characteristics a smart trainer, power meter,
 * heart-rate strap and cadence sensor send. Everything is little-endian.
 *
 * Written from the specifications, not by inverting lib/ride/ble-parsers.ts, so the
 * app's parsers are checked against an independent reading of the standard:
 *  - Fitness Machine Service (FTMS) v1.0: Indoor Bike Data, Fitness Machine Feature,
 *    Supported Power / Resistance Level Range, Control Point, Fitness Machine Status.
 *  - Cycling Power Service (CPS) v1.1: Cycling Power Measurement.
 *  - Cycling Speed and Cadence Service (CSCS) v1.0: CSC Measurement.
 *  - Heart Rate Service (HRS) v1.0: Heart Rate Measurement.
 */

class Bytes {
  private readonly out: number[] = [];
  u8(value: number) { this.out.push(value & 0xff); return this; }
  u16(value: number) { return this.u8(value).u8(value >> 8); }
  s16(value: number) { return this.u16(value & 0xffff); }
  u24(value: number) { return this.u8(value).u8(value >> 8).u8(value >> 16); }
  u32(value: number) { return this.u16(value & 0xffff).u16(Math.floor(value / 0x10000) & 0xffff); }
  done() { return Uint8Array.from(this.out); }
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
const roundClamp = (value: number, min: number, max: number) => clamp(Math.round(value), min, max);

/** Bluetooth time base used by CPS crank and CSC events: 1/1024 s ticks, 16-bit. */
export function ticks1024(seconds: number): number {
  return Math.floor(seconds * 1024) & 0xffff;
}
/** CPS wheel event time: 1/2048 s ticks, 16-bit. */
export function ticks2048(seconds: number): number {
  return Math.floor(seconds * 2048) & 0xffff;
}

// ── Fitness Machine Service ──────────────────────────────────────────────────

/** Indoor Bike Data (0x2AD2) flag bits. Bit 0 is "More Data", which is inverted for speed. */
export const IBD_BIT = {
  moreData: 0, averageSpeed: 1, cadence: 2, averageCadence: 3, totalDistance: 4, resistance: 5, power: 6,
  averagePower: 7, expendedEnergy: 8, heartRate: 9, metabolicEquivalent: 10, elapsedTime: 11, remainingTime: 12,
} as const;

export type IndoorBikeDataFields = {
  /** Present speed field means flag bit 0 (More Data) is 0. */
  speedKmh?: number;
  averageSpeedKmh?: number;
  cadenceRpm?: number;
  averageCadenceRpm?: number;
  totalDistanceMeters?: number;
  resistanceLevel?: number;
  powerWatts?: number;
  averagePowerWatts?: number;
  energy?: { totalKcal: number; perHourKcal: number; perMinuteKcal: number };
  heartRateBpm?: number;
  metabolicEquivalent?: number;
  elapsedSec?: number;
  remainingSec?: number;
  /** Sets flag bit 0 to 1: another notification carrying the rest of the fields follows. */
  moreData?: boolean;
};

/**
 * FTMS v1.0 §4.9 Indoor Bike Data. Flags (uint16): b0 More Data (0 = Instantaneous Speed present),
 * b1 Average Speed, b2 Instantaneous Cadence, b3 Average Cadence, b4 Total Distance, b5 Resistance Level,
 * b6 Instantaneous Power, b7 Average Power, b8 Expended Energy, b9 Heart Rate, b10 Metabolic Equivalent,
 * b11 Elapsed Time, b12 Remaining Time. Fields follow in flag-bit order.
 * Speed: uint16 0.01 km/h. Cadence: uint16 0.5 rpm. Distance: uint24 m. Resistance: uint8.
 * Power: sint16 W. Energy: uint16 kcal, uint16 kcal/h, uint8 kcal/min. HR: uint8 bpm. MET: uint8 0.1.
 * Times: uint16 s.
 */
export function encodeIndoorBikeData(fields: IndoorBikeDataFields): Uint8Array {
  const speedPresent = fields.speedKmh !== undefined;
  if (speedPresent && fields.moreData) throw new RangeError('Instantaneous Speed is present only when More Data is 0.');
  let flags = fields.moreData ? 1 : 0;
  const set = (bit: number, present: boolean) => { if (present) flags |= 1 << bit; return present; };
  const body = new Bytes();
  if (speedPresent) body.u16(roundClamp(fields.speedKmh! * 100, 0, 0xffff));
  if (set(IBD_BIT.averageSpeed, fields.averageSpeedKmh !== undefined)) body.u16(roundClamp(fields.averageSpeedKmh! * 100, 0, 0xffff));
  if (set(IBD_BIT.cadence, fields.cadenceRpm !== undefined)) body.u16(roundClamp(fields.cadenceRpm! * 2, 0, 0xffff));
  if (set(IBD_BIT.averageCadence, fields.averageCadenceRpm !== undefined)) body.u16(roundClamp(fields.averageCadenceRpm! * 2, 0, 0xffff));
  if (set(IBD_BIT.totalDistance, fields.totalDistanceMeters !== undefined)) body.u24(Math.floor(fields.totalDistanceMeters!) & 0xffffff);
  if (set(IBD_BIT.resistance, fields.resistanceLevel !== undefined)) body.u8(roundClamp(fields.resistanceLevel!, 0, 0xff));
  if (set(IBD_BIT.power, fields.powerWatts !== undefined)) body.s16(roundClamp(fields.powerWatts!, -32768, 32767));
  if (set(IBD_BIT.averagePower, fields.averagePowerWatts !== undefined)) body.s16(roundClamp(fields.averagePowerWatts!, -32768, 32767));
  if (set(IBD_BIT.expendedEnergy, fields.energy !== undefined)) body.u16(fields.energy!.totalKcal).u16(fields.energy!.perHourKcal).u8(fields.energy!.perMinuteKcal);
  if (set(IBD_BIT.heartRate, fields.heartRateBpm !== undefined)) body.u8(roundClamp(fields.heartRateBpm!, 0, 255));
  if (set(IBD_BIT.metabolicEquivalent, fields.metabolicEquivalent !== undefined)) body.u8(roundClamp(fields.metabolicEquivalent! * 10, 0, 255));
  if (set(IBD_BIT.elapsedTime, fields.elapsedSec !== undefined)) body.u16(roundClamp(fields.elapsedSec!, 0, 0xffff));
  if (set(IBD_BIT.remainingTime, fields.remainingSec !== undefined)) body.u16(roundClamp(fields.remainingSec!, 0, 0xffff));
  return Uint8Array.from([flags & 0xff, flags >> 8, ...body.done()]);
}

export type FitnessMachineFeatures = {
  cadence?: boolean;
  totalDistance?: boolean;
  heartRate?: boolean;
  powerMeasurement?: boolean;
  resistanceTarget?: boolean;
  powerTarget?: boolean;
  indoorBikeSimulation?: boolean;
};

/**
 * FTMS v1.0 §4.3 Fitness Machine Feature (0x2ACC): two uint32.
 * Fitness Machine Features: b1 Cadence, b2 Total Distance, b10 Heart Rate Measurement, b14 Power Measurement.
 * Target Setting Features: b2 Resistance Target Setting, b3 Power Target Setting, b13 Indoor Bike Simulation Parameters.
 */
export function encodeFitnessMachineFeature(features: FitnessMachineFeatures): Uint8Array {
  const machine = (features.cadence ? 1 << 1 : 0) | (features.totalDistance ? 1 << 2 : 0)
    | (features.heartRate ? 1 << 10 : 0) | (features.powerMeasurement ? 1 << 14 : 0);
  const target = (features.resistanceTarget ? 1 << 2 : 0) | (features.powerTarget ? 1 << 3 : 0)
    | (features.indoorBikeSimulation ? 1 << 13 : 0);
  return new Bytes().u32(machine).u32(target).done();
}

/** FTMS v1.0 §4.14 Supported Power Range (0x2AD8): sint16 min W, sint16 max W, uint16 minimum increment W. */
export function encodeSupportedPowerRange(range: { min: number; max: number; increment: number }): Uint8Array {
  return new Bytes().s16(range.min).s16(range.max).u16(range.increment).done();
}

export type ResistanceRange = { min: number; max: number; increment: number };
export type ResistanceRangeLayout = 'spec' | 'legacy';

/**
 * FTMS v1.0 §4.15 Supported Resistance Level Range (0x2AD6), values in units of 0.1:
 * 'spec' = sint16 min, sint16 max, uint16 minimum increment (6 octets).
 * 'legacy' = sint8, sint8, uint8 (3 octets), which some trainers expose; values beyond 127 / 255 saturate.
 */
export function encodeSupportedResistanceRange(range: ResistanceRange, layout: ResistanceRangeLayout = 'spec'): Uint8Array {
  if (layout === 'legacy') return Uint8Array.of(clamp(range.min, -128, 127) & 0xff, clamp(range.max, -128, 127) & 0xff, clamp(range.increment, 0, 255));
  return new Bytes().s16(range.min).s16(range.max).u16(range.increment).done();
}

// ── Fitness Machine Control Point ────────────────────────────────────────────

export const FTMS_OP = {
  requestControl: 0x00,
  reset: 0x01,
  setTargetSpeed: 0x02,
  setTargetInclination: 0x03,
  setTargetResistance: 0x04,
  setTargetPower: 0x05,
  setTargetHeartRate: 0x06,
  startOrResume: 0x07,
  stopOrPause: 0x08,
  setIndoorBikeSimulation: 0x11,
  response: 0x80,
} as const;

export const FTMS_RESULT = { success: 0x01, notSupported: 0x02, invalidParameter: 0x03, operationFailed: 0x04, controlNotPermitted: 0x05 } as const;
export type FtmsResult = typeof FTMS_RESULT[keyof typeof FTMS_RESULT];

/** FTMS v1.0 §4.16.2.22 Response Code: [0x80, request op code, result code]. */
export function encodeControlPointResponse(requestOpcode: number, result: FtmsResult): Uint8Array {
  return Uint8Array.of(FTMS_OP.response, requestOpcode, result);
}

export const FTMS_STATUS = {
  reset: 0x01,
  stoppedOrPaused: 0x02,
  startedOrResumed: 0x04,
  targetResistanceChanged: 0x07,
  targetPowerChanged: 0x08,
  indoorBikeSimulationChanged: 0x12,
  controlPermissionLost: 0xff,
} as const;

/** Fitness Machine Status (0x2ADA) 0x08: Target Power Changed, sint16 W. */
export function encodeStatusTargetPower(watts: number): Uint8Array {
  return new Bytes().u8(FTMS_STATUS.targetPowerChanged).s16(watts).done();
}
/** 0x07 Target Resistance Level Changed, uint8 (0.1). */
export function encodeStatusTargetResistance(level: number): Uint8Array {
  return Uint8Array.of(FTMS_STATUS.targetResistanceChanged, level & 0xff);
}
/** 0x02 Stopped or Paused by the User: parameter 0x01 stop, 0x02 pause. */
export function encodeStatusStoppedOrPaused(paused: boolean): Uint8Array {
  return Uint8Array.of(FTMS_STATUS.stoppedOrPaused, paused ? 0x02 : 0x01);
}
/** 0x12 Indoor Bike Simulation Parameters Changed: wind sint16 (0.001 m/s), grade sint16 (0.01 %), Crr uint8 (0.0001), Cw uint8 (0.01 kg/m). */
export function encodeStatusIndoorBikeSimulation(parameters: Uint8Array): Uint8Array {
  return Uint8Array.of(FTMS_STATUS.indoorBikeSimulationChanged, ...parameters);
}

// ── Cycling Power / CSC ──────────────────────────────────────────────────────

export type CrankEvent = { revolutions: number; eventTime1024: number };
export type WheelEvent = { revolutions: number; eventTime: number };

/**
 * Cycling Power Measurement (0x2A63): flags uint16, Instantaneous Power sint16, then in flag order
 * b0 Pedal Power Balance (uint8), b2 Accumulated Torque (uint16), b4 Wheel Revolution Data
 * (uint32 cumulative revolutions + uint16 last wheel event time, 1/2048 s),
 * b5 Crank Revolution Data (uint16 cumulative revolutions + uint16 last crank event time, 1/1024 s).
 */
export function encodeCyclingPowerMeasurement({ powerWatts, wheel, crank }: { powerWatts: number; wheel?: WheelEvent; crank?: CrankEvent }): Uint8Array {
  const flags = (wheel ? 1 << 4 : 0) | (crank ? 1 << 5 : 0);
  const out = new Bytes().u16(flags).s16(roundClamp(powerWatts, -32768, 32767));
  if (wheel) out.u32(wheel.revolutions >>> 0).u16(wheel.eventTime);
  if (crank) out.u16(crank.revolutions & 0xffff).u16(crank.eventTime1024);
  return out.done();
}

/**
 * CSC Measurement (0x2A5B): flags uint8 (b0 Wheel Revolution Data, b1 Crank Revolution Data), then
 * wheel: uint32 cumulative revolutions + uint16 last wheel event time (1/1024 s);
 * crank: uint16 cumulative revolutions + uint16 last crank event time (1/1024 s).
 */
export function encodeCscMeasurement({ wheel, crank }: { wheel?: WheelEvent; crank?: CrankEvent }): Uint8Array {
  const out = new Bytes().u8((wheel ? 1 : 0) | (crank ? 2 : 0));
  if (wheel) out.u32(wheel.revolutions >>> 0).u16(wheel.eventTime);
  if (crank) out.u16(crank.revolutions & 0xffff).u16(crank.eventTime1024);
  return out.done();
}

// ── Heart Rate ───────────────────────────────────────────────────────────────

export type SensorContact = 'unsupported' | 'lost' | 'detected';

/**
 * Heart Rate Measurement (0x2A37): flags uint8 b0 value format (0 uint8, 1 uint16), b1-b2 Sensor Contact Status
 * (0/1 not supported, 2 supported but not detected, 3 supported and detected), b3 Energy Expended present,
 * b4 RR-Interval present. Then the value, then each RR-Interval as uint16 in 1/1024 s.
 */
export function encodeHeartRateMeasurement({ bpm, format = 'u8', contact = 'detected', rrSeconds = [] }: {
  bpm: number;
  format?: 'u8' | 'u16';
  contact?: SensorContact;
  rrSeconds?: number[];
}): Uint8Array {
  const contactBits = contact === 'unsupported' ? 0 : contact === 'lost' ? 2 : 3;
  const flags = (format === 'u16' ? 1 : 0) | (contactBits << 1) | (rrSeconds.length ? 1 << 4 : 0);
  const out = new Bytes().u8(flags);
  if (format === 'u16') out.u16(roundClamp(bpm, 0, 0xffff)); else out.u8(roundClamp(bpm, 0, 255));
  for (const rr of rrSeconds) out.u16(roundClamp(rr * 1024, 0, 0xffff));
  return out.done();
}

export function toHex(bytes: Uint8Array | ArrayLike<number>): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ');
}
