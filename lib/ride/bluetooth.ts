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
import { ergShortfall } from './erg-monitor.ts';
import { rememberPairedTrainer } from './paired-trainer.ts';
import type { RideReading } from './recorder.ts';

export type RideDeviceRole = 'trainer' | 'heartRate' | 'cadence';
export type RideDeviceStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export type RideDeviceState = {
  status: RideDeviceStatus;
  dataStatus?: 'waiting' | 'live' | 'silent';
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
const SILENCE_MS = 10_000;
/** Finish waits for a procedure in flight to time out (5 s) and then for the release itself (5 s). */
const RELEASE_TIMEOUT_MS = 10_000;
const CRANK_IDLE_MS = 2500;
const WHEEL_CIRCUMFERENCE_M = 2.105;
const MAX_BACKOFF_MS = 30_000;
/** How long a reconnect waits for the link, and then again for its services and subscriptions, before starting over. */
const RECONNECT_TIMEOUT_MS = 30_000;

const ROLE_LABELS: Record<RideDeviceRole, string> = { trainer: 'trainer', heartRate: 'heart-rate sensor', cadence: 'cadence sensor' };

const emptyDevice: RideDeviceState = { dataStatus: undefined, status: 'disconnected', name: null, protocol: null, message: null, offerAllDevices: false };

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

/** `work`, unless it is still unsettled at the deadline. Abandoning the attempt drops the deadline. */
async function withDeadline<T>(work: Promise<T>, signal: AbortSignal, expire: () => void): Promise<T> {
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    deadline.reject(new Error('Bluetooth did not answer.'));
    expire();
  }, RECONNECT_TIMEOUT_MS);
  const clear = () => clearTimeout(timer);
  signal.addEventListener('abort', clear, { once: true });
  try {
    return await Promise.race([work, deadline.promise]);
  } finally {
    clear();
    signal.removeEventListener('abort', clear);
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
type NotificationSession = { stopping?: Promise<void> };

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

  private running = false;
  private trainerData?: BluetoothRemoteGATTCharacteristic;
  private staleTimer?: ReturnType<typeof setTimeout>;
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private silenceTimer?: ReturnType<typeof setTimeout>;
  private releaseTimer?: ReturnType<typeof setTimeout>;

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
    await this.openDevice(role, device);
  }

  reconnectTrainer = async () => {
    const trainer = this.connections.trainer;
    if (trainer && this.snapshot.trainer.dataStatus === 'silent' && !this.releaseTimer) {
      await this.openDevice('trainer', trainer.device, true);
    }
  };

  private async openDevice(role: RideDeviceRole, device: BluetoothDevice, retryOnFailure = false) {
    this.disconnect(role);

    const connection: Connection = { device, lifetime: new AbortController() };
    const { signal } = connection.lifetime;
    this.connections[role] = connection;
    device.addEventListener('gattserverdisconnected', () => this.handleDisconnect(role, connection), { signal });
    this.update(role, { status: 'connecting', name: device.name ?? 'Unnamed device', message: null });
    const notifications = new AbortController();
    try {
      // A first pairing waits as long as the browser does; the rider can press Disconnect.
      await this.connectGatt(role, connection, notifications, retryOnFailure);
    } catch (error) {
      // A dropped link, a newer attempt or a disconnect has taken over, however late this one failed.
      if (notifications.signal.aborted) return;
      if (retryOnFailure) return this.handleDisconnect(role, connection);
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
    this.disconnectAll();
  }

  private disconnectAll() {
    clearTimeout(this.releaseTimer);
    this.releaseTimer = undefined;
    this.running = false;
    this.chooser = null;
    for (const role of Object.keys(this.connections) as RideDeviceRole[]) this.disconnect(role);
  }

  private clearConnection(role: RideDeviceRole, connection?: Connection) {
    connection?.notifications?.abort();
    clearTimeout(this.reconnectTimers[role]);
    if (role === 'trainer') {
      clearTimeout(this.staleTimer);
      clearTimeout(this.refreshTimer);
      clearTimeout(this.silenceTimer);
      this.trainerData = undefined;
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

  setRunning(running: boolean) {
    if (this.running === running) return;
    this.running = running;
    if (this.snapshot.trainer.status === 'connected') this.watchPower();
  }

  private receivedPower(watts: number) {
    this.power = { value: Math.max(0, watts), at: Date.now() };
    this.watchPower();
  }

  private watchPower() {
    clearTimeout(this.staleTimer);
    clearTimeout(this.refreshTimer);
    clearTimeout(this.silenceTimer);
    const dataStatus = this.getReading().powerWatts === null ? 'waiting' : 'live';
    if (this.snapshot.trainer.dataStatus !== dataStatus) this.update('trainer', { dataStatus });
    if (dataStatus === 'live') {
      this.staleTimer = setTimeout(() => this.update('trainer', { dataStatus: 'waiting' }), STALE_MS);
    }
    if (!this.running) return;
    // Some power meters go quiet when coasting. Give them more time after a zero.
    const delay = this.power?.value === 0 || this.getReading().cadenceRpm === 0 ? 30_000 : SILENCE_MS;
    // One refresh per outage. Neither ERG acknowledgements nor strap readings reset this timer.
    this.silenceTimer = setTimeout(() => {
      this.update('trainer', { dataStatus: 'silent' });
    }, delay);
    this.watchTrainerStream(delay);
  }

  // One FTMS characteristic carries speed, cadence and power. A missing field
  // warrants a warning, but only silence across the whole stream warrants a restart.
  private watchTrainerStream(delay: number) {
    clearTimeout(this.refreshTimer);
    if (!this.running) return;
    this.refreshTimer = setTimeout(() => {
      const data = this.trainerData;
      const trainer = this.connections.trainer;
      const signal = trainer?.notifications?.signal;
      if (!this.running || !data || !trainer || !signal) return;
      const session = this.notificationSessions.get(trainer.device.id);
      if (session) void this.refreshData(data, signal, session);
    }, delay);
  }

  private async refreshData(data: BluetoothRemoteGATTCharacteristic, signal: AbortSignal, session: NotificationSession) {
    try {
      await this.stopPrevious(data, signal, session);
      signal.throwIfAborted();
      await data.startNotifications();
    } catch {
      // Leave manual reconnect available when the subscription cannot recover.
    }
  }

  /** End the whole ride, including while its summary remains mounted. */
  finish() {
    if (this.disposed || this.releaseTimer) return;
    this.running = false;
    this.chooser = null;
    this.disconnect('heartRate');
    this.disconnect('cadence');
    if (!this.control) return this.disconnectAll();
    // A failed or silent trainer must never hold the session open indefinitely.
    this.releaseTimer = setTimeout(() => this.disconnectAll(), RELEASE_TIMEOUT_MS);
    this.setCommand({ mode: 'free' });
    this.control.release();
  }

  /** Records the desired trainer mode and pushes it now, or after the next (re)connect. */
  setCommand(command: ErgCommand | null) {
    if (this.releaseTimer && command === null) this.disconnectAll();
    this.desiredCommand = command;
    this.control?.push();
  }

  /** A rider request can only resend the current, acknowledged target. */
  reapplyErg(watts: number) {
    const state = this.snapshot.trainerControl;
    if (!this.running || state.kind !== 'applied' || state.command !== this.desiredCommand
      || state.command.mode !== 'erg' || state.command.watts !== watts || !ergShortfall(watts, this.getReading())) return false;
    return this.control?.push() ?? false;
  }

  retryControl = () => this.control?.retry();

  private handleDisconnect(role: RideDeviceRole, connection: Connection) {
    if (this.releaseTimer) return this.disconnectAll();
    this.clearConnection(role, connection);
    this.update(role, { dataStatus: undefined, status: 'reconnecting', message: 'Connection lost. Reconnecting…' }, role === 'trainer' ? false : this.snapshot.ergAvailable);
    this.scheduleReconnect(role, connection);
  }

  private scheduleReconnect(role: RideDeviceRole, connection: Connection) {
    const attempt = this.reconnectAttempts[role] ?? 0;
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
    this.reconnectAttempts[role] = attempt + 1;
    this.reconnectTimers[role] = setTimeout(async () => {
      if (connection.lifetime.signal.aborted) return;
      const notifications = new AbortController();
      try {
        await this.connectGatt(role, connection, notifications, true);
      } catch {
        if (notifications.signal.aborted) return;
        this.clearConnection(role, connection);
        this.update(role, { status: 'reconnecting', message: 'Could not reconnect. Trying again…' });
        this.scheduleReconnect(role, connection);
      }
    }, delay);
  }

  /** One attempt, identified by its `notifications`: once those are aborted, nothing it does later counts. */
  private async connectGatt(role: RideDeviceRole, connection: Connection, notifications: AbortController, bounded: boolean) {
    connection.notifications = notifications;
    const { signal } = notifications;
    const gatt = connection.device.gatt;
    const inTime = <T>(work: Promise<T>) => bounded ? withDeadline(work, signal, () => {
      // This attempt already waited long, so the next one follows after the shortest delay: a browser may hold
      // a request open until a sleeping device wakes, and must not be left without one.
      this.reconnectAttempts[role] = 0;
      // Drops a half-made link, or cancels the pending request where the browser can.
      gatt?.disconnect();
    }) : work;
    const link = async () => {
      const server = await gatt?.connect();
      if (signal.aborted && !Object.values(this.connections).some((current) => current.device.gatt === gatt)) {
        gatt?.disconnect();
      }
      return server;
    };
    const server = await inTime(link());
    signal.throwIfAborted();
    if (!server) throw new Error('This device can’t connect to Tempo.');
    const previousSession = this.notificationSessions.get(connection.device.id);
    if (!previousSession) this.notificationSessions.set(connection.device.id, {});
    const protocol = await inTime(this.setup(role, server, signal, previousSession));
    signal.throwIfAborted();
    this.reconnectAttempts[role] = 0;
    if (role === 'trainer') rememberPairedTrainer(connection.device);
    this.update(role, { status: 'connected', protocol, message: null }, this.control !== null);
    if (role === 'trainer') {
      this.watchPower();
      this.control?.push();
    }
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
      signal.throwIfAborted();
      this.trainerData = data;
      await this.listen(data, signal, (value) => {
        const parsed = parseIndoorBikeData(value);
        const now = Date.now();
        if (parsed.cadenceRpm !== null) this.trainerCadence = { value: parsed.cadenceRpm, at: now };
        if (parsed.speedKmh !== null) this.trainerSpeed = { value: parsed.speedKmh / 3.6, at: now };
        if (parsed.heartRateBpm) this.trainerHeartRate = { value: parsed.heartRateBpm, at: now };
        if (parsed.powerWatts !== null) this.receivedPower(parsed.powerWatts);
        else this.watchTrainerStream(parsed.cadenceRpm === 0 || this.power?.value === 0 ? 30_000 : SILENCE_MS);
      }, previousSession);
      const control = await ftms.getCharacteristic(BLE_UUIDS.fitnessMachineControlPoint).catch(() => null);
      if (control) {
        const session = new FtmsControlSession(control, signal, () => this.desiredCommand, async () => {
          const range = await ftms.getCharacteristic(0x2ad6);
          return range.readValue();
        }, (trainerControl) => {
          if (signal.aborted || this.control !== session) return;
          if (this.releaseTimer && trainerControl.kind === 'applied' && trainerControl.command === this.desiredCommand) {
            this.disconnectAll();
            return;
          }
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
    signal.throwIfAborted();
    this.trainerData = power;
    await this.listen(power, signal, (value) => {
      const parsed = parseCyclingPowerMeasurement(value);
      if (parsed.crank) this.handleCrank('trainer', parsed.crank);
      this.receivedPower(parsed.powerWatts);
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

  private async stopPrevious(characteristic: BluetoothRemoteGATTCharacteristic, signal: AbortSignal, previousSession: NotificationSession) {
    // Chromium can keep a notify session bound to the pre-disconnect characteristic.
    if (previousSession.stopping) await previousSession.stopping;
    signal.throwIfAborted();
    // Don't let a hung Chrome cleanup block every future connection to this device.
    const timeout = Promise.withResolvers<void>();
    const timer = setTimeout(timeout.resolve, STALE_MS);
    const stopping = Promise.race([characteristic.stopNotifications(), timeout.promise]).then(
      () => undefined,
      () => undefined, // Already stopped is fine. Still subscribe to the new characteristic.
    );
    previousSession.stopping = stopping;
    await stopping;
    clearTimeout(timer);
    if (previousSession.stopping === stopping) previousSession.stopping = undefined;
    signal.throwIfAborted();
  }

  private async listen(
    characteristic: BluetoothRemoteGATTCharacteristic,
    signal: AbortSignal,
    onValue: (value: DataView) => void,
    previousSession: NotificationSession | undefined,
    telemetry = true,
  ) {
    signal.throwIfAborted();
    if (previousSession) await this.stopPrevious(characteristic, signal, previousSession);
    signal.throwIfAborted();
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
