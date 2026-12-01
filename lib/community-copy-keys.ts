/**
 * One request key per "Save a copy" intent: a retry or double submit of the same
 * item reuses the key, so the server returns the first copy. After a copy succeeds
 * the next save of that item is a deliberate new copy and gets a new key.
 */
export function createCopyRequestKeys(newKey: () => string = () => crypto.randomUUID()) {
  const keys = new Map<number, string>();
  return {
    keyFor(id: number) {
      const key = keys.get(id) ?? newKey();
      keys.set(id, key);
      return key;
    },
    copied(id: number) {
      keys.delete(id);
    },
  };
}
