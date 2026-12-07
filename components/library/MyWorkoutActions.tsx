'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarPlus, Ellipsis, Globe, Link2, Lock, Pencil, Trash2 } from 'lucide-react';
import { ShareLinkResult, useShareLink } from '@/components/ShareLinkButton';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/tempobuilder/Menu';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { dangerTextClassName, iconButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { ReturnHereLink } from '@/components/ReturnHereLink';
import { ScheduleLink, startTriggerClassName, SwimStartNote } from '@/components/library/LibraryWorkoutActions';
import { editWorkoutHref, myWorkoutsHref } from '@/lib/athlete-workouts-navigation';
import { getCalendarPlacementHref } from '@/lib/calendar-navigation';
import { canStartWorkout } from '@/lib/workout-start';

type Share = ReturnType<typeof useShareLink>;

export function myWorkoutScheduleHref(id: number) {
  return getCalendarPlacementHref(`workout:${id}`);
}

function confirmDeleteWorkout(title: string) {
  const workoutName = title.trim() || 'this workout';
  return window.confirm(`Delete "${workoutName}" from My workouts? This can’t be undone. Workouts already on your Calendar stay.`);
}

/**
 * Shares a saved workout in Community or makes it private, after confirming a share.
 * Resolves to an error message, `null` on success, or `'cancelled'`.
 */
export async function changeWorkoutVisibility(id: number, title: string, makePublic: boolean): Promise<string | null | 'cancelled'> {
  const workoutName = title.trim() || 'this workout';
  if (makePublic && !window.confirm(`Make "${workoutName}" public?\n\nEvery TempoBuilder athlete can see it in Community and save their own copy, including its title, description, blocks and block notes. It shows your first name and last initial. Changes you save later are shared too.\n\nYou can make it private again; copies others saved stay theirs.`)) return 'cancelled';
  try {
    const response = await fetch(`/api/athlete/workouts/${id}/visibility`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ public: makePublic }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    return response.ok ? null : payload.error ?? 'Could not change who can see this workout. Try again.';
  } catch {
    return 'Could not reach TempoBuilder. Check your connection and try again.';
  }
}

/**
 * The ⋯ menu for a saved workout: the owned counterpart of `LibraryWorkoutMenu`.
 * Edit replaces Customize; share link and delete exist only for workouts you own.
 */
export function MyWorkoutMenu({ id, name, share, disabled = false, onOpen, onEdit, onDelete, showEdit = true, showSchedule = false, isPublic = false, onVisibility }: {
  id: number;
  name: string;
  share: Share;
  isPublic?: boolean;
  /** Make public or private; without it the menu has no visibility item. */
  onVisibility?: (makePublic: boolean) => void;
  disabled?: boolean;
  onOpen?: () => void;
  /** Opens the editor in place; without it, Edit links to the editor page. */
  onEdit?: () => void;
  onDelete: () => void;
  showEdit?: boolean;
  showSchedule?: boolean;
}) {
  return (
    <Menu onOpenChange={(open) => { if (open) onOpen?.(); }}>
      <MenuTrigger disabled={share.isPending || disabled} aria-label={`More options for ${name}`} className={`${iconButtonClassName} max-md:size-11`}>
        <Ellipsis aria-hidden="true" size={18} strokeWidth={1.8} />
      </MenuTrigger>
      <MenuContent align="end">
        {showEdit ? (
          onEdit
            ? <MenuItem onSelect={onEdit}><Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Edit</MenuItem>
            : <MenuItem render={<Link href={editWorkoutHref(id)} prefetch={false} />}><Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Edit</MenuItem>
        ) : null}
        {showSchedule ? (
          <MenuItem render={<ReturnHereLink href={myWorkoutScheduleHref(id)} prefetch={false} />}>
            <CalendarPlus aria-hidden="true" size={16} strokeWidth={1.6} />Add to Calendar
          </MenuItem>
        ) : null}
        <MenuItem onSelect={share.createLink}>
          <Link2 aria-hidden="true" size={16} strokeWidth={1.8} />Create share link
        </MenuItem>
        {onVisibility ? (
          isPublic
            ? <MenuItem onSelect={() => onVisibility(false)}><Lock aria-hidden="true" size={16} strokeWidth={1.8} />Make private</MenuItem>
            : <MenuItem onSelect={() => onVisibility(true)}><Globe aria-hidden="true" size={16} strokeWidth={1.8} />Make public…</MenuItem>
        ) : null}
        <MenuItem destructive onSelect={onDelete}>
          <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />Delete workout…
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** Detail page actions, laid out like `LibraryWorkoutActions`: Start workout, Add to Calendar, Edit and ⋯. */
export function MyWorkoutActions({ id, name, sport, durationSec, hasSteps, isPublic }: { id: number; name: string; sport: string; durationSec: number; hasSteps: boolean; isPublic: boolean }) {
  const workout = { title: name, durationSec, sport, status: 'planned', hasSteps };
  const router = useRouter();
  const share = useShareLink('session', id);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState('');

  function deleteWorkout() {
    if (!confirmDeleteWorkout(name)) return;
    setError('');
    startTransition(async () => {
      try {
        const response = await fetch(`/api/athlete/workouts/${id}`, { method: 'DELETE' });
        const payload = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) {
          setError(payload.error ?? 'Could not delete this workout. Try again.');
          return;
        }
        router.replace(myWorkoutsHref(sport));
        router.refresh();
      } catch {
        setError('Could not reach TempoBuilder. Check your connection and try again.');
      }
    });
  }

  function changeVisibility(makePublic: boolean) {
    setError('');
    startTransition(async () => {
      const result = await changeWorkoutVisibility(id, name, makePublic);
      if (result === 'cancelled') return;
      if (result) { setError(result); return; }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <WorkoutStartChooser
          workout={workout}
          source={{ kind: 'workout', id, from: null }}
          triggerClassName={startTriggerClassName}
        />
        <ScheduleLink href={myWorkoutScheduleHref(id)} primary={!canStartWorkout(workout)} />
        <Link href={editWorkoutHref(id, 'detail')} className={`${secondaryButtonClassName} max-md:min-h-11`}>
          <Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Edit
        </Link>
        <MyWorkoutMenu id={id} name={name} share={share} disabled={isPending} showEdit={false} onDelete={deleteWorkout} isPublic={isPublic} onVisibility={changeVisibility} />
      </div>
      {sport === 'SWIMMING' ? <SwimStartNote /> : null}
      {isPending ? <p role="status" className="text-sm text-[var(--text-secondary)]">Saving…</p> : null}
      {isPublic ? <p className="text-sm text-[var(--text-secondary)]">Public: other athletes can see this workout in Community and save a copy. Changes you save are shared too.</p> : null}
      {error ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
      {share.message || share.shareUrl ? <div className="max-w-xl space-y-2"><ShareLinkResult share={share} showAudience /></div> : null}
    </div>
  );
}
