'use client';

import { AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@ui-sdk/react/alert-dialog';
import type { ComponentProps } from 'react';
import { SportBadge } from '@/components/tempobuilder/SportBadge';
import { centeredDialogClassName, compactPrimaryButtonClassName, compactSecondaryButtonClassName, dangerTextClassName, dialogActionsClassName } from '@/components/ui';

/** How a plan's workout is shared along with the plan. */
export type SharedPlanWorkout = {
  key: string;
  title: string;
  sport: string;
  status: 'becomes-public' | 'already-public' | 'library' | 'snapshot';
};

const statusLabels: Record<SharedPlanWorkout['status'], string> = {
  'becomes-public': 'Becomes public',
  'already-public': 'Already public',
  library: 'Public library',
  snapshot: 'Saved in this plan',
};

/**
 * Confirms sharing a plan (or saving a shared plan with new workouts) and lists
 * every workout that other athletes will be able to see with it.
 */
export function PlanVisibilityDialogContent({ mode, planName, workouts, pending, error, onConfirm, finalFocus }: Pick<ComponentProps<typeof AlertDialogContent>, 'finalFocus'> & {
  mode: 'publish' | 'save';
  planName: string;
  workouts: SharedPlanWorkout[];
  pending: boolean;
  error?: string;
  onConfirm: () => void;
}) {
  const newlyPublic = workouts.filter(workout => workout.status === 'becomes-public').length;
  const workoutCount = `${newlyPublic} ${newlyPublic === 1 ? 'workout' : 'workouts'}`;
  return (
    <AlertDialogContent className={`${centeredDialogClassName} max-w-lg space-y-4`} finalFocus={finalFocus}>
      <div className="space-y-2">
        <AlertDialogTitle className="text-base font-medium text-[var(--text)]">
          {mode === 'publish' ? `Make “${planName}” public?` : `Share ${workoutCount} with “${planName}”?`}
        </AlertDialogTitle>
        <AlertDialogDescription className="text-sm leading-6 text-[var(--text-secondary)]">
          {mode === 'publish'
            ? 'Every TempoBuilder athlete can see this plan in Community and save their own copy: its name, purpose or notes, and each workout’s title, description, blocks and block notes. It shows your first name and last initial. A shared plan shares its workouts too:'
            : 'This plan is public, so the workouts you added are shared with it, including their descriptions and block notes. Other athletes can see them in Community:'}
        </AlertDialogDescription>
      </div>
      <ul aria-label="Workouts shared with this plan" className="max-h-64 divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)]">
        {workouts.map(workout => (
          <li key={workout.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2"><SportBadge sport={workout.sport} /><span className="truncate text-[var(--text)]">{workout.title}</span></span>
            <span className={`shrink-0 text-xs ${workout.status === 'becomes-public' ? 'font-medium text-[var(--brand)]' : 'text-[var(--text-muted)]'}`}>{statusLabels[workout.status]}</span>
          </li>
        ))}
      </ul>
      <p className="text-[13px] leading-5 text-[var(--text-muted)]">
        Changes you save later are shared too. Making the plan private again keeps its workouts public; make them private from Workouts. Copies others saved stay theirs.
      </p>
      {error ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
      <div className={dialogActionsClassName}>
        <AlertDialogClose className={`${compactSecondaryButtonClassName} max-md:min-h-11`} disabled={pending}>
          {mode === 'publish' ? 'Keep private' : 'Keep editing'}
        </AlertDialogClose>
        <button type="button" className={`${compactPrimaryButtonClassName} max-md:min-h-11`} disabled={pending} onClick={onConfirm}>
          {pending ? 'Saving…' : mode === 'save' ? 'Save and share workouts' : newlyPublic ? `Make plan and ${workoutCount} public` : 'Make plan public'}
        </button>
      </div>
    </AlertDialogContent>
  );
}
