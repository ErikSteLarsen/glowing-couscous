import { resolveCharacteristicUuid, resolveServiceUuid } from './uuid.ts';

/**
 * A virtual Bluetooth stack with the shape of the Web Bluetooth API as Chrome ships it:
 * `navigator.bluetooth`, `BluetoothDevice`, `BluetoothRemoteGATTServer / Service / Characteristic`.
 * Peripherals describe themselves with plain specs; this file owns every API rule (permissions,
 * errors, latency, disconnect semantics) so the devices only produce bytes.
 */

export type CharacteristicProperties = { read?: boolean; write?: boolean; writeWithoutResponse?: boolean; notify?: boolean; indicate?: boolean };

export type CharacteristicSpec = {
  uuid: string;
  properties: CharacteristicProperties;
  read?: () => Uint8Array;
  /** Handles a write; may throw a DOMException, which the caller of writeValue sees. */
  write?: (bytes: Uint8Array) => void | Promise<void>;
  /** Called when the first client subscribes and when the last one leaves. */
  onSubscribeChange?: (subscribed: boolean) => void;
};

export type ServiceSpec = { uuid: string; characteristics: CharacteristicSpec[] };

export type LatencyConfig = {
  /** Range, ms, for gatt.connect(). */
  connectMs: [number, number];
  /** Range, ms, for every other GATT operation. */
  gattMs: [number, number];
  /** How long the auto chooser looks before it picks. */
  chooserMs: number;
};

export const REALISTIC_LATENCY: LatencyConfig = { connectMs: [300, 800], gattMs: [20, 60], chooserMs: 400 };
export const INSTANT_LATENCY: LatencyConfig = { connectMs: [0, 0], gattMs: [0, 0], chooserMs: 0 };

export type ChooserMode = 'auto' | 'ask' | 'cancel';

export type ChooserRequest = { id: number; matches: Array<{ id: string; name: string }>; choose: (deviceId: string | null) => void };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function toBytes(value: unknown): Uint8Array {
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
  throw new TypeError("Failed to execute 'writeValue' on 'BluetoothRemoteGATTCharacteristic': The provided value is not of type '(ArrayBuffer or ArrayBufferView)'.");
}

function dataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.slice().buffer);
}

const disconnected = () => new DOMException('GATT Server is disconnected. Cannot perform GATT operations. (Re)connect first with `device.gatt.connect`.', 'NetworkError');

type Session = { alive: boolean; subscribed: Map<string, SimCharacteristic> };

export class SimCharacteristic extends EventTarget {
  readonly uuid: string;
  readonly service: SimService;
  readonly properties: Record<string, boolean>;
  value: DataView | null = null;
  private readonly spec: CharacteristicSpec;

  constructor(service: SimService, spec: CharacteristicSpec) {
    super();
    this.service = service;
    this.spec = spec;
    this.uuid = spec.uuid;
    const p = spec.properties;
    this.properties = {
      broadcast: false, read: !!p.read, writeWithoutResponse: !!p.writeWithoutResponse, write: !!p.write,
      notify: !!p.notify, indicate: !!p.indicate, authenticatedSignedWrites: false, reliableWrite: false, writableAuxiliaries: false,
    };
  }

  private async operation<T>(run: (session: Session) => T | Promise<T>): Promise<T> {
    const peripheral = this.service.device.peripheral;
    const session = this.service.session;
    await peripheral.stack.gattDelay();
    if (peripheral.session !== session && peripheral.connected) throw new DOMException('Characteristic is no longer valid. Remember to retrieve the characteristic again after reconnecting.', 'InvalidStateError');
    if (!session.alive) throw disconnected();
    return run(session);
  }

  async readValue(): Promise<DataView> {
    if (!this.spec.properties.read || !this.spec.read) throw new DOMException('GATT operation not permitted.', 'NotSupportedError');
    return this.operation(() => {
      this.value = dataView(this.spec.read!());
      this.dispatchEvent(new Event('characteristicvaluechanged', { bubbles: true }));
      return this.value;
    });
  }

  private async write(value: unknown, mode: 'response' | 'withoutResponse' | 'legacy') {
    const bytes = toBytes(value);
    const p = this.spec.properties;
    const allowed = mode === 'withoutResponse' ? p.writeWithoutResponse : mode === 'response' ? p.write : p.write || p.writeWithoutResponse;
    if (!allowed || !this.spec.write) throw new DOMException('GATT operation not permitted.', 'NotSupportedError');
    if (bytes.length > 512) throw new DOMException('Value can\'t exceed 512 bytes.', 'InvalidModificationError');
    await this.operation(() => this.spec.write!(bytes));
  }

  writeValue(value: BufferSource) { return this.write(value, 'legacy'); }
  writeValueWithResponse(value: BufferSource) { return this.write(value, 'response'); }
  writeValueWithoutResponse(value: BufferSource) { return this.write(value, 'withoutResponse'); }

  async startNotifications(): Promise<this> {
    if (!this.spec.properties.notify && !this.spec.properties.indicate) throw new DOMException('GATT Error: Not supported.', 'NotSupportedError');
    await this.operation((session) => {
      const already = session.subscribed.has(this.uuid);
      session.subscribed.set(this.uuid, this);
      if (!already) this.spec.onSubscribeChange?.(true);
    });
    return this;
  }

  async stopNotifications(): Promise<this> {
    await this.operation((session) => {
      if (session.subscribed.get(this.uuid) === this) {
        session.subscribed.delete(this.uuid);
        this.spec.onSubscribeChange?.(false);
      }
    });
    return this;
  }

  /** Called by the peripheral for each notification or indication. */
  deliver(bytes: Uint8Array) {
    this.value = dataView(bytes);
    this.dispatchEvent(new Event('characteristicvaluechanged', { bubbles: true }));
  }
}

export class SimService {
  readonly uuid: string;
  readonly isPrimary = true;
  readonly device: SimDevice;
  readonly session: Session;
  private readonly spec: ServiceSpec;
  private readonly cache = new Map<string, SimCharacteristic>();

  constructor(device: SimDevice, spec: ServiceSpec, session: Session) {
    this.device = device;
    this.spec = spec;
    this.uuid = spec.uuid;
    this.session = session;
  }

  private wrap(spec: CharacteristicSpec) {
    let wrapper = this.cache.get(spec.uuid);
    if (!wrapper) { wrapper = new SimCharacteristic(this, spec); this.cache.set(spec.uuid, wrapper); }
    return wrapper;
  }

  async getCharacteristic(characteristic: BluetoothCharacteristicUUID): Promise<SimCharacteristic> {
    const uuid = resolveCharacteristicUuid(characteristic);
    await this.device.peripheral.stack.gattDelay();
    if (!this.session.alive) throw disconnected();
    const spec = this.spec.characteristics.find((candidate) => candidate.uuid === uuid);
    if (!spec) throw new DOMException(`No Characteristics matching UUID ${uuid} found in Service with UUID ${this.uuid}.`, 'NotFoundError');
    return this.wrap(spec);
  }

  async getCharacteristics(characteristic?: BluetoothCharacteristicUUID): Promise<SimCharacteristic[]> {
    const uuid = characteristic === undefined ? null : resolveCharacteristicUuid(characteristic);
    await this.device.peripheral.stack.gattDelay();
    if (!this.session.alive) throw disconnected();
    const found = this.spec.characteristics.filter((candidate) => uuid === null || candidate.uuid === uuid);
    if (found.length === 0) throw new DOMException(`No Characteristics matching UUID ${uuid} found in Service with UUID ${this.uuid}.`, 'NotFoundError');
    return found.map((spec) => this.wrap(spec));
  }
}

export class SimServer {
  readonly device: SimDevice;
  private connecting: Promise<SimServer> | null = null;

  constructor(device: SimDevice) {
    this.device = device;
  }

  get connected() { return this.device.peripheral.session?.alive === true; }

  connect(): Promise<SimServer> {
    const peripheral = this.device.peripheral;
    if (this.connected) return Promise.resolve(this);
    this.connecting ??= (async () => {
      try {
        await peripheral.stack.connectDelay();
        if (!peripheral.isReachable()) throw new DOMException('Connection attempt failed.', 'NetworkError');
        if (!this.connected) peripheral.session = { alive: true, subscribed: new Map() };
        peripheral.onConnected();
        return this;
      } finally {
        this.connecting = null;
      }
    })();
    return this.connecting;
  }

  disconnect() {
    this.device.peripheral.disconnectFromClient();
  }

  private async primaryServices(): Promise<SimService[]> {
    const peripheral = this.device.peripheral;
    const session = peripheral.session;
    await peripheral.stack.gattDelay();
    if (!session?.alive || peripheral.session !== session) throw disconnected();
    return peripheral.serviceSpecs.map((spec) => this.device.serviceFor(spec, session));
  }

  async getPrimaryService(service: BluetoothServiceUUID): Promise<SimService> {
    const uuid = resolveServiceUuid(service);
    if (!this.connected) { await this.device.peripheral.stack.gattDelay(); throw disconnected(); }
    if (!this.device.allowedServices.has(uuid)) {
      throw new DOMException(`Origin is not allowed to access the service. Tip: Add the service UUID to 'optionalServices' in requestDevice() options. https://goo.gl/HxfxSQ`, 'SecurityError');
    }
    const found = (await this.primaryServices()).filter((candidate) => candidate.uuid === uuid);
    if (found.length === 0) throw new DOMException(`No Services matching UUID ${uuid} found in Device.`, 'NotFoundError');
    return found[0];
  }

  async getPrimaryServices(service?: BluetoothServiceUUID): Promise<SimService[]> {
    const uuid = service === undefined ? null : resolveServiceUuid(service);
    if (uuid !== null && !this.device.allowedServices.has(uuid)) {
      throw new DOMException(`Origin is not allowed to access the service. Tip: Add the service UUID to 'optionalServices' in requestDevice() options. https://goo.gl/HxfxSQ`, 'SecurityError');
    }
    const found = (await this.primaryServices()).filter((candidate) => this.device.allowedServices.has(candidate.uuid) && (uuid === null || candidate.uuid === uuid));
    if (found.length === 0) throw new DOMException(`No Services matching UUID ${uuid ?? ''} found in Device.`, 'NotFoundError');
    return found;
  }
}

export class SimDevice extends EventTarget {
  readonly id: string;
  readonly name: string;
  readonly gatt: SimServer;
  readonly peripheral: VirtualPeripheral;
  readonly allowedServices = new Set<string>();
  readonly watchingAdvertisements = false;
  private services = new Map<string, SimService>();
  private servicesSession: Session | null = null;

  constructor(peripheral: VirtualPeripheral) {
    super();
    this.peripheral = peripheral;
    this.id = peripheral.id;
    this.name = peripheral.name;
    this.gatt = new SimServer(this);
  }

  serviceFor(spec: ServiceSpec, session: Session): SimService {
    if (this.servicesSession !== session) { this.services = new Map(); this.servicesSession = session; }
    let service = this.services.get(spec.uuid);
    if (!service) { service = new SimService(this, spec, session); this.services.set(spec.uuid, service); }
    return service;
  }

  async forget() { this.allowedServices.clear(); }
}

export type PeripheralDefinition = {
  id: string;
  name: string;
  advertisedServices: string[];
  services: ServiceSpec[];
};

/** One simulated physical peripheral: advertising, one connection at a time, faults. */
export class VirtualPeripheral {
  readonly id: string;
  readonly name: string;
  readonly advertisedServices: string[];
  serviceSpecs: ServiceSpec[];
  readonly stack: VirtualBluetooth;
  readonly device: SimDevice;
  session: Session | null = null;
  enabled = true;
  /** Epoch ms until which the device refuses connections; Infinity means it stays gone. */
  unreachableUntil = 0;
  silent = false;
  dropRate = 0;
  onConnectedHook?: () => void;
  onDisconnectedHook?: () => void;

  constructor(stack: VirtualBluetooth, definition: PeripheralDefinition) {
    this.stack = stack;
    this.id = definition.id;
    this.name = definition.name;
    this.advertisedServices = definition.advertisedServices;
    this.serviceSpecs = definition.services;
    this.device = new SimDevice(this);
  }

  get connected() { return this.session?.alive === true; }

  isReachable() { return this.enabled && Date.now() >= this.unreachableUntil; }

  onConnected() { this.onConnectedHook?.(); }

  /** The page called gatt.disconnect(). */
  disconnectFromClient() {
    if (this.endSession()) queueMicrotask(() => this.device.dispatchEvent(new Event('gattserverdisconnected', { bubbles: true })));
  }

  /** The device dropped the link (out of range, battery, another app). Optionally refuses connections for a while. */
  dropLink(reconnectAfterMs: number | null = 0) {
    this.unreachableUntil = reconnectAfterMs === null ? Number.POSITIVE_INFINITY : Date.now() + reconnectAfterMs;
    if (this.endSession()) this.device.dispatchEvent(new Event('gattserverdisconnected', { bubbles: true }));
  }

  private endSession(): boolean {
    const session = this.session;
    if (!session?.alive) return false;
    session.alive = false;
    for (const characteristic of session.subscribed.values()) this.notifySubscribeEnded(characteristic);
    session.subscribed.clear();
    this.onDisconnectedHook?.();
    return true;
  }

  private notifySubscribeEnded(characteristic: SimCharacteristic) {
    const spec = this.serviceSpecs.flatMap((service) => service.characteristics).find((candidate) => candidate.uuid === characteristic.uuid);
    spec?.onSubscribeChange?.(false);
  }

  /** Sends a notification or indication to the subscribed client. `reliable` skips silent and drop faults (indications are acknowledged). */
  emit(characteristicUuid: string, bytes: Uint8Array, reliable = false) {
    const session = this.session;
    if (!session?.alive) return false;
    const target = session.subscribed.get(characteristicUuid);
    if (!target) return false;
    if (!reliable && (this.silent || (this.dropRate > 0 && this.stack.random() < this.dropRate))) return false;
    target.deliver(bytes);
    return true;
  }

  isSubscribed(characteristicUuid: string) {
    return this.session?.alive === true && this.session.subscribed.has(characteristicUuid);
  }
}

function matchesFilter(peripheral: VirtualPeripheral, filter: BluetoothLEScanFilter): boolean {
  if (filter.services && !filter.services.every((service) => peripheral.advertisedServices.includes(resolveServiceUuid(service)))) return false;
  if (filter.name !== undefined && peripheral.name !== filter.name) return false;
  if (filter.namePrefix !== undefined && !peripheral.name.startsWith(filter.namePrefix)) return false;
  return true;
}

export class VirtualBluetooth extends EventTarget {
  latency: LatencyConfig;
  chooserMode: ChooserMode = 'auto';
  globallyDisabled = false;
  /** Chrome insists on a transient user activation. Disabled for headless tests. */
  requireUserActivation = true;
  readonly peripherals: VirtualPeripheral[] = [];
  chooser: ChooserRequest | null = null;
  readonly referringDevice = null;
  private granted = new Set<SimDevice>();
  private chooserCounter = 0;
  private chooserListeners = new Set<() => void>();
  readonly random: () => number;

  constructor({ latency = REALISTIC_LATENCY, random = Math.random }: { latency?: LatencyConfig; random?: () => number } = {}) {
    super();
    this.latency = latency;
    this.random = random;
  }

  add(definition: PeripheralDefinition): VirtualPeripheral {
    const peripheral = new VirtualPeripheral(this, definition);
    this.peripherals.push(peripheral);
    return peripheral;
  }

  onChooserChange(listener: () => void) {
    this.chooserListeners.add(listener);
    return () => { this.chooserListeners.delete(listener); };
  }

  private between([min, max]: [number, number]) {
    return min + this.random() * (max - min);
  }
  connectDelay() { return sleep(this.between(this.latency.connectMs)); }
  gattDelay() { return sleep(this.between(this.latency.gattMs)); }

  async getAvailability() { return !this.globallyDisabled; }

  async getDevices() { return [...this.granted]; }

  async requestDevice(options?: RequestDeviceOptions): Promise<SimDevice> {
    const failure = (message: string) => new TypeError(`Failed to execute 'requestDevice' on 'Bluetooth': ${message}`);
    const hasFilters = options?.filters !== undefined;
    if (!options || hasFilters === Boolean(options.acceptAllDevices)) throw failure("Either 'filters' should be present or 'acceptAllDevices' should be true, but not both.");
    if (hasFilters) {
      if (options.filters!.length === 0) throw failure("'filters' member must be non-empty to find any devices.");
      for (const filter of options.filters!) {
        if (filter.services === undefined && filter.name === undefined && filter.namePrefix === undefined && !(filter as Record<string, unknown>).manufacturerData && !(filter as Record<string, unknown>).serviceData) {
          throw failure('A filter must restrict the devices in some way.');
        }
        if (filter.services && filter.services.length === 0) throw failure("'services', if present, must contain at least one service.");
        if (filter.namePrefix === '') throw failure("'namePrefix', if present, must be non-empty.");
      }
    }
    const allowed = new Set<string>();
    for (const filter of options.filters ?? []) for (const service of filter.services ?? []) allowed.add(resolveServiceUuid(service));
    for (const service of options.optionalServices ?? []) allowed.add(resolveServiceUuid(service));
    if (this.globallyDisabled) throw new DOMException('Web Bluetooth API globally disabled.', 'NotFoundError');
    const activation = typeof navigator !== 'undefined' ? (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation : undefined;
    if (this.requireUserActivation && activation && !activation.isActive) {
      throw new DOMException('Must be handling a user gesture to show a permission request.', 'SecurityError');
    }

    const cancelled = () => new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
    const matches = () => this.peripherals.filter((peripheral) => peripheral.enabled && (options.acceptAllDevices || options.filters!.some((filter) => matchesFilter(peripheral, filter))));
    let chosen: VirtualPeripheral | null;
    if (this.chooserMode === 'ask') {
      chosen = await new Promise<VirtualPeripheral | null>((resolve) => {
        const found = matches();
        this.chooser = {
          id: (this.chooserCounter += 1),
          matches: found.map(({ id, name }) => ({ id, name })),
          choose: (deviceId) => {
            this.chooser = null;
            for (const listener of this.chooserListeners) listener();
            resolve(found.find((peripheral) => peripheral.id === deviceId) ?? null);
          },
        };
        for (const listener of this.chooserListeners) listener();
      });
    } else if (this.chooserMode === 'cancel') {
      await sleep(Math.min(this.latency.chooserMs, 200));
      chosen = null;
    } else {
      await sleep(this.latency.chooserMs);
      chosen = matches()[0] ?? null;
      // Chrome's chooser would sit empty until the rider gave up.
      if (!chosen) await sleep(Math.min(1500, this.latency.chooserMs * 4));
    }
    if (!chosen) throw cancelled();
    for (const uuid of allowed) chosen.device.allowedServices.add(uuid);
    this.granted.add(chosen.device);
    return chosen.device;
  }
}
