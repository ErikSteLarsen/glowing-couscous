import type { Metadata } from 'next';
import { ActionLink, EmptyState, PageShell } from '@/components/ui';

export const metadata: Metadata = { title: 'Workout not found' };

/** A missing id and someone else's workout read the same, so nothing about another account leaks. */
export default function SessionNotFound() {
  return (
    <PageShell size="wide">
      <EmptyState
        title="Workout not found"
        description="It may have been removed, or the link is wrong. Your workouts are in your Calendar, and finished ones are in My activities."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <ActionLink href="/athlete/calendar">Go to Calendar</ActionLink>
            <ActionLink href="/athlete/activity" tone="secondary">Go to My activities</ActionLink>
          </div>
        }
      />
    </PageShell>
  );
}
