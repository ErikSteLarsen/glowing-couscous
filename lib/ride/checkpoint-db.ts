const databaseName = 'tempo-ride-checkpoints';
const storeName = 'recordings';
export const receiptSuffix = '-saved';

async function transact<T>(
  mode: IDBTransactionMode,
  request: (store: IDBObjectStore) => () => T,
): Promise<T | undefined> {
  if (!window.indexedDB) return undefined;
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = window.indexedDB.open(databaseName, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(storeName);
    let blocked = false;
    open.onblocked = () => {
      blocked = true;
      reject(new Error('The ride checkpoint store is busy.'));
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      if (blocked) open.result.close();
      else resolve(open.result);
    };
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode, { durability: mode === 'readwrite' ? 'strict' : 'default' });
      transaction.onabort = () => reject(transaction.error ?? new Error('Ride checkpoint transaction aborted.'));
      const result = request(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(result());
    });
  } finally {
    db.close();
  }
}

export async function writeBrowserCheckpoint(key: string, json: string): Promise<boolean> {
  return (await transact('readwrite', (store) => {
    const write = store.put(json, key);
    return () => write.result;
  })) === key;
}

export async function readBrowserCheckpoints(prefix: string, key?: string): Promise<Array<{ key: IDBValidKey; json: unknown }>> {
  return (await transact('readonly', (store) => {
    const range = key === undefined ? IDBKeyRange.bound(prefix, `${prefix}\uffff`) : IDBKeyRange.bound(key, key + receiptSuffix);
    const keys = store.getAllKeys(range);
    const values = store.getAll(range);
    return () => keys.result.map((storedKey, index) => ({ key: storedKey, json: values.result[index] }));
  })) ?? [];
}

export async function deleteBrowserCheckpoint(key: string): Promise<void> {
  await transact('readwrite', (store) => {
    store.delete(key);
    return () => undefined;
  });
}
