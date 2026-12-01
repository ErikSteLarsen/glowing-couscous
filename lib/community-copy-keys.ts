/** Where pending keys live, so a reload or another page retries with the same key. */
export type CopyKeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStore(): CopyKeyStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * One request key per "Save a copy" intent for a shared plan or workout. A retry, double
 * submit, reload or second entry point reuses the pending key, so the server returns the
 * first copy. Only a response that confirms the copy clears it; the next save is then a
 * deliberate new copy with a new key.
 */
export function createCopyRequestKeys(kind: 'plan' | 'workout', { newKey = () => crypto.randomUUID(), store = browserStore() }: { newKey?: () => string; store?: CopyKeyStore | null } = {}) {
  const memory = new Map<number, string>();
  const storageKey = (id: number) => `tempo-community-copy:${kind}:${id}`;
  const read = (id: number) => {
    try { return store?.getItem(storageKey(id)) ?? memory.get(id) ?? null; } catch { return memory.get(id) ?? null; }
  };
  return {
    keyFor(id: number) {
      const key = read(id) ?? newKey();
      memory.set(id, key);
      try { store?.setItem(storageKey(id), key); } catch { /* memory keeps it for this page */ }
      return key;
    },
    /** Clears the key the server confirmed; a different pending key stays. */
    copied(id: number, key: string) {
      if (memory.get(id) === key) memory.delete(id);
      try { if (store?.getItem(storageKey(id)) === key) store.removeItem(storageKey(id)); } catch { /* nothing stored */ }
    },
  };
}
