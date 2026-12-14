'use client';

import { useSyncExternalStore } from 'react';
import { currentBluetoothBlocker, type BluetoothBlocker } from './bluetooth-support.ts';

const subscribeNever = () => () => {};

/** Why this browser can't pair a trainer, or null when it can. `serverBlocker` is the server's guess from the user agent. */
export function useBluetoothBlocker(serverBlocker: BluetoothBlocker | null = null): BluetoothBlocker | null {
  return useSyncExternalStore(subscribeNever, currentBluetoothBlocker, () => serverBlocker);
}
