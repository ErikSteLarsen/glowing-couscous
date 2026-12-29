'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempo/ConfirmationDialogContent';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ghostButtonClassName, noticeBoxClassNames, primaryButtonClassName } from '@/components/ui';
import { DiscardRideDialog } from '@/components/ride/DiscardRideDialog';
import { clearExecutionProgress, executionProgressKey, listExecutionProgressSessions } from '@/lib/athlete-execution-progress-store';
import {
  classifyStoredRides,
  storedRideCheckIds,
  clearRideCheckpoint,
  downloadRideBackup,
  readStoredRides,
  saveStoredRide,
  storedRideId,
  storedRidePath,
  storedRideSessionId,
  RIDE_CLEANUP_FAILED,
  RIDE_STORAGE_UNAVAILABLE,
  rideLocksAvailable,
  withStoredRide,
  type ClassifiedRide,
  type RideSessionStatus,
  type StoredRideSaveResult,
} from '@/lib/ride/recording-store';
import { formatDuration } from '@/lib/format-duration';
import { canContinueListedDraft, discardRideDraft, fetchRideDrafts, listRideCopies, rideDraftResumeHref, saveRideDraft } from '@/lib/ride/ride-sync';
import type { RideDraftSummary } from '@/lib/ride/ride-draft';

const MAX_SHOWN = 5;
const OFFLINE_RETRY_MS = 15_000;
const actionClassName = `${ghostButtonClassName('compact')} max-md:min-h-11 max-md:min-w-11`;
const mainActionClassName = `${actionClassName} text-[var(--text)]`;
const homePrimaryClassName = `${primaryButtonClassName} ride-home__recovery-primary min-h-11 max-md:grow`;

type OwnedSession = { id: number; title: string; status: RideSessionStatus };
type RideNotice = ClassifiedRide & { reason: string | null; complete: boolean };
type FollowedWorkout = { sessionId: number; title: string };
type SaveState = { kind: 'saving' } | { kind: 'failed'; error: string } | { kind: 'saved'; sessionId: number; title: string; cleanupPending?: true };
/** A ride kept online that this device has no copy of, or a shorter one: recorded elsewhere, or this device's storage was cleared. */
type OnlineRide = { draft: RideDraftSummary; resumable: boolean };
const onlineId = ({ startedAtMs }: { startedAtMs: number | null }) => `online-${startedAtMs}`;

const closedReason: Record<RideSessionStatus | 'missing', string | null> = {
  planned: null,
  completed: 'Workout already done',
  missing: 'Workout no longer in My activities',
};

async function loadOwnedSessions(sessionIds: number[], signal: AbortSignal): Promise<Map<number, OwnedSession> | null> {
  if (sessionIds.length === 0) return new Map();
  try {
    const response = await fetch(`/api/athlete/ride-checkpoints?sessionIds=${sessionIds.join(',')}`, { signal, cache: 'no-store' });
    if (!response.ok) return null;
    const body = (await response.json()) as { sessions: OwnedSession[] };
    return new Map(body.sessions.map((session) => [session.id, session]));
  } catch {
    return null;
  }
}

/**
 * Lists what the signed-in athlete started but hasn't saved: rides recorded on this device and Follow along progress.
 * Unverified legacy checkpoints are available for local backup.
 */
/** `excludeSessionId` hides the ride open on this page: a workout's id, or null on the free-ride screen. */
export function UnsavedRidesNotice({ userId, excludeSessionId, home = false }: { userId: number; excludeSessionId?: number | null; home?: boolean }) {
  const router = useRouter();
  const [followed, setFollowed] = useState<FollowedWorkout[]>([]);
  const [rides, setRides] = useState<RideNotice[]>([]);
  const [online, setOnline] = useState<OnlineRide[]>([]);
  const [discardOnline, setDiscardOnline] = useState<RideDraftSummary | null>(null);
  const [saves, setSaves] = useState<Record<string, SaveState>>({});
  const savingIds = useRef(new Set<string>());
  /** Finished rides this list already tried to save by itself, by start instant. */
  const autoSaved = useRef(new Set<number>());
  const [offline, setOffline] = useState(false);
  const [discardTarget, setDiscardTarget] = useState<RideNotice | null>(null);
  const [discardFollowedId, setDiscardFollowedId] = useState<number | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => {
    let controller = new AbortController();
    const refresh = async () => {
      controller.abort();
      const current = (controller = new AbortController());
      const [{ rides: allRides, complete }, drafts] = await Promise.all([readStoredRides(userId), fetchRideDrafts(userId, undefined, { timeoutMs: 8000 })]);
      if (current.signal.aborted) return;
      const { stored, online: onlineDrafts } = listRideCopies(allRides, drafts, excludeSessionId);
      const followedIds = listExecutionProgressSessions().filter((id) => id !== excludeSessionId);
      const rideSessionIds = stored.flatMap(({ recording }) => storedRideCheckIds(recording));
      const onlineOrigins = onlineDrafts.flatMap((draft) => (draft.originSessionId === null ? [] : [draft.originSessionId]));
      const ids = [...new Set([...rideSessionIds, ...onlineOrigins, ...followedIds])].slice(0, 50);
      const owned = await loadOwnedSessions(ids, current.signal);
      if (current.signal.aborted) return;
      setOffline(owned === null || drafts === null);
      // Without a server answer, keep the rider's own rides reachable and hide unowned legacy ones.
      const classified = owned
        ? classifyStoredRides(stored, new Map([...owned].map(([id, { status }]) => [id, status])))
        : stored.filter(({ legacy }) => !legacy).map((ride) => ({ ride, state: 'open' as const, resumable: true }));
      const notices = classified.map((entry) => ({
        ...entry,
        complete,
        reason: entry.state === 'backup-only' ? 'Workout ownership could not be verified'
          : entry.state === 'open' ? null
            : closedReason[owned?.get(storedRideSessionId(entry.ride.recording) ?? 0)?.status ?? 'missing'],
      }));
      setRides(notices);
      setOnline(onlineDrafts.map((draft) => ({
        draft,
        resumable: canContinueListedDraft(draft, allRides, draft.originSessionId === null ? undefined : owned?.get(draft.originSessionId)?.status),
      })));
      setFollowed(followedIds.flatMap((sessionId) => {
        const session = owned?.get(sessionId);
        return session?.status === 'planned' ? [{ sessionId, title: session.title }] : [];
      }));
    };
    void refresh();
    const onChange = () => void refresh();
    window.addEventListener('storage', onChange);
    window.addEventListener('focus', onChange);
    return () => {
      controller.abort();
      window.removeEventListener('storage', onChange);
      window.removeEventListener('focus', onChange);
    };
  }, [userId, excludeSessionId, refreshCount]);

  useEffect(() => {
    if (!offline) return;
    const retry = () => setRefreshCount((count) => count + 1);
    const timer = window.setInterval(retry, OFFLINE_RETRY_MS);
    window.addEventListener('online', retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', retry);
    };
  }, [offline]);

  const discard = async (target: RideNotice) => {
    try {
      const cleared = await withStoredRide(userId, target.ride, ({ recording }, complete) => {
        if (!complete) throw new Error('Could not check all device copies. Try again.');
        return clearRideCheckpoint(userId, recording.sessionId);
      });
      if (!cleared) return RIDE_CLEANUP_FAILED;
      // Its online copy goes too; offline, that copy is listed here afterwards and can be discarded then. So is one
      // that has grown longer than this device's.
      const { startedAtMs } = target.ride.recording;
      if (startedAtMs !== null && await discardRideDraft(userId, startedAtMs, { upToSec: target.ride.recording.timerSec }) === 'kept') {
        setRefreshCount((count) => count + 1);
      }
      setRides((previous) => previous.filter(({ ride }) => ride.recording.sessionId !== target.ride.recording.sessionId));
      return null;
    } catch (error) {
      setRefreshCount((count) => count + 1);
      return error instanceof Error ? error.message : RIDE_CLEANUP_FAILED;
    }
  };

  const discardFollowed = (sessionId: number) => {
    clearExecutionProgress(executionProgressKey(sessionId));
    setDiscardFollowedId(null);
    setFollowed((previous) => previous.filter((entry) => entry.sessionId !== sessionId));
  };

  const saveRide = async ({ ride, state }: RideNotice) => {
    if (state === 'backup-only') return;
    const { recording } = ride;
    const id = storedRideId(recording);
    if (savingIds.current.has(id)) return;
    savingIds.current.add(id);
    setSaves((previous) => ({ ...previous, [id]: { kind: 'saving' } }));
    try {
      const result = await withStoredRide<StoredRideSaveResult>(userId, ride, async (current, complete) => {
        if (current.savedSessionId !== undefined) {
          if (!complete || !await clearRideCheckpoint(userId, current.recording.sessionId)) {
            return { ok: false, error: RIDE_CLEANUP_FAILED };
          }
          return { ok: true, sessionId: current.savedSessionId, duplicate: true };
        }
        return saveStoredRide(userId, current.recording, {
          standalone: state === 'closed', savedAtMs: current.savedAtMs, keepCheckpoint: !complete,
        });
      });
      if (!result.ok) {
        // The server may refuse this copy because a longer one is kept online. Loading the list again shows that one
        // in this entry's place, so the reason goes with it.
        const failed: SaveState = { kind: 'failed', error: result.error };
        setSaves((previous) => ({ ...previous, [id]: failed, [onlineId(recording)]: failed }));
        setRefreshCount((count) => count + 1);
        return;
      }
      setSaves((previous) => ({
        ...previous,
        [id]: { kind: 'saved', sessionId: result.sessionId, title: recording.sessionTitle || 'Indoor ride', cleanupPending: result.cleanupPending },
      }));
      if (!result.cleanupPending) setRides((previous) => previous.filter((entry) => storedRideId(entry.ride.recording) !== id));
      else setRefreshCount((count) => count + 1);
      router.refresh();
    } catch (error) {
      setSaves((previous) => ({ ...previous, [id]: { kind: 'failed', error: error instanceof Error ? error.message : 'Could not open this recording.' } }));
      setRefreshCount((count) => count + 1);
    } finally {
      savingIds.current.delete(id);
    }
  };

  // The rider already chose Finish and save; only the connection was missing. Once per ride: a refused save waits for them.
  const saveFinished = useEffectEvent(() => {
    if (offline || !rideLocksAvailable()) return;
    for (const notice of rides) {
      const { ride: { recording, savedSessionId }, state, complete } = notice;
      if (recording.status !== 'finished' || recording.startedAtMs === null || savedSessionId !== undefined || state !== 'open' || !complete) continue;
      if (autoSaved.current.has(recording.startedAtMs)) continue;
      autoSaved.current.add(recording.startedAtMs);
      void saveRide(notice);
    }
  });
  useEffect(() => saveFinished(), [rides]);

  const saveOnline = async (draft: RideDraftSummary) => {
    const id = onlineId(draft);
    if (savingIds.current.has(id)) return;
    savingIds.current.add(id);
    setSaves((previous) => ({ ...previous, [id]: { kind: 'saving' } }));
    try {
      const response = await saveRideDraft(userId, draft.startedAtMs);
      const body = await response.json().catch(() => null) as { sessionId?: unknown; error?: unknown } | null;
      if (!response.ok || typeof body?.sessionId !== 'number') {
        setSaves((previous) => ({ ...previous, [id]: { kind: 'failed', error: typeof body?.error === 'string' ? body.error : 'Tempo could not save this ride.' } }));
        return;
      }
      setSaves((previous) => ({ ...previous, [id]: { kind: 'saved', sessionId: body.sessionId as number, title: draft.title || 'Indoor ride' } }));
      setOnline((previous) => previous.filter((entry) => entry.draft.startedAtMs !== draft.startedAtMs));
      // A shorter device copy of the same ride is now saved too: the importer answers it as a duplicate.
      setRefreshCount((count) => count + 1);
      router.refresh();
    } catch {
      setSaves((previous) => ({ ...previous, [id]: { kind: 'failed', error: 'Could not reach Tempo.' } }));
    } finally {
      savingIds.current.delete(id);
    }
  };

  const discardOnlineRide = async (draft: RideDraftSummary) => {
    const discarded = await discardRideDraft(userId, draft.startedAtMs, { upToSec: draft.heldSec });
    if (!discarded) return 'Could not discard this ride. Check your connection and try again.';
    if (discarded === 'kept') {
      // Recorded further since this list was loaded: show what is there now and let the rider choose again.
      setSaves((previous) => ({ ...previous, [onlineId(draft)]: { kind: 'failed', error: 'More of this ride has been recorded, so it was not discarded.' } }));
      setRefreshCount((count) => count + 1);
    } else {
      setOnline((previous) => previous.filter((entry) => entry.draft.startedAtMs !== draft.startedAtMs));
      // A shorter device copy of the ride takes this entry's place, without the reason it was refused for.
      setSaves((previous) => {
        const { [storedRideId({ sessionId: draft.originSessionId })]: device, ...others } = previous;
        return device?.kind === 'failed' ? others : previous;
      });
      setRefreshCount((count) => count + 1);
    }
    return null;
  };

  const saved = Object.values(saves).filter((save): save is Extract<SaveState, { kind: 'saved' }> => save.kind === 'saved');
  const canUseLock = rideLocksAvailable();
  const unsavedCount = rides.filter(({ ride }) => ride.savedSessionId === undefined).length + online.length + followed.length;
  const visibleRides = [
    ...rides.filter(({ state }) => state !== 'backup-only').slice(0, MAX_SHOWN),
    ...rides.filter(({ state }) => state === 'backup-only'),
  ];
  const priorityRide = home ? visibleRides.find(({ ride }) => ride.savedSessionId === undefined) : undefined;
  const priorityOnline = home && !priorityRide ? online[0] : undefined;
  const priorityFollowed = home && !priorityRide && !priorityOnline ? followed[0] : undefined;
  const singleHomeRecovery = home && unsavedCount === 1;
  const row = home ? 'flex flex-wrap items-center justify-between gap-x-4 gap-y-1' : undefined;
  const actions = home
    ? 'flex flex-wrap items-center gap-x-4 gap-y-1 max-md:w-full'
    : 'mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1';
  if (rides.length === 0 && online.length === 0 && followed.length === 0 && saved.length === 0 && !discardTarget && !discardOnline && discardFollowedId === null) return null;
  return (
    <aside
      aria-label={unsavedCount ? 'Unsaved rides and workouts' : 'Saved rides'}
      className={`${unsavedCount ? noticeBoxClassNames.warning : noticeBoxClassNames.info}${home ? ' ride-home__recovery' : ''}`}
    >
      {unsavedCount > 0 && !singleHomeRecovery ? <p className="font-medium">{unsavedCount === 1 ? 'One ride or workout is not saved yet' : `${unsavedCount} rides or workouts are not saved yet`}</p> : null}
      <ul className={`space-y-2 text-[var(--text-secondary)] ${unsavedCount && !singleHomeRecovery ? 'mt-1.5' : ''}`}>
        {saved.map(({ sessionId, title, cleanupPending }) => (
          <li key={`saved-${sessionId}`} role="status">
            <span className="text-[var(--text)]">{title}</span> saved.{' '}
            <Link href={`/athlete/session/${sessionId}`} className={actionClassName}>View activity</Link>
            {cleanupPending ? <span> A device copy may still appear below.</span> : null}
          </li>
        ))}
        {visibleRides.map((notice) => {
          const { ride: { key, savedAtMs, recording, savedSessionId }, state, resumable, reason, complete } = notice;
          const rideHref = storedRidePath(recording);
          const save = saves[storedRideId(recording)];
          const saving = save?.kind === 'saving';
          const backupOnly = state === 'backup-only';
          const primary = notice === priorityRide ? (resumable ? 'open' : canUseLock && !backupOnly ? 'save' : 'backup') : null;
          return (
            <li key={key} className={row}>
              {singleHomeRecovery && notice === priorityRide ? <span className="ride-home__recovery-dot" aria-hidden="true" /> : null}
              <div className={home ? 'min-w-0' : undefined}>
                <span className={home ? 'block font-medium text-[var(--text)]' : 'text-[var(--text)]'}>
                  {recording.sessionTitle || 'Indoor ride'}{singleHomeRecovery && notice === priorityRide ? ' isn’t saved yet' : ''}
                </span>
                <span className={home ? 'data block text-xs' : 'data'}>{home ? '' : ' – '}{formatDuration(recording.timerSec)} recorded, last checkpoint <span className="whitespace-nowrap">{new Date(savedAtMs).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></span>
                {reason ? <p>{reason}.</p> : null}
                {!complete && canUseLock ? <p>{RIDE_STORAGE_UNAVAILABLE}</p> : null}
              </div>
              <div className={actions}>
                {backupOnly ? (
                  <button type="button" className={primary === 'backup' ? homePrimaryClassName : actionClassName} onClick={() => downloadRideBackup(recording)}>Download backup</button>
                ) : savedSessionId !== undefined ? (
                  <>
                    <Link href={`/athlete/session/${savedSessionId}`} className={mainActionClassName}>Already saved. Open activity</Link>
                    {canUseLock && complete ? (
                      <button type="button" className={actionClassName} disabled={saving} onClick={() => void saveRide(notice)}>
                        {saving ? 'Removing…' : 'Remove device copy'}
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    {resumable ? <Link href={rideHref} className={primary === 'open' ? homePrimaryClassName : mainActionClassName}>{complete && canUseLock ? 'Continue' : 'Open recording'}</Link> : null}
                    {canUseLock ? (
                      <button type="button" className={primary === 'save' ? homePrimaryClassName : resumable ? actionClassName : mainActionClassName} disabled={saving} aria-busy={saving} onClick={() => void saveRide(notice)}>
                        {saving ? 'Saving…' : state === 'open' ? 'Save what I have' : 'Save as activity'}
                      </button>
                    ) : null}
                    {state === 'closed' || !complete || !canUseLock || save?.kind === 'failed' ? (
                      <button type="button" className={primary === 'backup' ? homePrimaryClassName : actionClassName} onClick={() => downloadRideBackup(recording)}>Download backup</button>
                    ) : null}
                    {canUseLock && complete ? <button type="button" className={actionClassName} disabled={saving} onClick={() => setDiscardTarget(notice)}>Discard…</button> : null}
                  </>
                )}
                {save?.kind === 'failed' ? <span role="alert" className="w-full text-[var(--text)]">{save.error}</span> : null}
              </div>
            </li>
          );
        })}
        {online.slice(0, MAX_SHOWN).map((entry) => {
          const { draft, resumable } = entry;
          const save = saves[onlineId(draft)];
          const saving = save?.kind === 'saving';
          const primary = entry === priorityOnline ? (resumable ? 'open' : 'save') : null;
          return (
            <li key={onlineId(draft)} className={row}>
              {singleHomeRecovery && primary ? <span className="ride-home__recovery-dot" aria-hidden="true" /> : null}
              <div className={home ? 'min-w-0' : undefined}>
                <span className={home ? 'block font-medium text-[var(--text)]' : 'text-[var(--text)]'}>
                  {draft.title || 'Indoor ride'}{singleHomeRecovery && primary ? ' isn’t saved yet' : ''}
                </span>
                <span className={home ? 'data block text-xs' : 'data'}>{home ? '' : ' – '}{formatDuration(draft.timerSec)} recorded, kept online, last checkpoint <span className="whitespace-nowrap">{new Date(draft.savedAtMs).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></span>
              </div>
              <div className={actions}>
                {resumable ? <Link href={rideDraftResumeHref(draft.originSessionId, draft.startedAtMs)} className={primary === 'open' ? homePrimaryClassName : mainActionClassName}>Continue</Link> : null}
                <button type="button" className={primary === 'save' ? homePrimaryClassName : resumable ? actionClassName : mainActionClassName} disabled={saving} aria-busy={saving} onClick={() => void saveOnline(draft)}>
                  {saving ? 'Saving…' : 'Save what I have'}
                </button>
                <button type="button" className={actionClassName} disabled={saving} onClick={() => setDiscardOnline(draft)}>Discard…</button>
                {save?.kind === 'failed' ? <span role="alert" className="w-full text-[var(--text)]">{save.error}</span> : null}
              </div>
            </li>
          );
        })}
        {followed.slice(0, MAX_SHOWN).map(({ sessionId, title }) => (
          <li key={`follow-${sessionId}`} className={row}>
            <div className={home ? 'min-w-0' : undefined}>
              <span className={home ? 'block font-medium text-[var(--text)]' : 'text-[var(--text)]'}>
                {title}{singleHomeRecovery && sessionId === priorityFollowed?.sessionId ? ' isn’t saved yet' : ''}
              </span>
              <span className={home ? 'block text-xs' : undefined}>{home ? 'Follow-along progress' : ' – followed along, not marked as done'}</span>
            </div>
            <div className={actions}>
              <Link href={`/athlete/live/${sessionId}`} className={sessionId === priorityFollowed?.sessionId ? homePrimaryClassName : mainActionClassName}>Continue</Link>
              <button type="button" className={actionClassName} onClick={() => setDiscardFollowedId(sessionId)}>Discard</button>
            </div>
          </li>
        ))}
      </ul>
      {discardTarget ? (
        <DiscardRideDialog title={discardTarget.ride.recording.sessionTitle} onClose={() => setDiscardTarget(null)} onDiscard={() => discard(discardTarget)} />
      ) : null}
      {discardOnline ? (
        <DiscardRideDialog title={discardOnline.title} online onClose={() => setDiscardOnline(null)} onDiscard={() => discardOnlineRide(discardOnline)} />
      ) : null}
      {discardFollowedId !== null ? (
        <AlertDialog open onOpenChange={(open) => { if (!open) setDiscardFollowedId(null); }}>
          <ConfirmationDialogContent
            title="Discard your progress in this workout?"
            description="This cannot be undone."
            cancelLabel="Keep progress"
            confirmLabel="Discard progress"
            onConfirm={() => discardFollowed(discardFollowedId)}
          />
        </AlertDialog>
      ) : null}
    </aside>
  );
}
