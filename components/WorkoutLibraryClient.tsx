'use client';

import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';

import {
  noticeBoxClassNames,
  compactSecondaryButtonClassName,
  EmptyState,
  ghostButtonClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  dangerButtonClassName,
  successTextClassName,
  dangerTextClassName,
} from '@/components/ui';
import { WorkoutCreator } from '@/components/workout-creator/WorkoutCreator';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { changeWorkoutVisibility, MyWorkoutMenu } from '@/components/library/MyWorkoutActions';
import { formatDuration } from '@/lib/format-duration';
import {
  createSessionEditorDraftFromPersisted,
  type SessionEditorDraft,
  type PersistedSessionBlock,
} from '@/lib/session-editor';
import type { PerformanceProfile } from '@/lib/performance-profile';
import { useDraftRecovery } from '@/components/useDraftRecovery';
import { DraftLeaveConfirmation, DraftRecoveryStatus } from '@/components/DraftRecoveryNotice';
import { DraftsPopover } from '@/components/DraftsPopover';
import { CollectionControls, CollectionEmpty, type CollectionFilterKind, type CollectionQueryUpdate } from '@/components/library/CollectionToolbar';
import { WorkoutCard, WorkoutCardFooter, WorkoutCardGrid, WorkoutCardHeader, WorkoutCardMeta, WorkoutCardProfile, WorkoutCardSummary } from '@/components/library/WorkoutCard';
import { describeWorkoutDraft, isWorkoutDraftRedundant, parseWorkoutRecovery } from '@/lib/workout-recovery';
import { athleteWorkoutsHref, myWorkoutHref, type WorkoutTab } from '@/lib/athlete-workouts-navigation';
import { formatDraftAge, recoveryKey, type RecoveryDraft } from '@/lib/draft-recovery';
import { expandProfile } from '@/lib/compact-profile';
import { splitWorkoutNotes } from '@/lib/owned-workout-summary';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import { describeWorkoutCard, type OwnedWorkoutCard } from '@/lib/workout-card';
import { creatorName, creatorSessionDraft, openCreatorDraft, serializeCreatorTree, type CreatorDraft } from '@/lib/workout-creator/tree';
import { templates } from '@/lib/workout-creator/presets';
import { filterCollection, type CatalogQuery } from '@/lib/workout-catalog/query';

/** Saved workouts have no focus, level or tags; the library's filters for those skip them. */
const ownedFilters: readonly CollectionFilterKind[] = ['duration', 'tss', 'if'];

/** A saved workout with its blocks, as the editor needs it. */
type WorkoutRecord = {
  id: number;
  title: string;
  summary: string | null;
  structureJson?: string | null;
  date?: string | Date | null;
  updatedAt?: string | Date;
  blocks: PersistedSessionBlock[];
};

type LoadedWorkout = { workout: WorkoutRecord } | { error: string; missing: boolean };

async function loadWorkout(url: string): Promise<LoadedWorkout> {
  try {
    const response = await fetch(url);
    const payload = await response.json().catch(() => ({})) as { error?: string; workout?: WorkoutRecord };
    if (response.ok && payload.workout) return { workout: payload.workout };
    return { error: payload.error ?? 'Could not open this workout. Try again.', missing: response.status === 404 };
  } catch {
    return { error: 'Could not reach TempoBuilder. Check your connection and try again.', missing: false };
  }
}

type PendingDraftAction =
  | { kind: 'new' }
  | { kind: 'workout'; workout: WorkoutRecord }
  | { kind: 'close' };

const subscribeToNothing = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export function WorkoutLibraryClient({
  workouts,
  endpoint,
  performanceProfile = null,
  initialWorkoutId = null,
  initialWorkout = null,
  initialCustomization = null,
  collections,
  bodyClassName,
  ownerId = null,
  listIntro,
  workoutHref,
}: {
  workouts: OwnedWorkoutCard[];
  endpoint: string;
  performanceProfile?: PerformanceProfile | null;
  initialWorkoutId?: number | null;
  /** The workout `initialWorkoutId` names, when it is one of yours. */
  initialWorkout?: WorkoutRecord | null;
  initialCustomization?: { slug?: string; communityId?: number; name: string; draft: SessionEditorDraft; structureJson?: string | null } | null;
  collections: {
    tab: WorkoutTab;
    onBrowse: () => void;
    onShowMine: () => void;
    /** The page's shared search and filters; both tabs read and change it. */
    query: CatalogQuery;
    onQueryChange: CollectionQueryUpdate;
    /** Other tabs' panels; `newWorkout` is the same New workout control for their toolbars. */
    otherPanels: { id: Exclude<WorkoutTab, 'mine'>; content: (slots: { newWorkout: ReactNode }) => ReactNode }[];
  };
  bodyClassName: string;
  ownerId?: number | null;
  /** Page header shown with the list, including the unsaved-drafts control. */
  listIntro: (slots: { drafts: ReactNode }) => ReactNode;
  /** Detail link for a saved workout card. */
  workoutHref: (id: number) => string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { query, onQueryChange: updateQuery } = collections;
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<number | null>(() => initialWorkout?.id ?? null);
  const entry = initialCustomization ? `customize:${initialCustomization.slug ?? initialCustomization.communityId}` : initialWorkout ? `edit:${initialWorkout.id}` : null;
  const [editorEntry, setEditorEntry] = useState(entry);
  const [catalogSource, setCatalogSource] = useState(() => catalogSourceOf(initialCustomization));
  const [editorOpen, setEditorOpen] = useState(() => entry !== null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<RecoveryDraft | null>(null);
  const [pendingDraftAction, setPendingDraftAction] = useState<PendingDraftAction | null>(null);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'success' | 'danger'>('success');
  const ftp = performanceProfile?.cycling.ftpWatts ?? null;
  const [draft, setDraft] = useState(() => initialCustomization
    ? openCreatorDraft(initialCustomization.draft, initialCustomization.structureJson, ftp ?? 250)
    : draftForWorkout(initialWorkout, ftp));
  const [editorGeneration, setEditorGeneration] = useState(0);
  const clientMounted = useSyncExternalStore(subscribeToNothing, clientSnapshot, serverSnapshot);
  const [requestKey, setRequestKey] = useState('');
  const [revision, setRevision] = useState(() => initialWorkout?.updatedAt ? new Date(initialWorkout.updatedAt).toISOString() : '');
  const editorResource = selectedWorkoutId === null ? 'new' : String(selectedWorkoutId);
  const recovery = useDraftRecovery({
    userId: ownerId, surface: 'workout', resource: editorResource, baseline: revision,
    payload: recoveryPayload(draft, requestKey, catalogSource, editorOpen && isDirty), dirty: editorOpen && isDirty,
    isRedundant: (record) => isWorkoutDraftRedundant(record, workouts),
  });
  const draftEntries = recovery.candidates.map((record) => ({ key: recoveryKey(record), savedAt: record.savedAt, ...describeWorkoutDraft(record, workouts) }));
  const draftResources = new Set(recovery.candidates.map((record) => record.resource));
  const editorRecovery = editorOpen ? recovery.candidates.find((record) => record.resource === editorResource) ?? null : null;
  const draftRef = useRef(draft);
  useEffect(() => { draftRef.current = draft; }, [draft]);
  // The editor replaces the list, so remember where the list was and return there on Back.
  const listScroll = useRef<{ top: number; workoutId: number | null } | null>(null);
  const wasEditorOpen = useRef(editorOpen);
  useLayoutEffect(() => {
    if (wasEditorOpen.current === editorOpen) return;
    wasEditorOpen.current = editorOpen;
    if (editorOpen) {
      window.scrollTo({ top: 0 });
      return;
    }
    const saved = listScroll.current;
    listScroll.current = null;
    window.scrollTo({ top: saved?.top ?? 0 });
    if (saved?.workoutId != null) document.querySelector<HTMLElement>(`[data-workout-row="${saved.workoutId}"]`)?.focus({ preventScroll: true });
  }, [editorOpen]);

  // A link or browser Back can change the server entry while this page stays mounted.
  if (editorEntry !== entry) {
    setEditorEntry(entry);
    if (initialCustomization || (initialWorkout && (!editorOpen || selectedWorkoutId !== initialWorkout.id)) || (!entry && editorOpen)) {
      setSelectedWorkoutId(initialWorkout?.id ?? null);
      setCatalogSource(catalogSourceOf(initialCustomization));
      setDraft(initialCustomization ? openCreatorDraft(initialCustomization.draft, initialCustomization.structureJson, ftp ?? 250) : draftForWorkout(initialWorkout, ftp));
      setEditorGeneration((current) => current + 1);
      setRevision(initialWorkout?.updatedAt ? new Date(initialWorkout.updatedAt).toISOString() : '');
      setRequestKey('');
      setIsDirty(false);
      setPendingDraftAction(null);
      setEditorOpen(entry !== null);
      setMessage('');
    }
  }

  function rememberListPosition(workoutId: number | null) {
    if (!editorOpen) listScroll.current = { top: window.scrollY, workoutId };
  }

  function restoreWorkout(record: RecoveryDraft, confirmed = false) {
    const recovered = parseWorkoutRecovery(record.payload);
    if (!recovered) { setMessageTone('danger'); setMessage('These changes can’t be opened. Discard them and start again.'); return; }
    if (editorOpen && isDirty && !confirmed) { setPendingRestore(record); return; }
    const original = record.resource === 'new' ? null : workouts.find((workout) => String(workout.id) === record.resource);
    const currentRevision = original?.updatedAt ? new Date(original.updatedAt).toISOString() : '';
    const asCopy = record.resource !== 'new' && (!original || currentRevision !== record.baseline);
    recovery.discard();
    // Opening as a copy creates a new workout, so it keeps the saved one's public source.
    setCatalogSource(record.resource === 'new' ? recovered.catalogSource
      : asCopy && original?.catalogWorkoutSlug ? { slug: original.catalogWorkoutSlug, name: original.title } : null);
    setSelectedWorkoutId(original && !asCopy ? original.id : null);
    setRevision(original && !asCopy ? currentRevision : '');
    setDraft(openCreatorDraft(recovered.draft, recovered.structureJson, ftp ?? 250));
    setEditorGeneration((current) => current + 1);
    setRequestKey(asCopy || !recovered.requestKey ? crypto.randomUUID() : recovered.requestKey);
    rememberListPosition(null);
    setIsDirty(true); setEditorOpen(true);
    recovery.restored(record);
    setMessageTone('success');
    setMessage(asCopy ? 'This workout was changed or deleted since then, so your changes open as a new workout. The saved version stays as it is.' : 'Changes restored. Check them, then save.');
  }

  const visibleWorkouts = filterCollection(workouts, query, describeWorkoutCard);
  const listTotal = workouts.length;

  function applyDraftAction(action: PendingDraftAction) {
    recovery.discard();
    setRequestKey(crypto.randomUUID());
    setRevision(action.kind === 'workout' && action.workout.updatedAt ? new Date(action.workout.updatedAt).toISOString() : '');
    setCatalogSource(null);
    setEditorGeneration((current) => current + 1);
    if (action.kind !== 'close') rememberListPosition(action.kind === 'workout' ? action.workout.id : null);
    if (action.kind === 'new') {
      setSelectedWorkoutId(null);
      setDraft(createNewDraft());
      setEditorOpen(true);
    } else if (action.kind === 'workout') {
      setSelectedWorkoutId(action.workout.id);
      setDraft(draftForWorkout(action.workout, ftp));
      setEditorOpen(true);
      if (initialWorkoutId !== null) router.replace(`/athlete/workouts?edit=${action.workout.id}`, { scroll: false });
    } else {
      setSelectedWorkoutId(null);
      setDraft(createNewDraft());
      setEditorOpen(false);
      const returnToDetail = initialWorkout && new URLSearchParams(window.location.search).get('from') === 'detail';
      if (returnToDetail) {
        router.replace(workoutHref(initialWorkout.id), { scroll: false });
      } else if (entry) {
        const params = new URLSearchParams(window.location.search);
        params.delete('from');
        params.delete('edit');
        params.delete('customize');
        params.delete('community');
        if (initialCustomization) params.set('tab', initialCustomization.communityId ? 'community' : 'library');
        router.replace(athleteWorkoutsHref(params), { scroll: false });
      }
    }
    setIsDirty(false);
    setPendingDraftAction(null);
    setMessage('');
  }

  function requestDraftAction(action: PendingDraftAction) {
    if (isPending) return;
    if (editorOpen && isDirty) {
      setPendingDraftAction(action);
      return;
    }
    applyDraftAction(action);
  }

  // Cards carry no blocks, so Edit loads the workout. Opening a card's menu starts that early.
  const preload = useRef<{ id: number; pending: Promise<LoadedWorkout> } | null>(null);
  const editRequest = useRef(0);
  function preloadWorkout(id: number) {
    preload.current = { id, pending: loadWorkout(`${endpoint}/${id}`) };
  }

  async function editWorkout(id: number) {
    if (isPending) return;
    const request = ++editRequest.current;
    const from = window.location.href;
    // A later Edit or an editor opened meanwhile wins over this load.
    const superseded = () => request !== editRequest.current || wasEditorOpen.current;
    const early = preload.current?.id === id ? preload.current.pending : null;
    preload.current = null;
    const slow = window.setTimeout(() => {
      if (superseded()) return;
      setMessageTone('success');
      setMessage(OPENING_WORKOUT);
    }, 500);
    let result = early ? await early : null;
    if (!result || 'error' in result) result = await loadWorkout(`${endpoint}/${id}`);
    window.clearTimeout(slow);
    if (superseded()) return;
    setMessage((current) => (current === OPENING_WORKOUT ? '' : current));
    // So does moving to another tab or page.
    if (window.location.href !== from) return;
    if ('error' in result) {
      setMessageTone('danger');
      setMessage(result.error);
      if (result.missing) router.refresh();
      return;
    }
    applyDraftAction({ kind: 'workout', workout: result.workout });
  }

  function saveWorkout(workout: CreatorDraft, ride: boolean) {
    if (isPending) return;
    const submittedSnapshot = JSON.stringify(workout);
    const saveKey = selectedWorkoutId === null ? requestKey || crypto.randomUUID() : '';
    if (saveKey && !requestKey) setRequestKey(saveKey);
    startTransition(async () => {
      try {
        const payload = {
          title: creatorName(workout),
          summary: workout.summary,
          structureJson: serializeCreatorTree(workout),
          ...(selectedWorkoutId && revision ? { expectedUpdatedAt: revision } : {}),
          ...(saveKey ? { requestKey: saveKey } : {}),
          ...(selectedWorkoutId === null && catalogSource ? { catalogWorkoutSlug: catalogSource.slug } : {}),
        };
        const response = await fetch(selectedWorkoutId ? `${endpoint}/${selectedWorkoutId}` : endpoint, {
          method: selectedWorkoutId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const payloadResponse = await response.json().catch(() => ({})) as { error?: string; sessionId?: number; updatedAt?: string };
        if (!response.ok) {
          setMessageTone('danger');
          setMessage(payloadResponse.error ?? 'Could not save this workout. Check the details and try again.');
          return;
        }
        setMessageTone('success');
        const untouched = JSON.stringify(draftRef.current) === submittedSnapshot;
        if (untouched) recovery.discard();
        if (payloadResponse.updatedAt) setRevision(payloadResponse.updatedAt);
        setMessage(selectedWorkoutId ? 'Workout saved.' : NEW_WORKOUT_SAVED);
        setIsDirty(!untouched);
        if (!selectedWorkoutId && payloadResponse.sessionId) {
          setSelectedWorkoutId(payloadResponse.sessionId);
          setCatalogSource(null);

          if (!initialCustomization && untouched) {
            setEditorOpen(false);
            showSavedWorkout();
          }
        }
        if (ride && untouched && payloadResponse.sessionId) {
          router.push(`${myWorkoutHref(payloadResponse.sessionId)}?start=1`);
        } else if (initialCustomization && payloadResponse.sessionId) {
          setCatalogSource(null);
          setEditorOpen(false);
          router.replace('/athlete/workouts?tab=mine', { scroll: false });
        } else {
          router.refresh();
        }
        if (!untouched) setMessage('Workout saved, but you made more changes while it was saving. Save again to keep them.');
      } catch {
        setMessageTone('danger');
        setMessage('Could not reach TempoBuilder. Check your connection and try again.');
      }
    });
  }

  async function deleteWorkout(workoutId: number): Promise<string | null> {
    try {
      const response = await fetch(`${endpoint}/${workoutId}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) return payload.error ?? 'Could not delete this workout. Try again.';
      if (workoutId === selectedWorkoutId) applyDraftAction({ kind: 'close' });
      setMessageTone('success');
      setMessage('Workout deleted.');
      router.refresh();
      return null;
    } catch {
      return 'Could not reach TempoBuilder. Check your connection and try again.';
    }
  }

  function setWorkoutVisibility(workout: OwnedWorkoutCard, makePublic: boolean) {
    startTransition(async () => {
      const result = await changeWorkoutVisibility(workout.id, makePublic);
      setMessageTone(result ? 'danger' : 'success');
      setMessage(result ?? (makePublic ? `“${workout.title}” is public. Other athletes can find it in Community.` : `“${workout.title}” is private again. Copies others saved stay theirs.`));
      if (!result) router.refresh();
    });
  }

  function showSavedWorkout() {
    if (collections.tab !== 'mine') collections.onShowMine();
  }

  const findCandidate = (key: string) => recovery.candidates.find((record) => recoveryKey(record) === key);
  const draftsControl = <DraftsPopover
    drafts={draftEntries}
    now={recovery.checkedAt}
    disabled={isPending}
    onRestore={(key) => { const record = findCandidate(key); if (record) restoreWorkout(record); }}
    onDiscard={(key) => { const record = findCandidate(key); if (record) recovery.discard(record); }}
  />;

  const showMine = collections.tab === 'mine';
  const newWorkoutAction = <button type="button" className={`${primaryButtonClassName} max-md:min-h-11 max-sm:w-11 max-sm:px-0`}
    onClick={() => { editRequest.current += 1; requestDraftAction({ kind: 'new' }); }}>
    <Plus aria-hidden="true" size={16} /><span className="max-sm:sr-only">New workout</span>
  </button>;

  const showEditor = editorOpen && clientMounted;
  // The tab names the workout being edited, and returns to the list's title when the editor closes.
  const editorTitle = creatorName(draft);
  useEffect(() => {
    if (!showEditor) return;
    const previous = document.title;
    const name = selectedWorkoutId === null ? (editorTitle ? `New workout: ${editorTitle}` : 'New workout') : `Edit ${editorTitle || 'workout'}`;
    document.title = `${name} – TempoBuilder`;
    return () => { document.title = previous; };
  }, [showEditor, editorTitle, selectedWorkoutId]);

  return (
    <>
    <DraftLeaveConfirmation {...recovery.leaveConfirmation} />
      <AlertDialog open={pendingRestore !== null} onOpenChange={(open) => { if (!open) setPendingRestore(null); }}>
      <ConfirmationDialogContent
        title="Replace the workout you’re editing with these restored changes?"
        description="Your current unsaved changes will be replaced."
        cancelLabel="Cancel"
        confirmLabel="Restore changes"
        onConfirm={() => { if (pendingRestore) restoreWorkout(pendingRestore, true); setPendingRestore(null); }}
      />
    </AlertDialog>
    {editorOpen ? null : listIntro({ drafts: draftsControl })}
    <div className={bodyClassName}>
      {!editorOpen && collections.otherPanels.map(({ id, content }) => (
        <div key={id} role="tabpanel" id={`workout-panel-${id}`} aria-labelledby={`workout-tab-${id}`} hidden={collections.tab !== id}>
          {collections.tab === id ? content({ newWorkout: newWorkoutAction }) : null}
        </div>
      ))}
      {!editorOpen && !showMine ? <div role="tabpanel" id="workout-panel-mine" aria-labelledby="workout-tab-mine" hidden /> : null}
      {!editorOpen && showMine ? <section
        role="tabpanel"
        id="workout-panel-mine"
        aria-labelledby="workout-tab-mine"
        className="@container flex min-w-0 flex-col gap-5"
      >
        {/* Placeholder for a removed child: React useId depends on tree position, so this keeps the toolbar and card IDs unchanged. */}
        {null}
        <CollectionControls
          id="my-workouts"
          query={query}
          onChange={updateQuery}
          filters={ownedFilters}
          searchLabel="Search by name or notes"
          resultCount={visibleWorkouts.length}
          total={listTotal}
          heading="Workouts"
          action={newWorkoutAction}
        />
        {message ? (
          <SaveMessage
            message={message}
            tone={messageTone}
          />
        ) : null}
        {visibleWorkouts.length === 0 ? workouts.length === 0 ? (
          <EmptyState
            title="You have no saved workouts yet"
            description="Workouts you build or customize land here. Use New workout, or start from the public library."
            action={<button type="button" className={`${compactSecondaryButtonClassName} max-md:min-h-11`} onClick={collections.onBrowse}>Browse public library</button>}
          />
        ) : (
          <CollectionEmpty
            query={query}
            onChange={updateQuery}
            filters={ownedFilters}
            title="No saved workouts match"
            description="Workouts you build or customize land here."
            action={<button type="button" className={`${compactSecondaryButtonClassName} max-md:min-h-11`} onClick={collections.onBrowse}>Browse public library</button>}
          />
        ) : (
          <WorkoutCardGrid>
            {visibleWorkouts.map((workout) => (
              <li key={workout.id} className="min-w-0">
                <MyWorkoutCard
                  workout={workout}
                  href={workoutHref(workout.id)}
                  hasDraft={draftResources.has(String(workout.id))}
                  disabled={isPending}
                  onMenuOpen={() => preloadWorkout(workout.id)}
                  onEdit={() => void editWorkout(workout.id)}
                  onDelete={() => deleteWorkout(workout.id)}
                  onVisibility={(makePublic) => setWorkoutVisibility(workout, makePublic)}
                />
              </li>
            ))}
          </WorkoutCardGrid>
        )}
      </section> : null}

      {showEditor ? <WorkoutCreator
        key={editorGeneration}
        draft={draft}
        onChange={(next) => { draftRef.current = next; setDraft(next); setIsDirty(true); }}
        onSave={saveWorkout}
        onBack={() => requestDraftAction({ kind: 'close' })}
        pending={isPending}
        ftp={ftp}
        newWorkout={selectedWorkoutId === null && !initialCustomization}
        startExpanded={isDirty}
        recent={[...workouts].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 2)}
        loadRecent={async (id) => {
          const result = await loadWorkout(`${endpoint}/${id}`);
          return 'workout' in result ? { ...draftForWorkout(result.workout, ftp), auto: false } : null;
        }}
        notices={<>
        {editorRecovery ? (
          <section aria-label="Unsaved changes" className={`flex flex-wrap items-center justify-between gap-3 ${noticeBoxClassNames.warning}`}>
            <p className="min-w-0 text-sm text-[var(--text)]">
              You have unsaved changes from <time dateTime={new Date(editorRecovery.savedAt).toISOString()} title={new Date(editorRecovery.savedAt).toLocaleString()}>{formatDraftAge(editorRecovery.savedAt, recovery.checkedAt)}</time>. Restore them?
              <span className="block text-[12px] text-[var(--text-secondary)]">They’re only on this device.</span>
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={isPending} className={`${compactSecondaryButtonClassName} max-md:min-h-11`} onClick={() => restoreWorkout(editorRecovery)}>Restore</button>
              <button type="button" disabled={isPending} className={`${ghostButtonClassName('compact')} max-md:min-h-11`} onClick={() => recovery.discard(editorRecovery)}>Discard</button>
            </div>
          </section>
        ) : null}
        {recovery.status === 'unavailable' ? <DraftRecoveryStatus status={recovery.status} /> : null}

        {pendingDraftAction ? (
          <div role="alert" className={`space-y-3 ${noticeBoxClassNames.warning}`}>
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">Discard unsaved changes?</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">Your changes to this workout will be lost.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={`${secondaryButtonClassName} max-md:min-h-11`} onClick={() => setPendingDraftAction(null)}>
                Keep editing
              </button>
              <button type="button" className={`${dangerButtonClassName} max-md:min-h-11`} onClick={() => applyDraftAction(pendingDraftAction)}>
                Discard changes
              </button>
            </div>
          </div>
        ) : null}

        {message ? (
          <SaveMessage
            message={message}
            tone={messageTone}
          />
        ) : null}

        {initialCustomization ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Based on <strong className="font-semibold text-[var(--text)]">{initialCustomization.name}</strong>. Save adds your version to My workouts.
          </p>
        ) : null}
        </>}
      /> : null}
    </div>
    </>
  );
}

const NEW_WORKOUT_SAVED = 'Workout saved to My workouts.';
const OPENING_WORKOUT = 'Opening workout…';

/** The page's save status. */
function SaveMessage({ message, tone }: { message: string; tone: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p role={tone === 'danger' ? 'alert' : 'status'} className={tone === 'success' ? successTextClassName : dangerTextClassName}>
        {message}
      </p>
    </div>
  );
}

function MyWorkoutCard({ workout, href, hasDraft, disabled, onMenuOpen, onEdit, onDelete, onVisibility }: {
  workout: OwnedWorkoutCard; href: string; hasDraft: boolean;
  disabled: boolean; onMenuOpen: () => void; onEdit: () => void; onDelete: () => Promise<string | null>; onVisibility: (makePublic: boolean) => void;
}) {
  const peakZone = workout.peakZone ? getTempoZoneMeta(workout.peakZone).name : null;
  const { lead } = splitWorkoutNotes(workout.summary);
  const describedBy = `workout-meta-${workout.id} workout-metrics-${workout.id}`;
  const profileLabel = `${workout.title} intensity profile, ${formatDuration(workout.durationSec)}${workout.peakPct === null ? '' : `, peak ${workout.peakPct}% FTP`}`;
  return (
    <WorkoutCard>
      <WorkoutCardProfile>
        {workout.profile.length
          ? <CatalogProfile steps={expandProfile(workout.profile)} idPrefix={`mine-${workout.id}`} label={profileLabel} className="h-14" />
          : <div aria-hidden="true" className="h-14 border-b border-dashed border-[var(--border)]" />}
      </WorkoutCardProfile>
      <WorkoutCardHeader href={href} data-workout-row={workout.id} aria-describedby={describedBy} aside={formatDuration(workout.durationSec)}>
        {workout.title}
      </WorkoutCardHeader>
      <WorkoutCardMeta id={`workout-meta-${workout.id}`}>
        {peakZone ? <span>{peakZone}</span> : null}{workout.publishedAt ? <>{' '}<span className="text-[var(--brand)]">Public</span></> : null}{hasDraft ? <>{' '}<span className="text-[var(--status-warning)]">Unsaved changes</span></> : null}
      </WorkoutCardMeta>
      {lead ? <WorkoutCardSummary>{lead}</WorkoutCardSummary> : null}
      <WorkoutCardFooter
        id={`workout-metrics-${workout.id}`}
        metrics={[
          { label: 'TSS', value: workout.tss },
          ...(workout.intensityFactor === null ? [] : [{ label: 'IF', value: workout.intensityFactor.toFixed(2) }]),
        ]}
        actions={<MyWorkoutMenu id={workout.id} name={workout.title} disabled={disabled} onOpen={onMenuOpen} onEdit={onEdit} onDelete={onDelete} isPublic={Boolean(workout.publishedAt)} onVisibility={onVisibility} />}
      />
    </WorkoutCard>
  );
}

function catalogSourceOf(customization: { slug?: string; name: string } | null) {
  return customization?.slug ? { slug: customization.slug, name: customization.name } : null;
}

function draftForWorkout(workout: WorkoutRecord | null, ftp: number | null) {
  return workout ? openCreatorDraft(
    createSessionEditorDraftFromPersisted('create', { ...workout, date: null, scheduledDate: null }),
    workout.structureJson, ftp ?? 250,
  ) : createNewDraft();
}

function createNewDraft(): CreatorDraft {
  return { title: '', summary: '', items: templates[0].items(), auto: true };
}

function recoveryPayload(draft: CreatorDraft, requestKey: string, catalogSource: ReturnType<typeof catalogSourceOf>, dirty: boolean) {
  if (!dirty) return '';
  try {
    return JSON.stringify({ draft: creatorSessionDraft(draft), structureJson: serializeCreatorTree(draft), requestKey, catalogSource });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return '';
  }
}
