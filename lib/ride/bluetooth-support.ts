/** What the page can see about the browser when deciding why Bluetooth is missing. */
export type BluetoothEnvironment = {
  userAgent: string;
  secure: boolean;
  /** `navigator.bluetooth.requestDevice` exists. */
  hasApi: boolean;
  /** `navigator.brave` exists; Brave hides itself from the user agent. */
  brave: boolean;
  /** iPadOS reports a Mac user agent; touch points tell them apart. */
  maxTouchPoints: number;
  /** `navigator.userAgentData.brands`. Only Google Chrome names itself; Chromium, Vivaldi and others look alike. */
  brands: string[];
};

/** One short reason and, when there is one, the fix. A flag is shown as copyable text: pages can't link to browser settings. */
export type BluetoothBlocker = {
  reason: string;
  fix: string | null;
  flags: string[];
  /** No browser on this device can pair (iPhone, iPad), so pairing has to happen on another one. */
  otherDevice?: true;
};

const APP_FIX = 'Use Chrome or Edge, or the desktop app.';
const IOS_USER_AGENT = /iPhone|iPad|iPod/;
const IOS_BLOCKER: BluetoothBlocker = { reason: 'Browsers on iPhone and iPad can’t use Bluetooth.', fix: 'Open TempoBuilder in the Bluefy app, or ride on a computer.', flags: [], otherDevice: true };

/**
 * What the server can tell from the user agent alone, so an iPhone's first render already says to pair
 * on a computer. iPads that report a Mac user agent are only found in the browser.
 */
export function serverBluetoothBlocker(userAgent: string | null): BluetoothBlocker | null {
  return userAgent && IOS_USER_AGENT.test(userAgent) ? IOS_BLOCKER : null;
}

/** The browser's name with its verb, and the scheme of its settings pages. Chromium-based browsers also open `chrome://`. */
function linuxBrowser(userAgent: string, brands: string[]): { name: string; scheme: string } {
  if (/Edg\//.test(userAgent)) return { name: 'Edge turns', scheme: 'edge' };
  if (/OPR\//.test(userAgent)) return { name: 'Opera turns', scheme: 'opera' };
  if (brands.includes('Google Chrome')) return { name: 'Chrome turns', scheme: 'chrome' };
  return { name: 'Chromium browsers turn', scheme: 'chrome' };
}

/** Brave turns Web Bluetooth off with its own setting; on Linux Chromium's flag is needed too. */
function braveSettings(userAgent: string): { step: string; flags: string[] } {
  const linux = /Linux/.test(userAgent) && !/Android/.test(userAgent);
  return linux
    ? { step: 'enable both settings below', flags: ['brave://flags/#brave-web-bluetooth-api', 'brave://flags/#enable-web-bluetooth'] }
    : { step: 'enable this setting', flags: ['brave://flags/#brave-web-bluetooth-api'] };
}

function braveBlocker(userAgent: string): BluetoothBlocker {
  const { step, flags } = braveSettings(userAgent);
  return { reason: 'Bluetooth is turned off in Brave.', fix: `To use it, ${step}, then relaunch Brave.`, flags };
}

/**
 * Why this browser can't connect to a trainer, or null when it can try. Checked in order:
 * the page, the platform (iOS), then the browser.
 */
export function diagnoseBluetooth({ userAgent, secure, hasApi, brave, maxTouchPoints, brands }: BluetoothEnvironment): BluetoothBlocker | null {
  if (!secure) return { reason: 'Bluetooth only works on a secure page.', fix: 'Open TempoBuilder with https://.', flags: [] };
  if (hasApi) return null;

  const ios = IOS_USER_AGENT.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (ios) return IOS_BLOCKER;

  const android = /Android/.test(userAgent);
  if (brave) return braveBlocker(userAgent);
  if (/Firefox\//.test(userAgent)) return { reason: 'Firefox doesn’t support Bluetooth.', fix: android ? 'Use Chrome.' : APP_FIX, flags: [] };
  if (android) return { reason: 'This browser can’t use Bluetooth.', fix: 'Use Chrome.', flags: [] };

  const chromium = /Chrome\/|Chromium\//.test(userAgent);
  if (/Linux/.test(userAgent) && chromium) {
    const { name, scheme } = linuxBrowser(userAgent, brands);
    return {
      reason: `${name} Bluetooth off on Linux.`,
      fix: 'Enable this setting and relaunch, or use the desktop app.',
      flags: [`${scheme}://flags/#enable-web-bluetooth`],
    };
  }
  if (/Safari\//.test(userAgent) && !chromium && /Macintosh/.test(userAgent)) return { reason: 'Safari doesn’t support Bluetooth.', fix: APP_FIX, flags: [] };

  return { reason: 'Bluetooth can’t work in this browser.', fix: null, flags: [] };
}

/** A browser that refuses Bluetooth only once asked: Brave's own setting, or a browser policy. */
export function blockedBluetooth(brave: boolean, userAgent: string): BluetoothBlocker {
  return brave ? braveBlocker(userAgent) : { reason: 'Bluetooth is blocked in this browser.', fix: 'Check its Bluetooth site settings or policy.', flags: [] };
}

/** Brave can offer the API while its setting is off, which only shows once Connect is tried. */
export function bluetoothCaution({ brave, hasApi, userAgent }: BluetoothEnvironment): BluetoothBlocker | null {
  if (!brave || !hasApi) return null;
  const { step, flags } = braveSettings(userAgent);
  return { reason: 'Brave may have Bluetooth turned off.', fix: `If Connect does nothing, ${step}, then relaunch Brave.`, flags };
}

/** Reads the current browser. Client only. */
function currentBluetoothEnvironment(): BluetoothEnvironment {
  return {
    userAgent: navigator.userAgent,
    secure: window.isSecureContext,
    hasApi: typeof navigator.bluetooth?.requestDevice === 'function',
    brave: 'brave' in navigator,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    brands: (navigator as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands?.map(({ brand }) => brand) ?? [],
  };
}

let current: { blocker: BluetoothBlocker | null; caution: BluetoothBlocker | null } | undefined;

function currentSupport(): { blocker: BluetoothBlocker | null; caution: BluetoothBlocker | null } {
  if (!current) {
    const environment = currentBluetoothEnvironment();
    current = { blocker: diagnoseBluetooth(environment), caution: bluetoothCaution(environment) };
  }
  return current;
}

/** Forgets the cached browser check. The development device simulator calls it once it has installed Web Bluetooth. */
export function resetBluetoothSupportCache() {
  current = undefined;
}

/** This browser's blocker, worked out once so `useSyncExternalStore` sees a stable value. Client only. */
export function currentBluetoothBlocker(): BluetoothBlocker | null {
  return currentSupport().blocker;
}

/** A warning for a browser that may still refuse once asked. Client only. */
export function currentBluetoothCaution(): BluetoothBlocker | null {
  return currentSupport().caution;
}
