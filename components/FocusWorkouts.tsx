'use client';

import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Bike } from 'lucide-react';
import { LibraryBrowser } from '@/components/library/LibraryBrowser';
import { CommunityWorkoutsBrowser, describeCommunityWorkout, type CommunityWorkout } from '@/components/library/CommunityWorkoutsBrowser';
import { useCollectionQuery } from '@/components/library/useCollectionQuery';
import { WorkoutSportChooser } from '@/components/library/WorkoutSportChooser';
import { SwitchTabs } from '@/components/tempobuilder/SwitchTabs';
import { WorkoutLibraryClient } from '@/components/WorkoutLibraryClient';
import { secondaryButtonClassName, TopBar } from '@/components/ui';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';
import { athleteWorkoutsHref, myWorkoutHref, resolveWorkoutTab, type WorkoutTab } from '@/lib/athlete-workouts-navigation';
import { countCatalogBySport, countCollectionBySport, emptySportCounts, parseCatalogQuery, switchCatalogSport, toWorkoutSport, type CatalogEntry, type WorkoutSport } from '@/lib/workout-catalog/query';

const labels = {
  mine: { title: 'My workouts', hint: 'Workouts you’ve saved. Open one to start, schedule or edit it.' },
  library: { title: 'Public library', hint: 'Ready-made workouts. Customize one to save your own version.' },
  community: { title: 'Community', hint: 'Workouts other athletes share. Save a copy to My workouts to start, schedule or change it.' },
} satisfies Record<WorkoutTab, { title: string; hint: string }>;

type Props = Omit<ComponentProps<typeof WorkoutLibraryClient>, 'listIntro' | 'collections' | 'designDirection' | 'workoutHref'> & {
  catalogEntries: CatalogEntry[] | null;
  /** Workouts other athletes share; shown with the library. */
  communityWorkouts: CommunityWorkout[];
};

export function FocusWorkouts({ catalogEntries, communityWorkouts, ...libraryProps }: Props) {
  const searchParams = useSearchParams();
  const tab = resolveWorkoutTab(searchParams.get('tab'), libraryProps.workouts.length);
  const [query, updateQuery] = useCollectionQuery(parseCatalogQuery(new URLSearchParams(searchParams)), tab);
  // Tab counts and workout lists use the sport selected for the page.
  const sportCounts: Record<WorkoutTab, Record<WorkoutSport, number>> = {
    mine: countOwnedBySport(libraryProps.workouts),
    library: catalogEntries ? countCatalogBySport(catalogEntries) : emptySportCounts(),
    community: countCollectionBySport(communityWorkouts, (workout) => describeCommunityWorkout(workout, undefined)),
  };
  const tabs = (['mine', 'library', 'community'] satisfies WorkoutTab[]).map((id) => ({
    id,
    title: labels[id].title,
    count: sportCounts[id][query.sport],
  }));

  function selectTab(next: WorkoutTab, focus = false) {
    if (next !== tab) {
      const params = new URLSearchParams(window.location.search);
      params.set('tab', next);
      window.history.pushState(null, '', athleteWorkoutsHref(params));
    }
    if (focus) requestAnimationFrame(() => document.getElementById(`workout-tab-${next}`)?.focus());
  }

  const listIntro = ({ drafts }: { drafts: ReactNode }) => (
    <>
      <div className="mb-6">
        <TopBar
          title="Workouts"
          actions={(
            <Link href={FREE_RIDE_PATH} className={`${secondaryButtonClassName} max-md:min-h-11`}>
              <Bike aria-hidden="true" size={16} strokeWidth={1.8} />
              Free ride
            </Link>
          )}
          titleAside={catalogEntries ? (
            <WorkoutSportChooser
              sport={query.sport}
              counts={sportCounts[tab]}
              showOther={sportCounts.mine.OTHER > 0}
              onChange={(sport) => updateQuery(switchCatalogSport(query, sport))}
            />
          ) : null}
          description={catalogEntries
            ? 'Your saved workouts, ready-made ones, and workouts other athletes share.'
            : 'Workouts you can reuse. Adding one to your Calendar puts a copy there, so this version stays as it is.'}
        />
      </div>
      {catalogEntries ? null : <div className="flex justify-end empty:hidden">{drafts}</div>}
      {catalogEntries ? <div className="mb-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SwitchTabs
            idPrefix="workout"
            label="Workout collections"
            tabs={tabs}
            selected={tab}
            onSelect={selectTab}
            describedBy="workout-tab-hint"
          />
          {drafts}
        </div>
        <p id="workout-tab-hint" className="text-sm text-[var(--text-secondary)]">{labels[tab].hint}</p>
      </div> : null}
    </>
  );

  return (
    <main className="study-workouts study-workouts--nocturne">
      <WorkoutLibraryClient
        {...libraryProps}
        designDirection="nocturne"
        listIntro={listIntro}
        workoutHref={catalogEntries ? myWorkoutHref : null}
        collections={catalogEntries ? {
          tab,
          onBrowse: () => selectTab('library', true),
          onShowMine: () => selectTab('mine'),
          query,
          onQueryChange: updateQuery,
          otherPanels: [{
            id: 'library',
            content: ({ newWorkout }) => <LibraryBrowser entries={catalogEntries} query={query} onChange={updateQuery} action={newWorkout} />,
          }, {
            id: 'community',
            content: ({ newWorkout }) => <CommunityWorkoutsBrowser workouts={communityWorkouts} performanceProfile={libraryProps.performanceProfile ?? null} query={query} onChange={updateQuery} action={newWorkout} />,
          }],
        } : null}
      />
    </main>
  );
}

function countOwnedBySport(workouts: readonly { sport: string }[]) {
  const counts = emptySportCounts();
  for (const workout of workouts) counts[toWorkoutSport(workout.sport)] += 1;
  return counts;
}
