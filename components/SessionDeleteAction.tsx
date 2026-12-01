'use client';

import { useState } from 'react';
import { AlertDialog, AlertDialogTrigger } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';
import { useRouter } from 'next/navigation';
import { dangerButtonClassName, dangerTextClassName } from '@/components/ui';

export function SessionDeleteAction({
  sessionId,
  title,
  returnHref,
  onDeleted,
  disabled = false,
  open,
  onOpenChange,
}: {
  sessionId: number;
  title: string;
  returnHref?: string;
  /** Called after removal with a token for Undo (null when the server could not issue one). */
  onDeleted?: (title: string, undoToken: string | null) => void;
  disabled?: boolean;
  /** Controlled from another control, such as a menu item; no trigger is rendered. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const controlled = open !== undefined;
  const isOpen = controlled ? open : uncontrolledOpen;
  const setIsOpen = (next: boolean) => {
    if (!controlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState('');

  async function removeSession() {
    setIsPending(true);
    setError('');
    try {
      const response = await fetch(`/api/athlete/planner/sessions/${sessionId}`, { method: 'DELETE' });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const reason = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : 'Could not remove this workout.';
        setError(reason);
        return;
      }

      setIsOpen(false);
      const undoToken = payload && typeof payload === 'object' && 'undoToken' in payload && typeof payload.undoToken === 'string' ? payload.undoToken : null;
      if (onDeleted) onDeleted(title, undoToken);
      else if (returnHref) router.replace(returnHref);
      else router.refresh();
    } catch {
      setError('Could not reach TempoBuilder. Check your connection and try again.');
    } finally {
      setIsPending(false);
    }
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={(open, details) => {
      if (isPending) { details.cancel(); return; }
      setError('');
      setIsOpen(open);
    }}>
      {controlled ? null : (
        <AlertDialogTrigger className={dangerButtonClassName} disabled={disabled}>
          Remove workout
        </AlertDialogTrigger>
      )}
      {error && !isOpen ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
      <ConfirmationDialogContent
        title="Remove this workout?"
        description={onDeleted ? `“${title}” will be removed from your Calendar. You can undo this straight after.` : `“${title}” will be removed from your Calendar. This can’t be undone.`}
        cancelLabel="Keep workout"
        confirmLabel={isPending ? 'Removing…' : 'Remove workout'}
        pending={isPending}
        error={error}
        onConfirm={() => void removeSession()}
      />
    </AlertDialog>
  );
}
