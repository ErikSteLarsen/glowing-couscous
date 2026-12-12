'use client';

import { useState, type ReactNode } from 'react';
import { Download, Ellipsis, Trash2 } from 'lucide-react';
import { ActivityDeleteAction } from '@/components/ActivityDeleteAction';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/tempobuilder/Menu';
import { iconButtonClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/**
 * Header link to the completion form. The form sits beside the overview on wide screens
 * and under it on narrow ones, so this scrolls to it and moves focus into the note.
 * Without JavaScript the hash link still jumps to the section.
 */
export function LogCompletionLink({ tone }: { tone: 'primary' | 'secondary' }) {
  return (
    <a
      href="#session-outcome"
      className={tone === 'primary' ? primaryButtonClassName : secondaryButtonClassName}
      onClick={(event) => {
        const section = document.getElementById('session-outcome');
        if (!section) return;
        event.preventDefault();
        section.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        const field = section.querySelector<HTMLElement>('#session-notes') ?? section;
        if (field === section) section.setAttribute('tabindex', '-1');
        field.focus({ preventScroll: true });
        window.history.replaceState(null, '', '#session-outcome');
      }}
    >
      Mark as done
    </a>
  );
}

/**
 * The session's visible main action plus one ⋯ menu for everything else it allows.
 * Each menu entry is passed only when the server's rights rules allow it.
 */
export function SessionHeaderActions({
  sessionId,
  title,
  primary,
  returnHref,
  downloadTcxHref = null,
  deleteActivity = null,
}: {
  sessionId: number;
  title: string;
  primary?: ReactNode;
  returnHref: string;
  /** The recorded data as a .tcx file, for uploading to Strava or another app by hand. */
  downloadTcxHref?: string | null;
  /** A recorded ride the athlete can delete. */
  deleteActivity?: { id: number; restoresWorkout: boolean; rideTitle?: string; leavesSession?: boolean } | null;
}) {
  const [deleteActivityOpen, setDeleteActivityOpen] = useState(false);
  const hasMenu = Boolean(downloadTcxHref) || deleteActivity !== null;

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
      <div className="flex flex-wrap items-center gap-2 max-md:[&>:is(a,button)]:min-h-11">
        {primary}
        {hasMenu ? (
          <Menu>
            <MenuTrigger aria-label={`More actions for ${title}`} className={iconButtonClassName}>
              <Ellipsis aria-hidden="true" size={18} strokeWidth={1.8} />
            </MenuTrigger>
            <MenuContent align="end">
              {downloadTcxHref ? (
                <MenuItem render={<a href={downloadTcxHref} download />}>
                  <Download aria-hidden="true" size={16} strokeWidth={1.6} />Download .tcx file
                </MenuItem>
              ) : null}
              {deleteActivity !== null ? (
                <>
                  <MenuSeparator />
                  <MenuItem destructive onSelect={() => setDeleteActivityOpen(true)}>
                    <Trash2 aria-hidden="true" size={16} strokeWidth={1.6} />Delete activity
                  </MenuItem>
                </>
              ) : null}
            </MenuContent>
          </Menu>
        ) : null}
      </div>
      {deleteActivity ? (
        <ActivityDeleteAction activityId={deleteActivity.id} title={title} restoresWorkout={deleteActivity.restoresWorkout} rideTitle={deleteActivity.rideTitle} leavesSession={deleteActivity.leavesSession} returnHref={returnHref} open={deleteActivityOpen} onOpenChange={setDeleteActivityOpen} />
      ) : null}
    </div>
  );
}
