import assert from 'node:assert/strict';
import test from 'node:test';
import { RideModel } from '../lib/dev-sim/model.ts';
import { INSTANT_LATENCY } from '../lib/dev-sim/virtual-gatt.ts';
import { SimWorld } from '../lib/dev-sim/world.ts';
import { cadenceFromCrank, parseCyclingPowerMeasurement, parseCscMeasurement } from '../lib/ride/ble-parsers.ts';
import { encodeCyclingPowerMeasurement, encodeCscMeasurement, ticks1024 } from '../lib/dev-sim/encoders.ts';
import { RideDeviceManager } from '../lib/ride/bluetooth.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(condition: () => boolean, ms = 4000, label = 'condition') {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await wait(20);
  }
}

// ── Model ────────────────────────────────────────────────────────────────────

function run(model: RideModel, seconds: number) {
  for (let t = 0; t < seconds; t += 0.1) model.step(0.1);
}

test('ERG power approaches the target with a first-order lag of about 1.5 s', () => {
  const model = new RideModel({ seed: 3 });
  model.mode = { kind: 'erg', watts: 200 };
  run(model, 1.5);
  // One time constant: 63 % of the way, give or take the cadence drift.
  assert.ok(model.deliveredPowerWatts > 110 && model.deliveredPowerWatts < 145, String(model.deliveredPowerWatts));
  run(model, 15);
  assert.ok(Math.abs(model.deliveredPowerWatts - 200) < 2, String(model.deliveredPowerWatts));
});

test('ERG cannot hold the target below 40 rpm', () => {
  const model = new RideModel({ seed: 3, rider: { targetCadenceRpm: 20 } });
  model.mode = { kind: 'erg', watts: 200 };
  run(model, 20);
  assert.ok(model.deliveredPowerWatts < 120, String(model.deliveredPowerWatts));
});

test('resistance level 10.0 at 90 rpm gives about 200 W', () => {
  const model = new RideModel({ seed: 5 });
  model.mode = { kind: 'resistance', level: 100 };
  run(model, 20);
  assert.ok(Math.abs(model.deliveredPowerWatts - 200) < 14, String(model.deliveredPowerWatts));
});

test('stopping pedalling drops cadence and power to zero within a few seconds', () => {
  const model = new RideModel({ seed: 1 });
  run(model, 5);
  assert.ok(model.powerWatts > 50);
  model.stopPedalling();
  run(model, 3);
  assert.equal(model.cadenceRpm, 0);
  assert.equal(model.deliveredPowerWatts, 0);
});

test('heart rate rises toward the load and stays below the maximum', () => {
  const model = new RideModel({ seed: 1, rider: { effortWatts: 250, ftpWatts: 250 } });
  run(model, 5);
  const early = model.heartRateBpm;
  run(model, 120);
  assert.ok(model.heartRateBpm > early + 40, `${early} -> ${model.heartRateBpm}`);
  assert.ok(model.heartRateBpm <= 185 + 1);
});

test('speed settles to a plausible value for 200 W on the flat and slows on a climb', () => {
  const flat = new RideModel({ seed: 1, rider: { effortWatts: 200 } });
  run(flat, 90);
  assert.ok(flat.speedKmh > 28 && flat.speedKmh < 36, String(flat.speedKmh));
  const climb = new RideModel({ seed: 1, rider: { effortWatts: 200 } });
  climb.mode = { kind: 'sim', windMps: 0, gradePercent: 8, crr: 0.004, cwKgPerM: 0.51 };
  run(climb, 90);
  assert.ok(climb.speedKmh < 14 && climb.speedKmh > 6, String(climb.speedKmh));
});

test('the same seed gives the same ride', () => {
  const a = new RideModel({ seed: 42 });
  const b = new RideModel({ seed: 42 });
  run(a, 30);
  run(b, 30);
  assert.equal(a.powerWatts, b.powerWatts);
  assert.equal(a.cadenceRpm, b.cadenceRpm);
  assert.equal(a.crank.revolutions, b.crank.revolutions);
});

test('crank counters only move on whole revolutions and wrap at 16 bits, which the app reads as steady cadence', () => {
  const model = new RideModel({ seed: 9, initialCrankRevolutions: 65520, rider: { targetCadenceRpm: 90 } });
  let previous: { revolutions: number; eventTime1024: number } | null = null;
  const readings: number[] = [];
  let lastWholeRevolutions = model.crank.revolutions;
  for (let second = 0; second < 40; second += 1) {
    run(model, 1);
    const crank = parseCyclingPowerMeasurement(encodeCyclingPowerMeasurement({
      powerWatts: model.powerWatts, crank: { revolutions: model.crank.revolutions, eventTime1024: ticks1024(model.crank.eventTimeSec) },
    })).crank!;
    assert.ok(Number.isInteger(model.crank.revolutions) && model.crank.revolutions >= lastWholeRevolutions);
    lastWholeRevolutions = model.crank.revolutions;
    const rpm = previous ? cadenceFromCrank(previous, crank) : null;
    if (rpm !== null) readings.push(rpm);
    previous = crank;
  }
  assert.ok(model.crank.revolutions > 65536, 'crossed the wrap');
  assert.ok(readings.length > 30);
  for (const rpm of readings) assert.ok(rpm > 80 && rpm < 100, String(rpm));
});

test('with no cadence the crank values repeat', () => {
  const model = new RideModel({ seed: 9, rider: { targetCadenceRpm: 0 } });
  run(model, 3);
  const first = model.crank;
  run(model, 3);
  assert.deepEqual(model.crank, first);
});

test('CSC wheel and crank from the model round-trip through the app parser', () => {
  const model = new RideModel({ seed: 2, rider: { effortWatts: 200 } });
  run(model, 30);
  const bytes = encodeCscMeasurement({
    wheel: { revolutions: model.wheel.revolutions, eventTime: ticks1024(model.wheel.eventTimeSec) },
    crank: { revolutions: model.crank.revolutions, eventTime1024: ticks1024(model.crank.eventTimeSec) },
  });
  const parsed = parseCscMeasurement(bytes);
  assert.equal(parsed.wheel?.revolutions, model.wheel.revolutions);
  assert.equal(parsed.crank?.revolutions, model.crank.revolutions & 0xffff);
});

// ── RideDeviceManager against the virtual Bluetooth stack ────────────────────

function install(world: SimWorld) {
  Object.defineProperty(globalThis.navigator, 'bluetooth', { value: world.bluetooth, configurable: true });
}

test('RideDeviceManager pairs the simulated trainer, takes control, follows ERG, rides resistance and survives a dropped link', async (t) => {
  const world = new SimWorld({ seed: 11, latency: INSTANT_LATENCY, requireUserActivation: false, config: { reconnectAfterSec: 0.2 } });
  install(world);
  const manager = new RideDeviceManager();
  t.after(() => { manager.dispose(); world.dispose(); });

  await manager.connect('trainer');
  await until(() => manager.getSnapshot().trainer.status === 'connected', 3000, 'trainer connected');
  assert.equal(manager.getSnapshot().trainer.name, 'SIM KICKR 5A1F');
  assert.equal(manager.getSnapshot().trainer.protocol, 'ftms');
  await until(() => manager.getSnapshot().ergAvailable, 3000, 'control point ready');

  manager.setCommand({ mode: 'erg', watts: 180 });
  await until(() => world.state().targetPowerWatts === 180, 3000, 'target power applied');
  const requests = world.log().filter((entry) => entry.kind === 'request').map((entry) => entry.hex);
  assert.deepEqual(requests, ['00', '07', '05 b4 00']);
  assert.ok(world.log().filter((entry) => entry.kind === 'response').every((entry) => entry.result === 'Success'));

  await until(() => (manager.getReading().powerWatts ?? 0) > 60, 6000, 'power in the reading');
  const reading = manager.getReading();
  assert.ok((reading.cadenceRpm ?? 0) > 80 && (reading.cadenceRpm ?? 0) < 100, JSON.stringify(reading));
  await until(() => (manager.getReading().speedMetersPerSecond ?? 0) > 2, 8000, 'speed builds up');

  manager.setCommand({ mode: 'erg', watts: 220 });
  await until(() => world.state().targetPowerWatts === 220, 3000, 'second target');

  // Resistance: the app reads 0x2AD6 and sends a UINT8 inside it.
  manager.setCommand({ mode: 'resistance' });
  await until(() => world.state().mode === 'resistance', 3000, 'resistance mode');
  assert.equal(world.state().resistanceLevel, 5);

  // Dropped link: the app reconnects, requests control again and replays the target.
  manager.setCommand({ mode: 'erg', watts: 200 });
  await until(() => world.state().targetPowerWatts === 200, 3000, 'target before drop');
  world.clearLog();
  world.fault('disconnect', { device: 'trainer', reconnectAfterSec: 0.2 });
  await until(() => manager.getSnapshot().trainer.status === 'reconnecting', 2000, 'reconnecting');
  await until(() => manager.getSnapshot().trainer.status === 'connected' && world.state().targetPowerWatts === 200, 8000, 'recovered');
  assert.equal(world.log().filter((entry) => entry.kind === 'request')[0].hex, '00');
});

test('a trainer that rejects Request Control leaves the app without ERG and the ride continues', async (t) => {
  const world = new SimWorld({ seed: 12, latency: INSTANT_LATENCY, requireUserActivation: false });
  install(world);
  const manager = new RideDeviceManager();
  t.after(() => { manager.dispose(); world.dispose(); });
  world.fault('rejectControl');
  await manager.connect('trainer');
  await until(() => manager.getSnapshot().trainer.status === 'connected', 3000, 'connected');
  manager.setCommand({ mode: 'erg', watts: 150 });
  await until(() => world.log().filter((entry) => entry.kind === 'response').length >= 1, 3000, 'first response');
  assert.equal(world.log().find((entry) => entry.kind === 'response')?.result, 'Control Not Permitted');
  assert.equal(world.state().targetPowerWatts, null);
  await until(() => (manager.getReading().powerWatts ?? -1) >= 0, 4000, 'free-ride power still reads');
});

test('heart-rate strap and cadence sensor feed the reading; the power-only variant is read through Cycling Power', async (t) => {
  const world = new SimWorld({ seed: 13, latency: INSTANT_LATENCY, requireUserActivation: false, config: { trainerVariant: 'power-meter' } });
  install(world);
  const manager = new RideDeviceManager();
  t.after(() => { manager.dispose(); world.dispose(); });
  await manager.connect('trainer');
  await until(() => manager.getSnapshot().trainer.status === 'connected', 3000, 'meter');
  assert.equal(manager.getSnapshot().trainer.name, 'SIM Power Meter');
  assert.equal(manager.getSnapshot().trainer.protocol, 'cycling-power');
  assert.equal(manager.getSnapshot().ergAvailable, false);
  await manager.connect('heartRate');
  await manager.connect('cadence');
  await until(() => manager.getSnapshot().heartRate.status === 'connected' && manager.getSnapshot().cadence.status === 'connected', 3000, 'sensors');
  await until(() => {
    const r = manager.getReading();
    return r.powerWatts !== null && r.heartRateBpm !== null && r.cadenceRpm !== null;
  }, 6000, 'all three values');
  const r = manager.getReading();
  assert.ok((r.heartRateBpm ?? 0) >= 50 && (r.heartRateBpm ?? 0) < 120, JSON.stringify(r));
  assert.deepEqual(manager.getReading(Date.now() + 3001), {
    powerWatts: null, heartRateBpm: null, cadenceRpm: null, speedMetersPerSecond: null,
  });

  world.fault('disconnect', { device: 'hrm', reconnectAfterSec: 0.2 });
  await until(() => manager.getSnapshot().heartRate.status === 'reconnecting', 2000, 'strap disconnected');
  const duringDrop = manager.getReading();
  assert.equal(duringDrop.heartRateBpm, null);
  assert.notEqual(duringDrop.powerWatts, null);
  assert.notEqual(duringDrop.cadenceRpm, null);
  await until(() => manager.getSnapshot().heartRate.status === 'connected' && manager.getReading().heartRateBpm !== null, 8000, 'fresh strap reading');
});

test('Web Bluetooth rules: filters, optionalServices, cancelled chooser and the disabled adapter', async (t) => {
  const world = new SimWorld({ latency: INSTANT_LATENCY, requireUserActivation: false });
  t.after(() => world.dispose());
  const bt = world.bluetooth;
  await assert.rejects(bt.requestDevice({}), TypeError);
  await assert.rejects(bt.requestDevice({ filters: [] }), TypeError);
  await assert.rejects(bt.requestDevice({ filters: [{ services: [0x1826] }], acceptAllDevices: true }), TypeError);

  const hrm = await bt.requestDevice({ filters: [{ services: [0x180d] }] });
  assert.equal(hrm.name, 'SIM HRM 2F');
  const server = await hrm.gatt.connect();
  assert.equal(hrm.gatt.connected, true);
  // 0x1826 was never requested: SecurityError even though it is a valid service.
  await assert.rejects(server.getPrimaryService(0x1826), { name: 'SecurityError' });
  const service = await server.getPrimaryService(0x180d);
  await assert.rejects(service.getCharacteristic(0x2a63), { name: 'NotFoundError' });
  const measurement = await service.getCharacteristic(0x2a37);
  await assert.rejects(measurement.writeValue(new Uint8Array(1)), { name: 'NotSupportedError' });
  await assert.rejects(measurement.readValue(), { name: 'NotSupportedError' });

  const trainer = await bt.requestDevice({ filters: [{ namePrefix: 'SIM KICKR' }], optionalServices: [0x1826] });
  const trainerServer = await trainer.gatt.connect();
  await assert.rejects(trainerServer.getPrimaryService(0x180d), { name: 'SecurityError' });
  await assert.rejects(trainerServer.getPrimaryService(0x1818), { name: 'SecurityError' });
  await trainerServer.getPrimaryService(0x1826);

  await assert.rejects(bt.requestDevice({ filters: [{ name: 'Nothing like this' }] }), { name: 'NotFoundError' });
  bt.chooserMode = 'cancel';
  await assert.rejects(bt.requestDevice({ acceptAllDevices: true }), { name: 'NotFoundError', message: /User cancelled/ });
  bt.chooserMode = 'auto';
  bt.globallyDisabled = true;
  assert.equal(await bt.getAvailability(), false);
  await assert.rejects(bt.requestDevice({ acceptAllDevices: true }), { name: 'NotFoundError', message: /globally disabled/ });
});

test('a dropped device fires gattserverdisconnected and refuses GATT until it returns', async (t) => {
  const world = new SimWorld({ latency: INSTANT_LATENCY, requireUserActivation: false });
  t.after(() => world.dispose());
  const device = await world.bluetooth.requestDevice({ filters: [{ services: [0x180d] }] });
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(0x180d);
  const characteristic = await service.getCharacteristic(0x2a37);
  let events = 0;
  device.addEventListener('gattserverdisconnected', () => { events += 1; });
  await characteristic.startNotifications();
  const values: number[] = [];
  characteristic.addEventListener('characteristicvaluechanged', (event) => {
    assert.equal(event.target, characteristic);
    values.push(characteristic.value!.getUint8(1));
  });
  world.fault('disconnect', { device: 'hrm', reconnectAfterSec: 0.3 });
  assert.equal(events, 1);
  assert.equal(device.gatt.connected, false);
  await assert.rejects(characteristic.startNotifications(), { name: 'NetworkError' });
  await assert.rejects(device.gatt.connect(), { name: 'NetworkError' });
  await wait(350);
  await device.gatt.connect();
  assert.equal(device.gatt.connected, true);
  // The old characteristic belongs to the dead session.
  await assert.rejects(characteristic.readValue(), { name: 'NotSupportedError' });
  await assert.rejects(characteristic.startNotifications(), { name: 'InvalidStateError' });
});
