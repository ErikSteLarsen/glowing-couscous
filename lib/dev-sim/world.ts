import { decodeControlPointMessage, FtmsControlPoint, type DecodedControlPointMessage } from './control-point.ts';
import {
  encodeCscMeasurement,
  encodeCyclingPowerMeasurement,
  encodeFitnessMachineFeature,
  encodeHeartRateMeasurement,
  encodeIndoorBikeData,
  encodeSupportedPowerRange,
  encodeSupportedResistanceRange,
  FTMS_RESULT,
  FTMS_STATUS,
  ticks1024,
  toHex,
  type FtmsResult,
  type ResistanceRange,
} from './encoders.ts';
import { mulberry32, RideModel, type ModelOptions } from './model.ts';
import { resolveCharacteristicUuid, resolveServiceUuid } from './uuid.ts';
import {
  REALISTIC_LATENCY,
  VirtualBluetooth,
  type CharacteristicSpec,
  type LatencyConfig,
  type PeripheralDefinition,
  type VirtualPeripheral,
} from './virtual-gatt.ts';

export type DeviceKey = 'trainer' | 'hrm' | 'cadence';

export type WorldConfig = {
  trainerVariant: 'ftms' | 'power-meter';
  enabled: Record<DeviceKey, boolean>;
  /** The trainer relays a paired strap's heart rate in Indoor Bike Data and advertises it in its features. */
  hrPassthrough: boolean;
  hrmUint16: boolean;
  hrmContactLost: boolean;
  /** Indoor Bike Data rate, 1 to 4 Hz. */
  indoorBikeHz: number;
  /** Split every Indoor Bike Data update in two notifications using More Data. */
  splitMoreData: boolean;
  resistanceLayout: 'spec' | 'legacy';
  /** Seconds a dropped device stays unreachable; null means it never returns. */
  reconnectAfterSec: number | null;
};

export type Faults = {
  silent: Record<DeviceKey, boolean>;
  rejectControl: boolean;
  failNext: number;
  slowControlPoint: boolean;
  dropRate: number;
};

export type ControlLogEntry = DecodedControlPointMessage & {
  at: number;
  hex: string;
  /** False when the client had not enabled indications, so nothing reached it. */
  delivered: boolean;
};

export type WorldOptions = ModelOptions & {
  latency?: LatencyConfig;
  config?: Partial<WorldConfig>;
  /** Skip the Chrome user-activation rule (tests and scripted runs). */
  requireUserActivation?: boolean;
};

const FEATURES = { cadence: true, totalDistance: true, powerMeasurement: true, resistanceTarget: true, powerTarget: true, indoorBikeSimulation: true };
const POWER_RANGE = { min: 0, max: 2000, increment: 1 };
const RESISTANCE_RANGE: ResistanceRange = { min: 0, max: 200, increment: 10 };
const CONTROL_RESPONSE_MS = 30;
const SLOW_CONTROL_RESPONSE_MS = 2000;

const U = {
  fitnessMachine: resolveServiceUuid(0x1826),
  cyclingPower: resolveServiceUuid(0x1818),
  csc: resolveServiceUuid(0x1816),
  heartRate: resolveServiceUuid(0x180d),
  feature: resolveCharacteristicUuid(0x2acc),
  indoorBikeData: resolveCharacteristicUuid(0x2ad2),
  powerRange: resolveCharacteristicUuid(0x2ad8),
  resistanceRange: resolveCharacteristicUuid(0x2ad6),
  controlPoint: resolveCharacteristicUuid(0x2ad9),
  status: resolveCharacteristicUuid(0x2ada),
  powerMeasurement: resolveCharacteristicUuid(0x2a63),
  cscMeasurement: resolveCharacteristicUuid(0x2a5b),
  heartRateMeasurement: resolveCharacteristicUuid(0x2a37),
};

const DEFAULT_CONFIG: WorldConfig = {
  trainerVariant: 'ftms',
  enabled: { trainer: true, hrm: true, cadence: true },
  hrPassthrough: false,
  hrmUint16: false,
  hrmContactLost: false,
  indoorBikeHz: 4,
  splitMoreData: false,
  resistanceLayout: 'spec',
  reconnectAfterSec: 5,
};

const NO_FAULTS: Faults = { silent: { trainer: false, hrm: false, cadence: false }, rejectControl: false, failNext: 0, slowControlPoint: false, dropRate: 0 };

export class SimWorld {
  readonly model: RideModel;
  readonly bluetooth: VirtualBluetooth;
  readonly config: WorldConfig;
  readonly faults: Faults = structuredClone(NO_FAULTS);
  readonly controlPoint: FtmsControlPoint;
  readonly peripherals: { kickr: VirtualPeripheral; powerMeter: VirtualPeripheral; hrm: VirtualPeripheral; cadence: VirtualPeripheral };
  version = 0;
  private readonly logEntries: ControlLogEntry[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly timers = new Map<string, ReturnType<typeof setInterval>>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastTick = Date.now();
  private controlBusyUntil = 0;
  private rrCarry = 0;
  private lastHeartNotify = Date.now();
  private readonly random: () => number;

  constructor(options: WorldOptions = {}) {
    this.config = { ...DEFAULT_CONFIG, ...options.config, enabled: { ...DEFAULT_CONFIG.enabled, ...options.config?.enabled } };
    this.random = mulberry32((options.seed ?? 1) + 7919);
    this.model = new RideModel({ clockStartSec: 1000 + ((options.seed ?? 1) % 997), ...options });
    this.bluetooth = new VirtualBluetooth({ latency: options.latency ?? REALISTIC_LATENCY, random: this.random });
    this.bluetooth.requireUserActivation = options.requireUserActivation ?? true;
    this.controlPoint = new FtmsControlPoint({ powerRange: POWER_RANGE, resistanceRange: RESISTANCE_RANGE, resistanceLayout: this.config.resistanceLayout });
    this.peripherals = {
      kickr: this.bluetooth.add(this.kickrDefinition()),
      powerMeter: this.bluetooth.add(this.powerMeterDefinition()),
      hrm: this.bluetooth.add(this.hrmDefinition()),
      cadence: this.bluetooth.add(this.cadenceDefinition()),
    };
    this.peripherals.kickr.onDisconnectedHook = () => this.trainerLinkEnded();
    this.applyEnabled();
    this.tickTimer = setInterval(() => this.tick(), 100);
  }

  dispose() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    for (const timer of this.timers.values()) clearInterval(timer);
    this.timers.clear();
    this.listeners.clear();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  changed() {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  // ── Time ───────────────────────────────────────────────────────────────────

  private tick() {
    const now = Date.now();
    const dt = Math.min(5, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    this.model.mode = this.peripherals.kickr.connected ? this.controlPoint.effectiveMode : { kind: 'free' };
    this.model.step(dt);
  }

  // ── Notification streams ───────────────────────────────────────────────────

  private periodic(key: string, periodMs: number, active: boolean, send: () => void) {
    clearInterval(this.timers.get(key));
    this.timers.delete(key);
    if (active) this.timers.set(key, setInterval(send, periodMs));
  }

  private bindIndoorBikeData(subscribed: boolean) {
    this.periodic('indoor-bike', 1000 / Math.min(4, Math.max(1, this.config.indoorBikeHz)), subscribed, () => this.sendIndoorBikeData());
  }

  private sendIndoorBikeData() {
    const kickr = this.peripherals.kickr;
    const m = this.model;
    const heartRateBpm = this.config.hrPassthrough ? m.heartRateBpm : undefined;
    if (this.config.splitMoreData) {
      kickr.emit(U.indoorBikeData, encodeIndoorBikeData({ moreData: true, cadenceRpm: m.cadenceRpm, totalDistanceMeters: m.distanceMeters, powerWatts: m.powerWatts }));
      kickr.emit(U.indoorBikeData, encodeIndoorBikeData({ speedKmh: m.speedKmh, heartRateBpm }));
    } else {
      kickr.emit(U.indoorBikeData, encodeIndoorBikeData({ speedKmh: m.speedKmh, cadenceRpm: m.cadenceRpm, totalDistanceMeters: m.distanceMeters, powerWatts: m.powerWatts, heartRateBpm }));
    }
  }

  private crankEvent() {
    const { revolutions, eventTimeSec } = this.model.crank;
    return { revolutions, eventTime1024: ticks1024(eventTimeSec) };
  }

  private sendCyclingPower(peripheral: VirtualPeripheral) {
    peripheral.emit(U.powerMeasurement, encodeCyclingPowerMeasurement({ powerWatts: this.model.powerWatts, crank: this.crankEvent() }));
  }

  private sendCsc(peripheral: VirtualPeripheral, withWheel: boolean) {
    const { revolutions, eventTimeSec } = this.model.wheel;
    peripheral.emit(U.cscMeasurement, encodeCscMeasurement({
      wheel: withWheel ? { revolutions, eventTime: ticks1024(eventTimeSec) } : undefined,
      crank: this.crankEvent(),
    }));
  }

  private sendHeartRate() {
    const now = Date.now();
    const lost = this.config.hrmContactLost;
    const bpm = lost ? 0 : this.model.heartRateBpm;
    const beatSeconds = bpm > 0 ? 60 / bpm : 0;
    this.rrCarry += (now - this.lastHeartNotify) / 1000;
    this.lastHeartNotify = now;
    const rr: number[] = [];
    while (beatSeconds > 0 && this.rrCarry >= beatSeconds && rr.length < 3) {
      this.rrCarry -= beatSeconds;
      rr.push(beatSeconds * (1 + (this.random() - 0.5) * 0.04));
    }
    if (beatSeconds === 0) this.rrCarry = 0;
    this.peripherals.hrm.emit(U.heartRateMeasurement, encodeHeartRateMeasurement({
      bpm, format: this.config.hrmUint16 ? 'u16' : 'u8', contact: lost ? 'lost' : 'detected', rrSeconds: lost ? [] : rr,
    }));
  }

  /** Applies a changed Indoor Bike Data rate to a running stream. */
  refreshStreams() {
    this.bindIndoorBikeData(this.peripherals.kickr.isSubscribed(U.indoorBikeData));
  }

  // ── Control point ──────────────────────────────────────────────────────────

  private record(kind: DecodedControlPointMessage['kind'], bytes: Uint8Array, delivered = true) {
    this.logEntries.push({ ...decodeControlPointMessage(kind, bytes), at: Date.now(), hex: toHex(bytes), delivered });
    if (this.logEntries.length > 500) this.logEntries.splice(0, this.logEntries.length - 500);
    this.changed();
  }

  /** The decoded control point traffic, oldest first. */
  log() { return this.logEntries.map((entry) => ({ ...entry })); }
  clearLog() { this.logEntries.length = 0; this.changed(); }

  private emitStatus(bytes: Uint8Array) {
    const delivered = this.peripherals.kickr.emit(U.status, bytes, true);
    this.record('status', bytes, delivered);
  }

  private handleControlWrite(bytes: Uint8Array) {
    const kickr = this.peripherals.kickr;
    // A procedure still waiting for its indication blocks the next write, as on real firmware.
    if (Date.now() < this.controlBusyUntil) throw new DOMException('GATT Error: Procedure already in progress.', 'NetworkError');
    if (bytes.length === 0) throw new DOMException('GATT operation failed for unknown reason.', 'NetworkError');
    this.record('request', bytes);
    let forceResult: FtmsResult | null = null;
    if (this.faults.failNext > 0) {
      this.faults.failNext -= 1;
      forceResult = FTMS_RESULT.operationFailed;
    }
    const outcome = this.controlPoint.write(bytes, { rejectControl: this.faults.rejectControl, forceResult });
    if (!outcome) return;
    const delay = this.faults.slowControlPoint ? SLOW_CONTROL_RESPONSE_MS : CONTROL_RESPONSE_MS;
    this.controlBusyUntil = Date.now() + delay;
    setTimeout(() => {
      if (!kickr.connected) return;
      const delivered = kickr.emit(U.controlPoint, outcome.response, true);
      this.record('response', outcome.response, delivered);
      for (const status of outcome.statuses) this.emitStatus(status);
    }, delay);
  }

  private trainerLinkEnded() {
    this.controlPoint.releaseControl();
    this.controlBusyUntil = 0;
    this.changed();
  }

  // ── Devices ────────────────────────────────────────────────────────────────

  private kickrDefinition(): PeripheralDefinition {
    const readOnly = (uuid: string, read: () => Uint8Array): CharacteristicSpec => ({ uuid, properties: { read: true }, read });
    return {
      id: 'sim-kickr-5a1f',
      name: 'SIM KICKR 5A1F',
      advertisedServices: [U.fitnessMachine, U.cyclingPower],
      services: [
        {
          uuid: U.fitnessMachine,
          characteristics: [
            readOnly(U.feature, () => encodeFitnessMachineFeature({ ...FEATURES, heartRate: this.config.hrPassthrough })),
            { uuid: U.indoorBikeData, properties: { notify: true }, onSubscribeChange: (on) => this.bindIndoorBikeData(on) },
            readOnly(U.powerRange, () => encodeSupportedPowerRange(POWER_RANGE)),
            readOnly(U.resistanceRange, () => encodeSupportedResistanceRange(RESISTANCE_RANGE, this.config.resistanceLayout)),
            { uuid: U.controlPoint, properties: { write: true, indicate: true }, write: (bytes) => this.handleControlWrite(bytes) },
            { uuid: U.status, properties: { notify: true } },
          ],
        },
        {
          uuid: U.cyclingPower,
          characteristics: [{
            uuid: U.powerMeasurement,
            properties: { notify: true },
            onSubscribeChange: (on) => this.periodic('kickr-cps', 1000, on, () => this.sendCyclingPower(this.peripherals.kickr)),
          }],
        },
        {
          uuid: U.csc,
          characteristics: [{
            uuid: U.cscMeasurement,
            properties: { notify: true },
            onSubscribeChange: (on) => this.periodic('kickr-csc', 1000, on, () => this.sendCsc(this.peripherals.kickr, true)),
          }],
        },
      ],
    };
  }

  private powerMeterDefinition(): PeripheralDefinition {
    return {
      id: 'sim-power-meter-7c2e',
      name: 'SIM Power Meter',
      advertisedServices: [U.cyclingPower],
      services: [{
        uuid: U.cyclingPower,
        characteristics: [{
          uuid: U.powerMeasurement,
          properties: { notify: true },
          onSubscribeChange: (on) => this.periodic('meter-cps', 1000, on, () => this.sendCyclingPower(this.peripherals.powerMeter)),
        }],
      }],
    };
  }

  private hrmDefinition(): PeripheralDefinition {
    return {
      id: 'sim-hrm-2f90',
      name: 'SIM HRM 2F',
      advertisedServices: [U.heartRate],
      services: [{
        uuid: U.heartRate,
        characteristics: [{
          uuid: U.heartRateMeasurement,
          properties: { notify: true },
          onSubscribeChange: (on) => {
            if (on) { this.lastHeartNotify = Date.now(); this.rrCarry = 0; }
            this.periodic('hrm', 1000, on, () => this.sendHeartRate());
          },
        }],
      }],
    };
  }

  private cadenceDefinition(): PeripheralDefinition {
    return {
      id: 'sim-cad-3b44',
      name: 'SIM CAD 3B',
      advertisedServices: [U.csc],
      services: [{
        uuid: U.csc,
        characteristics: [{
          uuid: U.cscMeasurement,
          properties: { notify: true },
          onSubscribeChange: (on) => this.periodic('cad-csc', 1000, on, () => this.sendCsc(this.peripherals.cadence, false)),
        }],
      }],
    };
  }

  /** Reconciles which devices advertise with the toggles. A device turned off drops its link and stays gone. */
  applyEnabled() {
    const { kickr, powerMeter, hrm, cadence } = this.peripherals;
    const wanted = new Map<VirtualPeripheral, boolean>([
      [kickr, this.config.enabled.trainer && this.config.trainerVariant === 'ftms'],
      [powerMeter, this.config.enabled.trainer && this.config.trainerVariant === 'power-meter'],
      [hrm, this.config.enabled.hrm],
      [cadence, this.config.enabled.cadence],
    ]);
    for (const [peripheral, on] of wanted) {
      if (peripheral.enabled === on) continue;
      peripheral.enabled = on;
      if (on) peripheral.unreachableUntil = 0;
      else peripheral.dropLink(null);
    }
    this.changed();
  }

  /** Changes settings and lets the devices pick them up. */
  configure(patch: Partial<Omit<WorldConfig, 'enabled'>> & { enabled?: Partial<WorldConfig['enabled']>; chooser?: 'auto' | 'ask' | 'cancel' | 'disabled'; bluetoothDisabled?: boolean }) {
    const { enabled, chooser, bluetoothDisabled, ...rest } = patch;
    Object.assign(this.config, rest);
    if (enabled) Object.assign(this.config.enabled, enabled);
    if (chooser === 'disabled') this.bluetooth.globallyDisabled = true;
    else if (chooser) { this.bluetooth.globallyDisabled = false; this.bluetooth.chooserMode = chooser; }
    if (bluetoothDisabled !== undefined) this.bluetooth.globallyDisabled = bluetoothDisabled;
    this.applyConfig();
  }

  private applyConfig() {
    this.controlPoint.config.resistanceLayout = this.config.resistanceLayout;
    this.refreshStreams();
    this.applyEnabled();
  }

  private peripheralsFor(device: DeviceKey | 'all'): VirtualPeripheral[] {
    const { kickr, powerMeter, hrm, cadence } = this.peripherals;
    if (device === 'trainer') return [kickr, powerMeter];
    if (device === 'hrm') return [hrm];
    if (device === 'cadence') return [cadence];
    return [kickr, powerMeter, hrm, cadence];
  }

  // ── Faults and state ───────────────────────────────────────────────────────

  fault(name: string, options: { device?: DeviceKey | 'all'; on?: boolean; count?: number; rate?: number; reconnectAfterSec?: number | null } = {}) {
    const on = options.on ?? true;
    switch (name) {
      case 'disconnect': {
        const after = options.reconnectAfterSec === undefined ? this.config.reconnectAfterSec : options.reconnectAfterSec;
        for (const peripheral of this.peripheralsFor(options.device ?? 'trainer')) {
          if (peripheral.enabled) peripheral.dropLink(after === null ? null : after * 1000);
        }
        break;
      }
      case 'silent': {
        const keys: DeviceKey[] = options.device && options.device !== 'all' ? [options.device] : ['trainer', 'hrm', 'cadence'];
        for (const key of keys) this.faults.silent[key] = on;
        const { kickr, powerMeter, hrm, cadence } = this.peripherals;
        kickr.silent = powerMeter.silent = this.faults.silent.trainer;
        hrm.silent = this.faults.silent.hrm;
        cadence.silent = this.faults.silent.cadence;
        break;
      }
      case 'rejectControl': this.faults.rejectControl = on; break;
      case 'failNext': this.faults.failNext = Math.max(0, options.count ?? 1); break;
      case 'slowControlPoint': this.faults.slowControlPoint = on; break;
      case 'dropNotifications':
        this.faults.dropRate = on ? options.rate ?? 0.1 : 0;
        for (const peripheral of Object.values(this.peripherals)) peripheral.dropRate = this.faults.dropRate;
        break;
      case 'takeControl':
        if (this.controlPoint.hasControl) {
          this.controlPoint.releaseControl();
          this.emitStatus(Uint8Array.of(FTMS_STATUS.controlPermissionLost));
        }
        break;
      case 'clear':
        Object.assign(this.faults, structuredClone(NO_FAULTS));
        for (const peripheral of Object.values(this.peripherals)) {
          peripheral.silent = false;
          peripheral.dropRate = 0;
          if (peripheral.enabled) peripheral.unreachableUntil = 0;
        }
        break;
      default: throw new RangeError(`Unknown fault "${name}".`);
    }
    this.changed();
  }

  state() {
    const m = this.model;
    const kickrUp = this.peripherals.kickr.connected;
    const mode = this.controlPoint.mode;
    return {
      mode: kickrUp ? mode.kind : 'free',
      targetPowerWatts: kickrUp && mode.kind === 'erg' ? mode.watts : null,
      resistanceLevel: kickrUp && mode.kind === 'resistance' ? mode.level / 10 : null,
      gradePercent: m.gradePercent,
      deliveredPowerWatts: Math.round(m.deliveredPowerWatts * 10) / 10,
      powerWatts: Math.round(m.powerWatts),
      cadenceRpm: Math.round(m.cadenceRpm * 10) / 10,
      heartRateBpm: m.heartRateBpm,
      speedKmh: Math.round(m.speedKmh * 10) / 10,
      distanceMeters: Math.round(m.distanceMeters),
      hasControl: this.controlPoint.hasControl,
      started: this.controlPoint.started,
      connected: {
        trainer: kickrUp || this.peripherals.powerMeter.connected,
        hrm: this.peripherals.hrm.connected,
        cadence: this.peripherals.cadence.connected,
      },
      faults: structuredClone(this.faults),
      rider: { ...m.rider },
    };
  }

  setCadence(rpm: number) { this.model.rider.targetCadenceRpm = Math.max(0, Math.min(130, rpm)); this.changed(); }
  setEffort(watts: number) { this.model.rider.effortWatts = Math.max(0, Math.min(2000, watts)); this.changed(); }
  setFtp(watts: number) { this.model.rider.ftpWatts = Math.max(50, Math.min(600, watts)); this.changed(); }

  reset() {
    this.model.reset();
    Object.assign(this.config, { ...DEFAULT_CONFIG, enabled: { ...DEFAULT_CONFIG.enabled } });
    this.fault('clear');
    for (const peripheral of Object.values(this.peripherals)) peripheral.dropLink(0);
    this.controlPoint.releaseControl();
    this.bluetooth.chooserMode = 'auto';
    this.bluetooth.globallyDisabled = false;
    this.clearLog();
    this.applyConfig();
  }
}
