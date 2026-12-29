import { toImportPayload, type RideRecording } from './recorder.ts';
import { postRideImport, readRideImport, within } from './ride-upload.ts';

export const SAVE_RETRY_LIMIT = 5;
/** How long a save waits for the device copy before uploading or after the server confirmed it. */
export const CHECKPOINT_WAIT_MS = 5_000;

export type RideSaveOutcome =
  | { kind: 'saved'; sessionId: number; note: string | null; activityId: number | null; title: string | null }
  /** `waiting`: Tempo couldn't be reached, so the save tries again by itself. `kept`: the device copy holds the whole ride. */
  | { kind: 'failed'; error: string; waiting: boolean; kept: boolean };

type Options = {
  athleteId: number;
  /** Aborted when the ride screen leaves: no further attempt, and no outcome unless the server already confirmed. */
  signal: AbortSignal;
  /** Makes one attempt and reports no progress. */
  background: boolean;
  /** Settles once the device copy is written; true when it holds the whole recording. */
  flush: () => Promise<boolean>;
  /** Records the confirmed save with the device copy; true once that copy is cleared. */
  acknowledge: (savedSessionId: number) => Promise<boolean>;
  /** Runs as soon as the server confirmed the save, before the device copy is touched. */
  onConfirmed: () => void;
  onAttempt: (attempt: number, kept: boolean) => void;
  fetcher?: typeof fetch;
};

/** Saves a finished ride, retrying while the server can't be reached. Null when `signal` aborted it before the server confirmed. */
export async function saveFinishedRide(
  recording: RideRecording,
  { athleteId, signal, background, flush, acknowledge, onConfirmed, onAttempt, fetcher }: Options,
): Promise<RideSaveOutcome | null> {
  let kept = false;
  try {
    // The upload carries the ride from memory; a device store that never answers must not hold it back.
    kept = await within(flush(), CHECKPOINT_WAIT_MS, false);
    const body = JSON.stringify(toImportPayload(recording));
    for (let attempt = 1; !signal.aborted; attempt += 1) {
      if (!background) onAttempt(attempt, kept);
      // A lost or timed-out response can be retried with the same import fingerprint.
      const result = await postRideImport(athleteId, body, { signal, fetcher });
      if (signal.aborted || result.kind === 'aborted') return null;
      // The server returns the primary workout or the Free ride entry it created. A duplicate returns the existing entry.
      const answer = readRideImport(result);
      if (answer.saved) {
        onConfirmed();
        const cleared = await within(acknowledge(answer.sessionId), CHECKPOINT_WAIT_MS, false);
        return {
          kind: 'saved',
          sessionId: answer.sessionId,
          note: !cleared ? 'A device copy may still appear under unsaved rides.' : answer.duplicate ? 'This ride was already saved.' : null,
          activityId: answer.activityId,
          title: answer.title,
        };
      }
      const retryable = answer.status === null || answer.status >= 500 || answer.status === 429;
      if (!retryable || background || attempt >= SAVE_RETRY_LIMIT) {
        const error = answer.ok ? 'Tempo could not confirm that this ride was saved.' : answer.error;
        return { kind: 'failed', error, waiting: retryable, kept };
      }
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', done);
          resolve();
        };
        const timer = setTimeout(done, 1000 * 2 ** attempt);
        signal.addEventListener('abort', done, { once: true });
      });
    }
    return null;
  } catch {
    return { kind: 'failed', error: 'Tempo could not get this ride ready to save.', waiting: false, kept };
  }
}
