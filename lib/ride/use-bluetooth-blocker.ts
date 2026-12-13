'use client';

import { useSyncExternalStore } from 'react';
import { currentBluetoothBlocker, type BluetoothBlocker } from './bluetooth-support.ts';

const subscribeNever = () => () => {};

/** Why this browser can't pair a trainer, null when it can, or undefined until the page has hydrated. */
export function useBluetoothBlocker(): BluetoothBlocker | null | undefined {
  return useSyncExternalStore(subscribeNever, currentBluetoothBlocker, () => undefined);
}
