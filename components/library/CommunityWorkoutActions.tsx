'use client';

import Link from 'next/link';
import { useSaveCommunityWorkout } from '@/components/library/CommunityWorkoutsBrowser';
import { primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { customizeCommunityWorkoutHref, myWorkoutHref } from '@/lib/athlete-workouts-navigation';

/** A shared workout's page: save your own copy, or open the original when it's yours. */
export function CommunityWorkoutActions({ id, title, author, mine }: { id: number; title: string; author: string; mine: boolean }) {
  const saver = useSaveCommunityWorkout();
  if (mine) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-[var(--text-secondary)]">You share this workout. Other athletes see it as shown here.</p>
        <div><Link href={myWorkoutHref(id)} className={`${secondaryButtonClassName} max-md:min-h-11`}>Open in My workouts</Link></div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-[var(--text-secondary)]">Shared by {author}. Save a copy to ride or change it; your copy won’t change when theirs does.</p>
      <div className="flex flex-wrap gap-2">
        <Link href={customizeCommunityWorkoutHref(id)} className={`${secondaryButtonClassName} max-md:min-h-11`}>Customize</Link>
        <button type="button" disabled={saver.isPending || saver.isSaved(id)} className={`${primaryButtonClassName} max-md:min-h-11`} onClick={() => saver.save({ id, title })}>
          {saver.isPending ? 'Saving…' : saver.isSaved(id) ? 'Saved to My workouts' : 'Save to My workouts'}
        </button>
      </div>
      {saver.message}
    </div>
  );
}
