/** One save attempt may take this long, response body included, before it counts as failed and can be retried. */
export const SAVE_ATTEMPT_TIMEOUT_MS = 30_000;

export type RideImportAttempt =
  | { kind: 'response'; response: Response; payload: unknown }
  | { kind: 'unreachable' | 'timeout' | 'aborted' };

/**
 * POSTs a ride import and reads its JSON answer, giving up after `timeoutMs` so a stalled connection never leaves the
 * save waiting. A timed-out upload may still have been stored; the import fingerprint makes a retry safe.
 */
export async function postRideImport(
  body: string,
  { signal, timeoutMs = SAVE_ATTEMPT_TIMEOUT_MS, fetcher = fetch }: { signal?: AbortSignal; timeoutMs?: number; fetcher?: typeof fetch } = {},
): Promise<RideImportAttempt> {
  if (signal?.aborted) return { kind: 'aborted' };
  const attempt = new AbortController();
  let timedOut = false;
  const stopped = new Promise<never>((_, reject) => {
    attempt.signal.addEventListener('abort', () => reject(attempt.signal.reason), { once: true });
  });
  stopped.catch(() => undefined);
  const timer = setTimeout(() => {
    timedOut = true;
    attempt.abort(new DOMException('The save took too long.', 'TimeoutError'));
  }, timeoutMs);
  const abort = () => attempt.abort(signal?.reason);
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await Promise.race([
      fetcher('/api/activity-imports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: attempt.signal }),
      stopped,
    ]);
    const payload: unknown = await Promise.race([response.json().catch(() => null), stopped]);
    return { kind: 'response', response, payload };
  } catch {
    return { kind: signal?.aborted ? 'aborted' : timedOut ? 'timeout' : 'unreachable' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/** Waits for `promise`, or settles with `fallback` after `ms`, so local storage that never answers cannot stall a save. */
export function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
