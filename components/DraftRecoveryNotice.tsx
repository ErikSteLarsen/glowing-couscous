'use client';

import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';
import { secondaryButtonClassName } from '@/components/ui';
import type { RecoveryDraft } from '@/lib/draft-recovery';

function draftLabel(draft: RecoveryDraft): string {
  switch (draft.surface) {
    case 'workout': return draft.resource === 'new' ? 'New workout' : 'Workout changes';
    case 'live': return 'Workout in progress';
    case 'look': return 'Rider and bike changes';
    case 'profile': return 'Profile changes';
  }
}

export function DraftRecoveryNotice({ candidates, status, onRestore, onDiscard, disabled = false }: {
  candidates: RecoveryDraft[]; status: 'idle' | 'kept' | 'unavailable';
  onRestore: (draft: RecoveryDraft) => void; onDiscard: (draft: RecoveryDraft) => void;
  disabled?: boolean;
}) {
  return <div className="space-y-3">
    {candidates.length ? <section aria-label="Unsaved changes" className="space-y-3 rounded-[10px] border border-[var(--border)] p-4">
      <h2 className="text-base font-semibold">Pick up where you left off</h2>
      <p className="text-sm text-[var(--text-secondary)]">These unsaved changes are only on this device. Restore them, check them, then save.</p>
      {candidates.map((draft) => <div key={`${draft.resource}:${draft.writer}`} className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">{draftLabel(draft)}&nbsp;– {new Date(draft.savedAt).toLocaleString()}</p>
        <div className="flex flex-wrap gap-3"><button type="button" disabled={disabled} className={secondaryButtonClassName} onClick={() => onRestore(draft)}>Restore</button><button type="button" disabled={disabled} className={secondaryButtonClassName} onClick={() => onDiscard(draft)}>Discard</button></div>
      </div>)}
    </section> : null}
    <DraftRecoveryStatus status={status} />
  </div>;
}

/** Where local recovery stands for the open form: kept on this browser, or unavailable. */
export function DraftRecoveryStatus({ status }: { status: 'idle' | 'kept' | 'unavailable' }) {
  if (status === 'idle') return null;
  return <p role="status" className="text-sm text-[var(--text-secondary)]">{status === 'kept' ? 'Your changes are backed up on this device until you save.' : 'TempoBuilder can’t back up your changes on this device. Save before you leave this page.'}</p>;
}

export function DraftLeaveConfirmation({ open, onCancel, onConfirm }: {
  open: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
      <ConfirmationDialogContent
        title="Leave and lose your changes?"
        description="TempoBuilder can’t back up your changes on this device."
        cancelLabel="Cancel"
        confirmLabel="Leave"
        onConfirm={onConfirm}
      />
    </AlertDialog>
  );
}
