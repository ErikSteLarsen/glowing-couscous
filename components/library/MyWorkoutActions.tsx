'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';
import { Ellipsis, Globe, Lock, Pencil, Trash2 } from 'lucide-react';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/tempobuilder/Menu';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { dangerTextClassName, iconButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { startTriggerClassName } from '@/components/library/LibraryWorkoutActions';
import { editWorkoutHref, myWorkoutsHref } from '@/lib/athlete-workouts-navigation';

export async function changeWorkoutVisibility(id: number, makePublic: boolean): Promise<string | null> {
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
 * Edit and delete apply to workouts you own.
 */
export function MyWorkoutMenu({ id, name, disabled = false, onOpen, onEdit, onDelete, showEdit = true, isPublic = false, onVisibility }: {
  id: number;
  name: string;
  isPublic?: boolean;
  /** Make public or private; without it the menu has no visibility item. */
  onVisibility?: (makePublic: boolean) => void;
  disabled?: boolean;
  onOpen?: () => void;
  /** Opens the editor in place; without it, Edit links to the editor page. */
  onEdit?: () => void;
  /** Resolves to an error message, or `null` once the workout is deleted. */
  onDelete: () => Promise<string | null>;
  showEdit?: boolean;
}) {
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const [publicOpen, setPublicOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const workoutName = name.trim() || 'this workout';
  return (
    <>
      <Menu onOpenChange={(open) => { if (open) onOpen?.(); }}>
        <MenuTrigger ref={menuTrigger} disabled={disabled} aria-label={`More options for ${name}`} className={`${iconButtonClassName} max-md:size-11`}>
          <Ellipsis aria-hidden="true" size={18} strokeWidth={1.8} />
        </MenuTrigger>
        <MenuContent align="end">
          {showEdit ? (
            onEdit
              ? <MenuItem onSelect={onEdit}><Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Edit</MenuItem>
              : <MenuItem render={<Link href={editWorkoutHref(id)} prefetch={false} />}><Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Edit</MenuItem>
          ) : null}
          {onVisibility ? (
            isPublic
              ? <MenuItem onSelect={() => onVisibility(false)}><Lock aria-hidden="true" size={16} strokeWidth={1.8} />Make private</MenuItem>
              : <MenuItem onSelect={() => setPublicOpen(true)}><Globe aria-hidden="true" size={16} strokeWidth={1.8} />Make public…</MenuItem>
          ) : null}
          <MenuItem destructive onSelect={() => setDeleteOpen(true)}>
            <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />Delete workout…
          </MenuItem>
        </MenuContent>
      </Menu>
      <AlertDialog open={publicOpen} onOpenChange={setPublicOpen}>
        <ConfirmationDialogContent
          title={`Make "${workoutName}" public?`}
          description={'Every TempoBuilder athlete can see it in Community and save their own copy, including its title, description, blocks and block notes. It shows your first name and last initial. Changes you save later are shared too.\n\nYou can make it private again; copies others saved stay theirs.'}
          finalFocus={() => menuTrigger.current}
          cancelLabel="Cancel"
          confirmLabel="Make public"
          onConfirm={() => { setPublicOpen(false); onVisibility?.(true); }}
        />
      </AlertDialog>
      <AlertDialog open={deleteOpen} onOpenChange={(open) => { if (deleting) return; setDeleteOpen(open); if (!open) setDeleteError(''); }}>
        <ConfirmationDialogContent
          title={`Delete "${workoutName}" from My workouts?`}
          description="This can’t be undone."
          finalFocus={() => menuTrigger.current}
          cancelLabel="Cancel"
          confirmLabel={deleting ? 'Deleting…' : 'Delete workout'}
          pending={deleting}
          error={deleteError}
          onConfirm={async () => {
            setDeleting(true);
            setDeleteError('');
            const error = await onDelete();
            setDeleting(false);
            if (error) { setDeleteError(error); return; }
            setDeleteOpen(false);
          }}
        />
      </AlertDialog>
    </>
  );
}

/** Detail page actions, laid out like `LibraryWorkoutActions`: Ride now, Edit and ⋯. */
export function MyWorkoutActions({ id, name, durationSec, hasSteps, isPublic, startImmediately }: { id: number; name: string; durationSec: number; hasSteps: boolean; isPublic: boolean; startImmediately?: boolean }) {
  const workout = { title: name, durationSec, status: 'planned', hasSteps };
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState('');

  async function deleteWorkout(): Promise<string | null> {
    setError('');
    try {
      const response = await fetch(`/api/athlete/workouts/${id}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) return payload.error ?? 'Could not delete this workout. Try again.';
      router.replace(myWorkoutsHref());
      router.refresh();
      return null;
    } catch {
      return 'Could not reach TempoBuilder. Check your connection and try again.';
    }
  }

  function changeVisibility(makePublic: boolean) {
    setError('');
    startTransition(async () => {
      const result = await changeWorkoutVisibility(id, makePublic);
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
          initialOpen={startImmediately}
        />
        <Link href={editWorkoutHref(id, 'detail')} className={`${secondaryButtonClassName} max-md:min-h-11`}>
          <Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Edit
        </Link>
        <MyWorkoutMenu id={id} name={name} disabled={isPending} showEdit={false} onDelete={deleteWorkout} isPublic={isPublic} onVisibility={changeVisibility} />
      </div>
      {isPending ? <p role="status" className="text-sm text-[var(--text-secondary)]">Saving…</p> : null}
      {isPublic ? <p className="text-sm text-[var(--text-secondary)]">Public: other athletes can see this workout in Community and save a copy. Changes you save are shared too.</p> : null}
      {error ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
    </div>
  );
}
