'use client';

import { useState, type ReactNode } from 'react';
import { Download, Ellipsis, Trash2 } from 'lucide-react';
import { ActivityDeleteAction } from '@/components/ActivityDeleteAction';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/tempobuilder/Menu';
import { iconButtonClassName } from '@/components/ui';

/**
 * The session's visible main action plus one ⋯ menu for everything else it allows.
 * Each menu entry is passed only when the server's rights rules allow it.
 */
export function SessionHeaderActions({
  title,
  primary,
  returnHref,
  downloadTcxHref = null,
  deleteActivity = null,
}: {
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
