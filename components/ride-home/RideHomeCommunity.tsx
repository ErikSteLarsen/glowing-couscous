'use client';

import Link from 'next/link';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { useSaveCommunityWorkout } from '@/components/library/CommunityWorkoutsBrowser';
import { ghostButtonClassName } from '@/components/ui';
import { communityWorkoutHref } from '@/lib/athlete-workouts-navigation';
import { expandProfile } from '@/lib/compact-profile';
import { formatDuration } from '@/lib/format-duration';
import type { CommunityWorkoutCard } from '@/lib/workout-card';

export function RideHomeCommunity({ workouts }: { workouts: Array<CommunityWorkoutCard & { day: string | null; dateLabel: string | null }> }) {
  const saver = useSaveCommunityWorkout();
  const action = ghostButtonClassName('compact');

  if (!workouts.length) return <p className="text-sm text-[var(--text-muted)]">No shared workouts yet.</p>;

  return (
    <>
      {saver.message ? <div className="mb-3">{saver.message}</div> : null}
      <ul className="ride-home__workouts">
        {workouts.map((workout) => (
          <li key={workout.id} className="ride-home__workout">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium text-[var(--text)]">{workout.title}</p>
              <p className="data text-xs text-[var(--text-muted)]">
                {formatDuration(workout.durationSec)}{workout.dateLabel ? <> · <time className="whitespace-nowrap" dateTime={workout.day ?? undefined}>{workout.dateLabel}</time></> : null}
              </p>
            </div>
            {workout.profile.length > 0 ? <CatalogProfile
              steps={expandProfile(workout.profile)} idPrefix={`ride-home-community-${workout.id}`}
              label={`${workout.title} intensity profile`} className="ride-home__mini-profile"
            /> : null}
            <div className="ride-home__community-actions flex gap-1">
              <button type="button"
                aria-label={saver.isSaved(workout.id) ? `${workout.title} saved` : `Save ${workout.title}`}
                disabled={saver.isPending || saver.isSaved(workout.id)}
                onClick={() => saver.save(workout)} className={action}>
                {saver.isPending ? 'Saving…' : saver.isSaved(workout.id) ? 'Saved' : 'Save'}
              </button>
              <Link href={communityWorkoutHref(workout.id)} aria-label={`View ${workout.title}`} className={action}>View</Link>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
