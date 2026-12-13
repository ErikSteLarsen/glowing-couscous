import assert from 'node:assert/strict';
import test from 'node:test';
import { isGlobalBlock } from '../lib/ride/bluetooth.ts';
import { blockedBluetooth, bluetoothCaution, diagnoseBluetooth, serverBluetoothBlocker, type BluetoothEnvironment } from '../lib/ride/bluetooth-support.ts';

const UA = {
  linuxChrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
  linuxEdge: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36 Edg/156.0.0.0',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  androidFirefox: 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/156.0 Mobile/15E148 Safari/604.1',
};

function env(userAgent: string, patch: Partial<BluetoothEnvironment> = {}): BluetoothEnvironment {
  return { userAgent, secure: true, hasApi: false, brave: false, maxTouchPoints: 0, brands: [], ...patch };
}

test('a browser with Web Bluetooth on a secure page has no blocker', () => {
  assert.equal(diagnoseBluetooth(env(UA.macChrome, { hasApi: true })), null);
  assert.equal(diagnoseBluetooth(env(UA.linuxChrome, { hasApi: true })), null);
});

test('each known case names the reason and the fix', () => {
  const linux = diagnoseBluetooth(env(UA.linuxChrome, { brands: ['Google Chrome', 'Chromium'] }))!;
  assert.equal(linux.reason, 'Chrome turns Bluetooth off on Linux.');
  // Chromium and Vivaldi send the same user agent without a Google Chrome brand.
  assert.equal(diagnoseBluetooth(env(UA.linuxChrome, { brands: ['Chromium'] }))!.reason, 'Chromium browsers turn Bluetooth off on Linux.');
  assert.deepEqual(linux.flags, ['chrome://flags/#enable-web-bluetooth']);
  assert.deepEqual(diagnoseBluetooth(env(UA.linuxEdge))!.flags, ['edge://flags/#enable-web-bluetooth']);

  assert.match(diagnoseBluetooth(env(UA.linuxChrome, { secure: false, hasApi: true }))!.reason, /secure page/);
  assert.match(diagnoseBluetooth(env(UA.winFirefox))!.fix!, /Chrome or Edge, or the desktop app/);
  assert.equal(diagnoseBluetooth(env(UA.androidFirefox))!.fix, 'Use Chrome.');
  assert.match(diagnoseBluetooth(env(UA.macSafari))!.reason, /Safari/);
  assert.match(diagnoseBluetooth(env(UA.iphoneChrome))!.reason, /iPhone and iPad/);
  // iPadOS asks for desktop sites with a Mac user agent.
  assert.match(diagnoseBluetooth(env(UA.macSafari, { maxTouchPoints: 5 }))!.reason, /iPhone and iPad/);
});

test('only iPhone and iPad must pair on another device, and the server spots iPhones from the user agent', () => {
  assert.equal(diagnoseBluetooth(env(UA.iphoneChrome))!.otherDevice, true);
  assert.equal(diagnoseBluetooth(env(UA.macSafari, { maxTouchPoints: 5 }))!.otherDevice, true);
  // Fixable on this device: another browser, a setting, or https.
  for (const blocker of [
    diagnoseBluetooth(env(UA.macSafari)), diagnoseBluetooth(env(UA.winFirefox)), diagnoseBluetooth(env(UA.androidFirefox)),
    diagnoseBluetooth(env(UA.linuxChrome)), diagnoseBluetooth(env(UA.macChrome, { brave: true })),
    diagnoseBluetooth(env(UA.macChrome, { secure: false, hasApi: true })),
  ]) assert.equal(blocker!.otherDevice, undefined, blocker!.reason);

  assert.deepEqual(serverBluetoothBlocker(UA.iphoneChrome), diagnoseBluetooth(env(UA.iphoneChrome)));
  for (const userAgent of [UA.macSafari, UA.winFirefox, UA.macChrome, null]) assert.equal(serverBluetoothBlocker(userAgent), null);
});

test('Brave needs its own setting, and Chromium’s flag too on Linux', () => {
  assert.deepEqual(diagnoseBluetooth(env(UA.macChrome, { brave: true }))!.flags, ['brave://flags/#brave-web-bluetooth-api']);
  assert.deepEqual(diagnoseBluetooth(env(UA.linuxChrome, { brave: true }))!.flags, ['brave://flags/#brave-web-bluetooth-api', 'brave://flags/#enable-web-bluetooth']);
});

test('an unrecognized browser is told Bluetooth can’t work, with no fix', () => {
  assert.deepEqual(diagnoseBluetooth(env('SomeBrowser/1.0 (Windows NT 10.0)')), { reason: 'Bluetooth can’t work in this browser.', fix: null, flags: [] });
});

test('a browser-wide block is told apart from a cancelled chooser and named only for Brave', () => {
  assert.equal(isGlobalBlock(new DOMException('Web Bluetooth API globally disabled.', 'NotFoundError')), true);
  assert.equal(isGlobalBlock(new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError')), false);
  assert.match(blockedBluetooth(true, UA.macChrome).reason, /Brave/);
  assert.equal(blockedBluetooth(false, UA.macChrome).flags.length, 0);
});

test('Brave with the API present gets a caution, not a blocker', () => {
  const brave = env(UA.macChrome, { brave: true, hasApi: true });
  assert.equal(diagnoseBluetooth(brave), null);
  assert.match(bluetoothCaution(brave)!.fix!, /^If Connect does nothing, enable this setting/);
  assert.equal(bluetoothCaution(env(UA.macChrome, { hasApi: true })), null);
});
