'use client';

import { useSyncExternalStore } from 'react';

import { pairedTrainerKey } from './paired-trainer-key.ts';

type PairedTrainer = { name: string; id: string; pairedAt: number };

let lastSerialized: string | null = null;
let snapshot: PairedTrainer | null = null;
let sessionOnly = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === pairedTrainerKey || event.key === null) {
      sessionOnly = false;
      listener();
    }
  }
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function readPairedTrainer(): PairedTrainer | null {
  if (sessionOnly) return snapshot;
  let serialized: string | null;
  try { serialized = window.localStorage.getItem(pairedTrainerKey); }
  catch { return snapshot; }
  if (serialized === lastSerialized) return snapshot;
  lastSerialized = serialized;
  snapshot = null;
  if (!serialized) return null;
  try {
    const record: unknown = JSON.parse(serialized);
    if (!record || typeof record !== 'object') return null;
    const { name, id, pairedAt } = record as Partial<PairedTrainer>;
    if (typeof name === 'string' && name && typeof id === 'string' && id
      && typeof pairedAt === 'number' && Number.isFinite(pairedAt) && pairedAt > 0) {
      snapshot = { name, id, pairedAt };
    }
  } catch { /* A corrupt record reads as unpaired. */ }
  return snapshot;
}

export function rememberPairedTrainer(device: { id: string; name?: string | null }) {
  if (typeof window === 'undefined' || !device.id) return;
  const record = { name: device.name?.trim() || 'Smart trainer', id: device.id, pairedAt: Date.now() };
  const serialized = JSON.stringify(record);
  try {
    window.localStorage.setItem(pairedTrainerKey, serialized);
    sessionOnly = false;
  } catch { sessionOnly = true; }
  lastSerialized = serialized;
  snapshot = record;
  for (const listener of listeners) listener();
}

export function usePairedTrainer() {
  return useSyncExternalStore(subscribe, readPairedTrainer, () => undefined);
}
