import { RIDE_DRAFT_ACCOUNT_HEADER } from './ride-draft.ts';
import { isRecordId } from '../route-params.ts';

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
  athleteId: number,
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
      fetcher('/api/activity-imports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [RIDE_DRAFT_ACCOUNT_HEADER]: String(athleteId) },
        body,
        signal: attempt.signal,
      }),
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

export type RideImportAnswer =
  /** `duplicate`: the recording was saved before, and this is that entry. */
  | { saved: true; sessionId: number; duplicate: boolean; activityId: number | null; title: string | null }
  /** `status` is null and `ok` false when no response arrived. `error` is the server's own, or says what failed. */
  | { saved: false; status: number | null; ok: boolean; error: string };

/** What an attempt means for the ride: saved only when an ok response names the session it went to. */
export function readRideImport(attempt: RideImportAttempt): RideImportAnswer {
  if (attempt.kind !== 'response') {
    return { saved: false, status: null, ok: false, error: attempt.kind === 'timeout' ? 'Tempo did not answer in time.' : 'Could not reach Tempo.' };
  }
  const { response } = attempt;
  const body = attempt.payload as { reason?: unknown; sessionId?: unknown; duplicate?: unknown; activityId?: unknown; title?: unknown; error?: unknown } | null;
  if (!response.ok || !isRecordId(body?.sessionId)) {
    if (body?.reason === 'account') {
      return { saved: false, status: response.status, ok: false, error: 'Another account is signed in. Sign back in to the account you started this ride with and try again.' };
    }
    const error = typeof body?.error === 'string' ? body.error : 'Tempo could not save this ride.';
    return { saved: false, status: response.status, ok: response.ok, error };
  }
  return {
    saved: true,
    sessionId: body.sessionId,
    duplicate: body.duplicate === true,
    activityId: isRecordId(body.activityId) ? body.activityId : null,
    title: typeof body.title === 'string' && body.title ? body.title : null,
  };
}

/** Waits for `promise`, or settles with `fallback` after `ms`, so local storage that never answers cannot stall a save. */
export function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
