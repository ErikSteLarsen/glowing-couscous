export const STORAGE_KEY = 'tempo-dev-sim';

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

