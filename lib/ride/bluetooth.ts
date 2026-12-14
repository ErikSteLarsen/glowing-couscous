'use client';

import {
  BLE_UUIDS,
  cadenceFromCrank,
  parseCscMeasurement,
  parseCyclingPowerMeasurement,
  parseHeartRateMeasurement,
  parseIndoorBikeData,
  speedFromWheel,
  type CrankData,
  type WheelData,
} from './ble-parsers.ts';
import { type ErgCommand, type TrainerControlState, FtmsControlSession } from './ftms-control.ts';
import { blockedBluetooth, type BluetoothBlocker } from './bluetooth-support.ts';
import { rememberPairedTrainer } from './paired-trainer.ts';
import type { RideReading } from './recorder.ts';

export type RideDeviceRole = 'trainer' | 'heartRate' | 'cadence';
export type RideDeviceStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export type RideDeviceState = {
  status: RideDeviceStatus;
  name: string | null;
  /** 'ftms' trainers accept ERG targets; 'cycling-power' trainers only report power. */
  protocol: 'ftms' | 'cycling-power' | 'heart-rate' | 'csc' | null;
  message: string | null;
  /** The rider closed the filtered chooser, so offer the list of every nearby device. */
  offerAllDevices: boolean;
};

/** `blocker` is set when the browser refuses Bluetooth only once asked, as Brave does with its setting off. */
export type RideDevicesSnapshot = Record<RideDeviceRole, RideDeviceState> & { ergAvailable: boolean; trainerControl: TrainerControlState; blocker: BluetoothBlocker | null };

const STALE_MS = 3000;
const CRANK_IDLE_MS = 2500;
const WHEEL_CIRCUMFERENCE_M = 2.105;
const MAX_BACKOFF_MS = 30_000;

const ROLE_LABELS: Record<RideDeviceRole, string> = { trainer: 'trainer', heartRate: 'heart-rate sensor', cadence: 'cadence sensor' };

const emptyDevice: RideDeviceState = { status: 'disconnected', name: null, protocol: null, message: null, offerAllDevices: false };

/**
 * Chrome on Linux (tested with BlueZ 5.87) listed no devices when every filter was a service filter.
 * With a namePrefix filter present Chrome skips the platform scan filter, and devices that match a
 * service filter show up again, so each role also lists common brand names. Names are case-sensitive.
 */
const NAME_PREFIXES: Record<RideDeviceRole, string[]> = {
  trainer: [
    'Tacx', 'TACX', 'KICKR', 'WAHOO KICKR', 'Wahoo KICKR', 'Zwift Hub', 'DIRETO', 'SUITO', 'ZUMO', 'JUSTO', 'AVANTI',
    'Elite', 'ELITE', 'Saris', 'CycleOps', 'Wattbike', 'Stages', 'Kinetic', 'JetBlack', 'Volt', 'VANRYSEL-HT-',
    'Van Rysel', 'THINK X', 'THINK-', 'THINK_', 'Assioma', 'Favero', '4iiii',
  ],
  heartRate: ['HRM', 'Polar', 'TICKR', 'Wahoo', 'Garmin', 'Forerunner', 'COROS', 'CooSpo', 'Magene', 'Suunto'],
  cadence: ['Wahoo', 'Garmin', 'Magene', 'XOSS', 'CooSpo', 'Moofit'],
};

const ROLE_SERVICES: Record<RideDeviceRole, number[]> = {
  trainer: [BLE_UUIDS.fitnessMachineService, BLE_UUIDS.cyclingPowerService],
  heartRate: [BLE_UUIDS.heartRateService],
  cadence: [BLE_UUIDS.cyclingSpeedCadenceService],
};

/** Trainers may also report cadence and heart rate. */
const EXTRA_SERVICES: Record<RideDeviceRole, number[]> = {
  trainer: [BLE_UUIDS.cyclingSpeedCadenceService, BLE_UUIDS.heartRateService],
  heartRate: [],
  cadence: [],
};

export function requestOptions(role: RideDeviceRole, allDevices = false): RequestDeviceOptions {
  const optionalServices = [...ROLE_SERVICES[role], ...EXTRA_SERVICES[role]];
  if (allDevices) return { acceptAllDevices: true, optionalServices };
  return {
    filters: [
      ...ROLE_SERVICES[role].map((service) => ({ services: [service] })),
      ...NAME_PREFIXES[role].map((namePrefix) => ({ namePrefix })),
    ],
    optionalServices,
  };
}

/** Brave's setting and Chromium's kill switch reject with the same error as a cancelled chooser; the message tells them apart. */
export function isGlobalBlock(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotFoundError' && /globally disabled/i.test(error.message);
}

const MISSING_SERVICE_MESSAGES: Record<RideDeviceRole, string> = {
  trainer: 'This device doesn’t send power, so it can’t be used as a trainer.',
  heartRate: 'This device doesn’t send heart rate.',
  cadence: 'This device doesn’t send cadence.',
};

async function requireService(server: BluetoothRemoteGATTServer, service: number, role: RideDeviceRole): Promise<BluetoothRemoteGATTService> {
  try {
    return await server.getPrimaryService(service);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') throw new Error(MISSING_SERVICE_MESSAGES[role]);
    throw error;
  }
}

function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.bluetooth?.requestDevice === 'function';
}

type Timed = { value: number; at: number };
type Connection = {
  device: BluetoothDevice;
  lifetime: AbortController;
  notifications?: AbortController;
};
type NotificationSession = { stopping?: Promise<BluetoothRemoteGATTCharacteristic> };

/**
 * Owns trainer, heart-rate and cadence connections. Disconnects never throw into the
 * ride: the manager reports status and keeps reconnecting with exponential backoff.
 */
export class RideDeviceManager {
  private connections: Partial<Record<RideDeviceRole, Connection>> = {};
  private notificationSessions = new Map<string, NotificationSession>();
  private chooser: symbol | null = null;
  private reconnectTimers: Partial<Record<RideDeviceRole, ReturnType<typeof setTimeout>>> = {};
  private reconnectAttempts: Partial<Record<RideDeviceRole, number>> = {};
  private snapshot: RideDevicesSnapshot = { trainer: emptyDevice, heartRate: emptyDevice, cadence: emptyDevice, ergAvailable: false, trainerControl: { kind: 'idle' }, blocker: null };
  private listeners = new Set<() => void>();
  private control: FtmsControlSession | null = null;
  private readingListeners = new Set<(now: number) => void>();
  private desiredCommand: ErgCommand | null = null;
  private disposed = false;

  private power: Timed | null = null;
  private trainerCadence: Timed | null = null;
  private sensorCadence: Timed | null = null;
  private trainerHeartRate: Timed | null = null;
  private strapHeartRate: Timed | null = null;
  private trainerSpeed: Timed | null = null;
  private wheelSpeed: Timed | null = null;
  private lastCrank: Partial<Record<'trainer' | 'cadence', { data: CrankData; changedAt: number; receivedAt: number }>> = {};
  private lastWheel: WheelData | null = null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getSnapshot = () => this.snapshot;

  subscribeReadings(listener: (now: number) => void) {
    this.readingListeners.add(listener);
    return () => { this.readingListeners.delete(listener); };
  }

  private update(role: RideDeviceRole, patch: Partial<RideDeviceState>, ergAvailable = this.snapshot.ergAvailable) {
    this.snapshot = {
      ...this.snapshot,
      [role]: { ...this.snapshot[role], ...patch },
      ergAvailable,
      trainerControl: ergAvailable ? this.snapshot.trainerControl : { kind: 'idle' },
    };
    for (const listener of this.listeners) listener();
  }

  /** Latest fresh values. Strap heart rate and cadence sensors win over trainer-reported values. */
  getReading(now = Date.now()): RideReading {
    const fresh = (value: Timed | null) => value && now - value.at <= STALE_MS ? value.value : null;
    const cadence = (source: 'trainer' | 'cadence', value: Timed | null) => {
      const crank = this.lastCrank[source];
      if (crank && now - crank.receivedAt > STALE_MS) return null;
      return crank && now - crank.changedAt >= CRANK_IDLE_MS ? 0 : fresh(value);
    };
    return {
      powerWatts: fresh(this.power),
      heartRateBpm: fresh(this.strapHeartRate) ?? fresh(this.trainerHeartRate),
      cadenceRpm: cadence('cadence', this.sensorCadence) ?? cadence('trainer', this.trainerCadence),
      speedMetersPerSecond: fresh(this.trainerSpeed) ?? fresh(this.wheelSpeed),
    };
  }

  /** Must be called from a user gesture (button click). `allDevices` lists every nearby device, for ones the filters miss. */
  async connect(role: RideDeviceRole, { allDevices = false } = {}): Promise<void> {
    if (this.disposed || this.chooser || this.snapshot[role].status === 'connecting') return;
    if (!isWebBluetoothAvailable()) {
      this.update(role, { status: 'error', message: 'This browser can’t use Bluetooth.' });
      return;
    }
    const chooser = Symbol();
    this.chooser = chooser;
    let device: BluetoothDevice;
    try {
      device = await navigator.bluetooth!.requestDevice(requestOptions(role, allDevices));
    } catch (error) {
      if (this.chooser !== chooser) return;
      this.chooser = null;
      if (isGlobalBlock(error)) {
        this.snapshot = { ...this.snapshot, blocker: blockedBluetooth('brave' in navigator, navigator.userAgent) };
        this.update(role, { status: 'disconnected', message: null });
        return;
      }
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        if (!allDevices && this.snapshot[role].status !== 'connected') this.update(role, { offerAllDevices: true });
        return;
      }
      this.update(role, { status: 'error', message: error instanceof Error ? error.message : 'Could not open the list of Bluetooth devices.' });
      return;
    }
    if (this.chooser !== chooser) return;
    this.chooser = null;
    const otherRole = (Object.keys(this.connections) as RideDeviceRole[])
      .find((current) => current !== role && this.connections[current]!.device.id === device.id);
    if (otherRole) {
      // Roles share the device's GATT server, so connecting it twice would drop the other role too.
      this.update(role, { status: 'error', message: `${device.name ?? 'This device'} is already connected as your ${ROLE_LABELS[otherRole]}.`, offerAllDevices: true });
      return;
    }
    this.disconnect(role);

    const connection: Connection = { device, lifetime: new AbortController() };
    const { signal } = connection.lifetime;
    this.connections[role] = connection;
    device.addEventListener('gattserverdisconnected', () => this.handleDisconnect(role, connection), { signal });
    this.update(role, { status: 'connecting', name: device.name ?? 'Unnamed device', message: null });
    try {
      await this.connectGatt(role, connection);
    } catch (error) {
      if (signal.aborted || this.snapshot[role].status === 'reconnecting') return;
      this.disconnect(role);
      this.update(role, { status: 'error', name: device.name ?? null, message: error instanceof Error ? error.message : 'Could not connect.', offerAllDevices: true });
    }
  }

  disconnect(role: RideDeviceRole) {
    const connection = this.connections[role];
    delete this.connections[role];
    connection?.lifetime.abort();
    this.clearConnection(role, connection);
    this.reconnectAttempts[role] = 0;
    connection?.device.gatt?.disconnect();
    this.update(role, { ...emptyDevice }, role === 'trainer' ? false : this.snapshot.ergAvailable);
  }

  activate() {
    this.disposed = false;
  }

  dispose() {
    this.disposed = true;
    this.chooser = null;
    for (const role of Object.keys(this.connections) as RideDeviceRole[]) this.disconnect(role);
  }

  private clearConnection(role: RideDeviceRole, connection?: Connection) {
    connection?.notifications?.abort();
    clearTimeout(this.reconnectTimers[role]);
    if (role === 'trainer') {
      this.control = null;
      this.power = this.trainerCadence = this.trainerSpeed = this.trainerHeartRate = null;
      delete this.lastCrank.trainer;
    } else if (role === 'cadence') {
      this.lastWheel = this.sensorCadence = this.wheelSpeed = null;
      delete this.lastCrank.cadence;
    } else {
      this.strapHeartRate = null;
    }
  }

  /** Records the desired trainer mode and pushes it now, or after the next (re)connect. */
  setCommand(command: ErgCommand | null) {
    this.desiredCommand = command;
    this.control?.push();
  }

  retryControl = () => this.control?.retry();

  private handleDisconnect(role: RideDeviceRole, connection: Connection) {
    this.clearConnection(role, connection);
    this.update(role, { status: 'reconnecting', message: 'Connection lost. Reconnecting…' }, role === 'trainer' ? false : this.snapshot.ergAvailable);
    this.scheduleReconnect(role, connection);
  }

  private scheduleReconnect(role: RideDeviceRole, connection: Connection) {
    const attempt = this.reconnectAttempts[role] ?? 0;
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
    this.reconnectAttempts[role] = attempt + 1;
    this.reconnectTimers[role] = setTimeout(async () => {
      if (connection.lifetime.signal.aborted) return;
      try {
        await this.connectGatt(role, connection);
      } catch {
        if (connection.lifetime.signal.aborted || connection.notifications?.signal.aborted) return;
        this.clearConnection(role, connection);
        this.update(role, { status: 'reconnecting', message: 'Could not reconnect. Trying again…' });
        this.scheduleReconnect(role, connection);
      }
    }, delay);
  }

  private async connectGatt(role: RideDeviceRole, connection: Connection) {
    const notifications = new AbortController();
    connection.notifications = notifications;
    const { signal } = notifications;
    const gatt = connection.device.gatt;
    const server = await gatt?.connect();
    if (signal.aborted && !Object.values(this.connections).some((current) => current.device.gatt === gatt)) {
      gatt?.disconnect();
    }
    signal.throwIfAborted();
    if (!server) throw new Error('This device can’t connect to TempoBuilder.');
    const previousSession = this.notificationSessions.get(connection.device.id);
    if (!previousSession) this.notificationSessions.set(connection.device.id, {});
    const protocol = await this.setup(role, server, signal, previousSession);
    signal.throwIfAborted();
    this.reconnectAttempts[role] = 0;
    if (role === 'trainer') rememberPairedTrainer(connection.device);
    this.update(role, { status: 'connected', protocol, message: null }, this.control !== null);
    if (role === 'trainer') this.control?.push();
  }

  private async setup(role: RideDeviceRole, server: BluetoothRemoteGATTServer, signal: AbortSignal, previousSession: NotificationSession | undefined): Promise<RideDeviceState['protocol']> {
    if (role === 'heartRate') {
      const characteristic = await (await requireService(server, BLE_UUIDS.heartRateService, role)).getCharacteristic(BLE_UUIDS.heartRateMeasurement);
      await this.listen(characteristic, signal, (data) => {
        const value = parseHeartRateMeasurement(data);
        this.strapHeartRate = value ? { value, at: Date.now() } : null;
      }, previousSession);
      return 'heart-rate';
    }
    if (role === 'cadence') {
      const characteristic = await (await requireService(server, BLE_UUIDS.cyclingSpeedCadenceService, role)).getCharacteristic(BLE_UUIDS.cscMeasurement);
      await this.listen(characteristic, signal, (data) => {
        const measurement = parseCscMeasurement(data);
        if (measurement.crank) this.handleCrank('cadence', measurement.crank);
        if (measurement.wheel) {
          const speed = speedFromWheel(this.lastWheel, measurement.wheel, WHEEL_CIRCUMFERENCE_M, 1024);
          this.lastWheel = measurement.wheel;
          if (speed !== null) this.wheelSpeed = { value: speed, at: Date.now() };
        }
      }, previousSession);
      return 'csc';
    }

    const ftms = await server.getPrimaryService(BLE_UUIDS.fitnessMachineService).catch(() => null);
    if (ftms) {
      const data = await ftms.getCharacteristic(BLE_UUIDS.indoorBikeData);
      await this.listen(data, signal, (value) => {
        const parsed = parseIndoorBikeData(value);
        const now = Date.now();
        if (parsed.powerWatts !== null) this.power = { value: Math.max(0, parsed.powerWatts), at: now };
        if (parsed.cadenceRpm !== null) this.trainerCadence = { value: parsed.cadenceRpm, at: now };
        if (parsed.speedKmh !== null) this.trainerSpeed = { value: parsed.speedKmh / 3.6, at: now };
        if (parsed.heartRateBpm) this.trainerHeartRate = { value: parsed.heartRateBpm, at: now };
      }, previousSession);
      const control = await ftms.getCharacteristic(BLE_UUIDS.fitnessMachineControlPoint).catch(() => null);
      if (control) {
        const session = new FtmsControlSession(control, signal, () => this.desiredCommand, async () => {
          const range = await ftms.getCharacteristic(0x2ad6);
          return range.readValue();
        }, (trainerControl) => {
          if (signal.aborted || this.control !== session) return;
          // Keep showing the last acknowledged target while a newer one is in flight.
          if (trainerControl.kind === 'applying' && (this.snapshot.trainerControl.kind === 'applying' || this.snapshot.trainerControl.kind === 'applied')) return;
          this.snapshot = { ...this.snapshot, trainerControl };
          for (const listener of this.listeners) listener();
        });
        await this.listen(control, signal, (value) => session.handleIndication(value), previousSession, false);
        signal.throwIfAborted();
        this.control = session;
      }
      return 'ftms';
    }
    const power = await (await requireService(server, BLE_UUIDS.cyclingPowerService, role)).getCharacteristic(BLE_UUIDS.cyclingPowerMeasurement);
    await this.listen(power, signal, (value) => {
      const parsed = parseCyclingPowerMeasurement(value);
      this.power = { value: Math.max(0, parsed.powerWatts), at: Date.now() };
      if (parsed.crank) this.handleCrank('trainer', parsed.crank);
    }, previousSession);
    return 'cycling-power';
  }

  private handleCrank(source: 'trainer' | 'cadence', crank: CrankData) {
    const now = Date.now();
    const previous = this.lastCrank[source];
    const cadence = cadenceFromCrank(previous?.data ?? null, crank);
    if (!previous || previous.data.eventTime1024 !== crank.eventTime1024 || previous.data.revolutions !== crank.revolutions) {
      this.lastCrank[source] = { data: crank, changedAt: now, receivedAt: now };
    } else {
      previous.receivedAt = now;
    }
    if (cadence === null) return;
    if (source === 'cadence') this.sensorCadence = { value: cadence, at: now };
    else this.trainerCadence = { value: cadence, at: now };
  }

  private async listen(
    characteristic: BluetoothRemoteGATTCharacteristic,
    signal: AbortSignal,
    onValue: (value: DataView) => void,
    previousSession: NotificationSession | undefined,
    telemetry = true,
  ) {
    signal.throwIfAborted();
    if (previousSession) {
      // Chromium can keep a notify session bound to the pre-disconnect characteristic.
      if (previousSession.stopping) await previousSession.stopping.catch(() => undefined);
      signal.throwIfAborted();
      previousSession.stopping = characteristic.stopNotifications().finally(() => {
        previousSession.stopping = undefined;
      });
      // A characteristic without a live session may reject; the new subscription still needs to start.
      await previousSession.stopping.catch(() => undefined);
      signal.throwIfAborted();
    }
    characteristic.addEventListener('characteristicvaluechanged', () => {
      if (!characteristic.value) return;
      try {
        onValue(characteristic.value);
      } catch {
        // A malformed packet is dropped; the next notification replaces it.
        return;
      }
      if (telemetry) {
        const now = Date.now();
        for (const listener of this.readingListeners) listener(now);
      }
    }, { signal });
    return characteristic.startNotifications();
  }
}
