import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { resetBluetoothSupportCache } from '../ride/bluetooth-support.ts';
import { SimPanel } from './panel.tsx';
import { SimWorld, type DeviceKey } from './world.ts';

/**
 * Development-only device simulator. Everything here is reached through a dynamic import behind a
 * `NODE_ENV !== 'production'` check in components/DevSimGate.tsx, so it never reaches a production bundle.
 */

const STORAGE_KEY = 'tempo-dev-sim';

type Scope = typeof globalThis & { __tempoSimWorld?: SimWorld; __tempoSim?: unknown };

/** `?sim=1` and `?sim=0` win and are remembered; then localStorage; then the dev-server env variable. */
export function simulatorWanted(search: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null, env: string | undefined): boolean {
  const param = new URLSearchParams(search).get('sim');
  if (param === '1' || param === '0') {
    try { storage?.setItem(STORAGE_KEY, param); } catch { /* A blocked storage only loses the memory. */ }
    return param === '1';
  }
  let stored: string | null = null;
  try { stored = storage?.getItem(STORAGE_KEY) ?? null; } catch { /* Treat as unset. */ }
  if (stored === '1') return true;
  if (stored === '0') return false;
  return env === '1';
}

function publicApi(world: SimWorld) {
  return {
    get devices() {
      const { kickr, powerMeter, hrm, cadence } = world.peripherals;
      return [kickr, powerMeter, hrm, cadence].map((peripheral) => ({ id: peripheral.id, name: peripheral.name, enabled: peripheral.enabled, connected: peripheral.connected }));
    },
    setCadence: (rpm: number) => world.setCadence(rpm),
    setEffort: (watts: number) => world.setEffort(watts),
    setFtp: (watts: number) => world.setFtp(watts),
    stopPedalling: (stop = true) => { world.model.stopPedalling(stop); world.changed(); },
    sprint: (seconds = 10) => { world.model.sprint(seconds); world.changed(); },
    fault: (name: string, options?: { device?: DeviceKey | 'all'; on?: boolean; count?: number; rate?: number; reconnectAfterSec?: number | null }) => world.fault(name, options),
    log: () => world.log(),
    clearLog: () => world.clearLog(),
    state: () => world.state(),
    reset: () => world.reset(),
    /** Change a device toggle or chooser behaviour from a script. */
    configure(patch: Partial<SimWorld['config']> & { chooser?: 'auto' | 'ask' | 'cancel'; bluetoothDisabled?: boolean }) {
      const { chooser, bluetoothDisabled, ...config } = patch;
      Object.assign(world.config, config);
      if (chooser) world.bluetooth.chooserMode = chooser;
      if (bluetoothDisabled !== undefined) world.bluetooth.globallyDisabled = bluetoothDisabled;
      world.applyConfig();
    },
  };
}

/** Installs the virtual Bluetooth stack and panel. Resolves true when it is active (newly or already). */
export async function installDevSim(): Promise<{ active: boolean; fresh: boolean }> {
  if (typeof window === 'undefined') return { active: false, fresh: false };
  let storage: Storage | null = null;
  try { storage = window.localStorage; } catch { /* Blocked storage. */ }
  if (!simulatorWanted(window.location.search, storage, process.env.NEXT_PUBLIC_TEMPO_DEVICE_SIM)) return { active: false, fresh: false };

  const scope = globalThis as Scope;
  if (scope.__tempoSimWorld) return { active: true, fresh: false };
  const world = new SimWorld();
  scope.__tempoSimWorld = world;
  // An own property wins over the prototype getter in Chrome, and adds the API where Safari and Firefox have none.
  Object.defineProperty(navigator, 'bluetooth', { value: world.bluetooth, configurable: true, enumerable: true });
  resetBluetoothSupportCache();
  scope.__tempoSim = publicApi(world);

  const host = document.createElement('div');
  host.id = 'tempo-dev-sim-root';
  document.body.appendChild(host);
  createRoot(host).render(createElement(SimPanel, { world }));
  return { active: true, fresh: true };
}
