'use client';

import type { ComponentProps, KeyboardEvent, ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { LibraryBrowser } from '@/components/library/LibraryBrowser';
import { CommunityWorkoutsBrowser, describeCommunityWorkout, type CommunityWorkout } from '@/components/library/CommunityWorkoutsBrowser';
import { useCollectionQuery } from '@/components/library/useCollectionQuery';
import { WorkoutSportChooser } from '@/components/library/WorkoutSportChooser';
import { WorkoutLibraryClient } from '@/components/WorkoutLibraryClient';
import { TopBar, getSwitchOptionClassName, switchTrackClassName } from '@/components/ui';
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
  // One sport for the whole page: counts, the tab badges and both lists follow it.
  const sportCounts: Record<WorkoutTab, Record<WorkoutSport, number>> = {
    mine: countOwnedBySport(libraryProps.workouts),
    library: catalogEntries ? countCatalogBySport(catalogEntries) : emptySportCounts(),
    community: countCollectionBySport(communityWorkouts, (workout) => describeCommunityWorkout(workout, undefined)),
  };
  const tabs = [
    { id: 'mine', count: sportCounts.mine[query.sport] },
    { id: 'library', count: sportCounts.library[query.sport] },
    { id: 'community', count: sportCounts.community[query.sport] },
  ] satisfies { id: WorkoutTab; count: number }[];

  function selectTab(next: WorkoutTab, focus = false) {
    if (next !== tab) {
      const params = new URLSearchParams(window.location.search);
      params.set('tab', next);
      window.history.pushState(null, '', athleteWorkoutsHref(params));
    }
    if (focus) requestAnimationFrame(() => document.getElementById(`workout-tab-${next}`)?.focus());
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const next = {
      ArrowLeft: (index + last) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[next].id, true);
  }

  const listIntro = ({ drafts }: { drafts: ReactNode }) => (
    <>
      <div className="mb-6">
        <TopBar
          title="Workouts"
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
          <div role="tablist" aria-label="Workout collections" className={`${switchTrackClassName} w-full sm:w-fit`}>
            {tabs.map(({ id, count }, index) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`workout-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`workout-panel-${id}`}
                aria-describedby={tab === id ? 'workout-tab-hint' : undefined}
                tabIndex={tab === id ? 0 : -1}
                onClick={() => selectTab(id)}
                onKeyDown={(event) => handleTabKey(event, index)}
                className={`${getSwitchOptionClassName(tab === id)} flex-1 gap-2 whitespace-nowrap min-h-11`}
              >
                {labels[id].title}
                <span className="data text-xs font-medium text-[var(--text-secondary)]">{count}</span>
              </button>
            ))}
          </div>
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
