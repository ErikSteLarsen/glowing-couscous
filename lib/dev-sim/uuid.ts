/**
 * Web Bluetooth UUID resolution (`BluetoothUUID.getService` / `getCharacteristic`).
 * Numbers are 16-bit or 32-bit aliases of the Bluetooth base UUID; strings must be
 * lowercase canonical 128-bit UUIDs or a registered name, exactly like the real API.
 */

const BASE_SUFFIX = '-0000-1000-8000-00805f9b34fb';

const SERVICE_NAMES: Record<string, number> = {
  heart_rate: 0x180d,
  cycling_power: 0x1818,
  cycling_speed_and_cadence: 0x1816,
  battery_service: 0x180f,
  device_information: 0x180a,
};

const CHARACTERISTIC_NAMES: Record<string, number> = {
  heart_rate_measurement: 0x2a37,
  cycling_power_measurement: 0x2a63,
  cycling_power_feature: 0x2a65,
  csc_measurement: 0x2a5b,
  csc_feature: 0x2a5c,
  body_sensor_location: 0x2a38,
};

export function uuidFromAlias(alias: number): string {
  return `${alias.toString(16).padStart(8, '0')}${BASE_SUFFIX}`;
}

const CANONICAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function resolve(input: unknown, names: Record<string, number>, label: string): string {
  if (typeof input === 'number') {
    if (!Number.isInteger(input) || input < 0 || input > 0xffffffff) throw new TypeError(`Failed to execute '${label}' on 'BluetoothUUID': Invalid UUID alias.`);
    return uuidFromAlias(input);
  }
  if (typeof input !== 'string') throw new TypeError(`Failed to execute '${label}' on 'BluetoothUUID': Invalid UUID.`);
  if (CANONICAL.test(input)) return input;
  if (input in names) return uuidFromAlias(names[input]);
  throw new TypeError(`Failed to execute '${label}' on 'BluetoothUUID': Invalid ${label === 'getService' ? 'Service' : 'Characteristic'} name '${input}'. It must be a valid UUID alias (e.g. 0x1234), UUID (lowercase hex characters e.g. '00001234-0000-1000-8000-00805f9b34fb'), or recognized standard name from https://www.bluetooth.com/specifications/gatt/services.`);
}

export function resolveServiceUuid(input: unknown): string {
  return resolve(input, SERVICE_NAMES, 'getService');
}

export function resolveCharacteristicUuid(input: unknown): string {
  return resolve(input, CHARACTERISTIC_NAMES, 'getCharacteristic');
}
