'use client';

import { Component, lazy, Suspense, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

import { formatWorkoutTarget } from '@/lib/workout-target-resolution';
import {
  Badge,
  compactSecondaryButtonClassName,
  dangerButtonClassName,
  dangerTextClassName,
  formFieldClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  Surface,
  successTextClassName,
  PageShell,
  TopBar,
} from '@/components/ui';
import { formatDuration } from '@/lib/format-duration';
import {
  serializeSessionEditorDraft,
  validateSessionEditorDraft,
  type SessionEditorDraft,
} from '@/lib/session-editor';
import {
  createSessionEditorDraftFromSharedProjection,
  createSharePath,
  type SharedWorkoutProjection,
  type ShareLinkAction,
} from '@/lib/share-link';
import { getSportLabel } from '@/lib/sport';
import type { PerformanceProfile } from '@/lib/performance-profile';
import { getCalendarPlacementHref } from '@/lib/calendar-navigation';

// The builder only mounts in the editor, so it loads on demand. React caches a
// rejected lazy import, so a failed download makes a fresh lazy component on retry.
function loadWorkoutBuilder() {
  return lazy(() =>
    import('@/components/WorkoutBuilder').then(({ WorkoutBuilder }) => ({ default: WorkoutBuilder })),
  );
}

class EditorLoadBoundary extends Component<{ onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
        <p>Could not load the workout editor. Check your connection and try again.</p>
        <button
          type="button"
          className={secondaryButtonClassName}
          onClick={() => { this.setState({ failed: false }); this.props.onRetry(); }}
        >
          Try again
        </button>
      </div>
    );
  }
}

// Add a shared workout to the Calendar (a copy in My workouts, placed with the
// Calendar's Add workout dialog), save it to My workouts after editing, or save
// it as a training plan. Signing in comes back to this page with the action to
// continue (see lib/share-link.ts): `planner` returns to the preview, `edit`
// opens the editor for your own copy.
type ShareCopyAction = 'library' | 'template';

export function ShareLandingClient({
  token,
  projection,
  isSignedIn,
  performanceProfile = null,
  ownerDeleted = false,
  openEditor = false,
}: {
  token: string;
  projection: SharedWorkoutProjection;
  isSignedIn: boolean;
  performanceProfile?: PerformanceProfile | null;
  ownerDeleted?: boolean;
  /** Back from sign-in through "Sign in to edit your own copy": open the editor straight away. */
  openEditor?: boolean;
}) {
  const router = useRouter();
  const [action, setAction] = useState<ShareCopyAction | null>(() => (openEditor && isSignedIn ? 'library' : null));
  const [draft, setDraft] = useState<SessionEditorDraft>(() => createSessionEditorDraftFromSharedProjection(projection));
  const [WorkoutBuilder, setWorkoutBuilder] = useState(loadWorkoutBuilder);
  const [message, setMessage] = useState('');
  const [builderInputError, setBuilderInputError] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<'success' | 'danger'>('success');
  const [isPending, startTransition] = useTransition();
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  /** Sends a signed-out visitor to sign in first; true when it can go on. */
  function ensureAccount(continueAction?: ShareLinkAction) {
    const callbackPath = createSharePath(token, continueAction);
    if (!isSignedIn) {
      router.push(`/login?callbackUrl=${encodeURIComponent(callbackPath)}`);
      return false;
    }
    return true;
  }

  /**
   * Save the shared workout as it is to My workouts, then open the Calendar's
   * Add workout dialog on it. Cancel there comes back here.
   */
  function addToCalendar() {
    if (isPending || !ensureAccount('planner')) return;
    startTransition(async () => {
      try {
        setMessage('');
        const response = await fetch('/api/share-links/intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, action: 'library', draft: serializeSessionEditorDraft(createSessionEditorDraftFromSharedProjection(projection)) }),
        });
        const payload = await response.json().catch(() => ({})) as { error?: string; sessionIds?: number[] };
        const workoutId = payload.sessionIds?.[0];
        if (!response.ok || !workoutId) {
          setMessageTone('danger');
          setMessage(payload.error ?? 'Could not add this workout. Try again.');
          return;
        }
        router.push(getCalendarPlacementHref(`workout:${workoutId}`, { back: createSharePath(token) }));
      } catch {
        setMessageTone('danger');
        setMessage('Could not reach TempoBuilder. Check your connection and try again.');
      }
    });
  }

  function beginAction(nextAction: ShareCopyAction) {
    if (isPending || !ensureAccount(nextAction === 'library' ? 'edit' : undefined)) return;

    setAction(nextAction);
    setDraft(createSessionEditorDraftFromSharedProjection(projection));
    setMessage('');
    setIsDirty(false);
    setConfirmDiscard(false);
  }

  function closeEditor() {
    if (isPending) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    setAction(null);
    setMessage('');
  }

  function save() {
    if (!action || isPending) return;
    const validationError = builderInputError ?? validateSessionEditorDraft(draft);
    if (validationError) {
      setMessageTone('danger');
      setMessage(validationError);
      return;
    }

    startTransition(async () => {
      try {
        setMessage('');
        const response = await fetch('/api/share-links/intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, action, draft: serializeSessionEditorDraft(draft) }),
        });
        const payload = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) {
          setMessageTone('danger');
          setMessage(payload.error ?? 'Could not save this workout. Try again.');
          return;
        }

        setMessageTone('success');
        setMessage(savedMessage(action));
        router.push(savedDestination(action));
        router.refresh();
      } catch {
        setMessageTone('danger');
        setMessage('Could not reach TempoBuilder. Your changes are still here. Check your connection and save again.');
      }
    });
  }

  return (
    <main id="main">
      <PageShell size="wide" className="max-w-[1180px]">
        <TopBar
          title={projection.title || 'Shared workout'}
          description={ownerDeleted ? 'Shared by a deleted account. Anyone with the link can still see this workout.' : 'A view-only copy. Anyone with this link can see it.'}
        />

        {!action ? (
          <>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <Surface className="space-y-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Badge tone="brand">{getSportLabel(projection.sport)}</Badge>
                  <Badge>{formatDuration(projection.metrics.durationSec)}</Badge>
                  <Badge>{projection.metrics.tss}&nbsp;TSS</Badge>
                </div>
                <p className="text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                  {projection.summary || 'A workout shared from TempoBuilder.'}
                </p>
                <div className="space-y-3">
                  <h2 className="text-base font-medium text-[var(--text)]">Blocks</h2>
                  {projection.blocks.map((block, index) => (
                    <div key={`${block.kind}-${index}`} className="rounded-[12px] border border-[var(--border)] bg-[var(--field-surface)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold capitalize text-[var(--text)]">
                            {block.kind}{block.skipped ? ' – skipped' : ''}
                          </p>
                          {block.note ? <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{block.note}</p> : null}
                        </div>
                        <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                          {formatDuration(block.durationSec)}{block.reps ? `\u00A0– ${block.reps} reps` : ''}
                        </span>
                      </div>
                      {block.target ? (
                        <p className="mt-3 text-[12px] text-[var(--text-secondary)]">
                          Target: {formatWorkoutTarget(block.target)}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </Surface>

              <Surface className="flex flex-col justify-between gap-6">
                <div>
                  <h2 className="text-base font-medium text-[var(--text)]">Save your own copy</h2>
                  <p className="mt-2 text-sm leading-[1.55] text-[var(--text-secondary)]">
                    Put it on a day in your Calendar, or edit your own copy first.
                  </p>
                </div>
                <div className="grid gap-3">
                  <button type="button" className={primaryButtonClassName} disabled={isPending} onClick={addToCalendar}>
                    {isPending ? 'Adding…' : 'Add to Calendar'}
                  </button>
                  <p className="-mt-1 text-[13px] text-[var(--text-muted)]">Saves a copy to My workouts and lets you pick the day.</p>
                  {isSignedIn ? (
                    <>
                      <button type="button" className={compactSecondaryButtonClassName} disabled={isPending} onClick={() => beginAction('library')}>
                        Edit and save to My workouts
                      </button>
                      <button type="button" className={compactSecondaryButtonClassName} disabled={isPending} onClick={() => beginAction('template')}>
                        Save as a training plan
                      </button>
                    </>
                  ) : (
                    <button type="button" className={compactSecondaryButtonClassName} disabled={isPending} onClick={() => beginAction('library')}>
                      Sign in to edit your own copy
                    </button>
                  )}
                  {message && messageTone === 'danger' ? <p role="alert" className={dangerTextClassName}>{message}</p> : null}
                </div>
              </Surface>
            </div>
          </>
        ) : (
          <Surface className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-medium text-[var(--text)]">
                  {editorTitle(action)}
                </h2>
              </div>
              <button type="button" className={compactSecondaryButtonClassName} onClick={closeEditor} disabled={isPending}>
                Back to preview
              </button>
            </div>
            {confirmDiscard ? (
              <div role="alert" className="space-y-3 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-tint)] p-4">
                <p className="text-sm text-[var(--text)]">Discard your changes to this copy?</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className={secondaryButtonClassName} disabled={isPending} onClick={() => setConfirmDiscard(false)}>Keep editing</button>
                  <button type="button" className={dangerButtonClassName} disabled={isPending} onClick={() => { setAction(null); setIsDirty(false); setConfirmDiscard(false); setMessage(''); }}>Discard changes</button>
                </div>
              </div>
            ) : null}
            <EditorLoadBoundary onRetry={() => setWorkoutBuilder(loadWorkoutBuilder)}>
              <Suspense fallback={
                <p role="status" className="flex min-h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
                  Loading workout editor…
                </p>
              }>
                <fieldset disabled={isPending} className="min-w-0">
                  <WorkoutBuilder
                    key={action}
                    draft={draft}
                    onChange={(next) => { setDraft(next); setIsDirty(true); setMessage(''); }}
                    summaryPlaceholder="Notes"
                    onInputErrorChange={setBuilderInputError}
                    performanceProfile={performanceProfile}
                  />
                </fieldset>
              </Suspense>
            </EditorLoadBoundary>
            <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3">
              <button type="button" className={primaryButtonClassName} onClick={save} disabled={isPending || confirmDiscard}>
                {isPending ? 'Saving…' : saveLabel(action)}
              </button>
              {message ? <p role={messageTone === 'success' ? 'status' : 'alert'} className={messageTone === 'success' ? successTextClassName : dangerTextClassName}>{message}</p> : null}
            </div>
            <label className="block space-y-2">
              <span className="text-xs text-[var(--text-muted)]">Shared version</span>
              <input className={formFieldClassName} value="Later changes by the owner won’t change your copy." readOnly />
            </label>
          </Surface>
        )}
      </PageShell>
    </main>
  );
}

function editorTitle(action: ShareCopyAction) {
  return action === 'library' ? 'Edit before saving to My workouts' : 'Edit before saving as a training plan';
}

function saveLabel(action: ShareCopyAction) {
  return action === 'library' ? 'Save to My workouts' : 'Save as a training plan';
}

function savedMessage(action: ShareCopyAction) {
  return action === 'library' ? 'Workout saved to My workouts.' : 'Saved to My workouts and as a new training plan.';
}

function savedDestination(action: ShareCopyAction) {
  return action === 'library' ? '/athlete/workouts' : '/athlete/templates';
}
