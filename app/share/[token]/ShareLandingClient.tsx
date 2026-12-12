'use client';

import { useState, useTransition } from 'react';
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
import { LazyWorkoutBuilder } from '@/components/LazyWorkoutBuilder';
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
  const [editing, setEditing] = useState(openEditor && isSignedIn);
  const [draft, setDraft] = useState<SessionEditorDraft>(() => createSessionEditorDraftFromSharedProjection(projection));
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

  function beginEdit() {
    if (isPending || !ensureAccount('edit')) return;

    setEditing(true);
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
    setEditing(false);
    setMessage('');
  }

  function save() {
    if (!editing || isPending) return;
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
          body: JSON.stringify({ token, action: 'library', draft: serializeSessionEditorDraft(draft) }),
        });
        const payload = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) {
          setMessageTone('danger');
          setMessage(payload.error ?? 'Could not save this workout. Try again.');
          return;
        }

        setMessageTone('success');
        setMessage('Workout saved to My workouts.');
        router.push('/athlete/workouts');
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

        {!editing ? (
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
                    Save an editable copy to My workouts.
                  </p>
                </div>
                <div className="grid gap-3">
                  <button type="button" className={primaryButtonClassName} disabled={isPending} onClick={beginEdit}>
                    {isSignedIn ? 'Edit and save to My workouts' : 'Sign in to edit your own copy'}
                  </button>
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
                  Edit before saving to My workouts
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
                  <button type="button" className={dangerButtonClassName} disabled={isPending} onClick={() => { setEditing(false); setIsDirty(false); setConfirmDiscard(false); setMessage(''); }}>Discard changes</button>
                </div>
              </div>
            ) : null}
            <LazyWorkoutBuilder
              disabled={isPending}
              draft={draft}
              onChange={(next) => { setDraft(next); setIsDirty(true); setMessage(''); }}
              summaryPlaceholder="Notes"
              onInputErrorChange={setBuilderInputError}
              performanceProfile={performanceProfile}
            />
            <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3">
              <button type="button" className={primaryButtonClassName} onClick={save} disabled={isPending || confirmDiscard}>
                {isPending ? 'Saving…' : 'Save to My workouts'}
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
