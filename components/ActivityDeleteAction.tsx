'use client';

import { useState } from 'react';
import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { useRouter } from 'next/navigation';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';

/**
 * Confirms and deletes a recorded, imported or hand-logged activity, opened from a menu item.
 * An activity on its own leaves the Calendar with it; one matched to a planned workout puts that plan back.
 */
export function ActivityDeleteAction({
  activityId,
  title,
  restoresPlan,
  rideTitle,
  leavesCalendar,
  returnHref,
  open,
  onOpenChange,
}: {
  activityId: number;
  title: string;
  restoresPlan: boolean;
  rideTitle?: string;
  leavesCalendar?: boolean;
  /** Where to go once an activity-only entry is gone. A restored plan stays on this page. */
  returnHref: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState('');

  async function deleteActivity() {
    setIsPending(true);
    setError('');
    try {
      const response = await fetch(`/api/athlete/activities/${activityId}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => null) as { error?: string; deletedSession?: boolean } | null;
      if (!response.ok) {
        setError(payload?.error ?? 'Could not delete this activity. Try again.');
        return;
      }
      onOpenChange(false);
      if (payload?.deletedSession || leavesCalendar) router.replace(returnHref);
      router.refresh();
    } catch {
      setError('Could not reach TempoBuilder. Check your connection and try again.');
    } finally {
      setIsPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next, details) => {
      if (isPending) { details.cancel(); return; }
      setError('');
      onOpenChange(next);
    }}>
      <ConfirmationDialogContent
        title="Delete this activity?"
        description={rideTitle
          ? `The entire ride “${rideTitle}” and its workout results are deleted. Scheduled workouts return to their previous dates and statuses. This can’t be undone.`
          : restoresPlan
          ? `What you recorded for “${title}” is deleted, and the planned workout goes back to not done. This can’t be undone.`
          : `“${title}” is removed from your activities and Calendar. This can’t be undone.`}
        cancelLabel="Keep activity"
        confirmLabel={isPending ? 'Deleting…' : 'Delete activity'}
        pending={isPending}
        error={error}
        onConfirm={() => void deleteActivity()}
      />
    </AlertDialog>
  );
}
