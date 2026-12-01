'use client';

import { useDeferredValue, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CollectionControls, CollectionEmpty, sportWorkoutsLabel, type CollectionFilterKind, type CollectionQueryUpdate } from '@/components/library/CollectionToolbar';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { WorkoutCard, WorkoutCardFooter, WorkoutCardGrid, WorkoutCardHeader, WorkoutCardMeta, WorkoutCardProfile, WorkoutCardSummary } from '@/components/library/WorkoutCard';
import { SportBadge } from '@/components/tempobuilder/SportBadge';
import { compactSecondaryButtonClassName, dangerTextClassName, EmptyState, successTextClassName } from '@/components/ui';
import { communityWorkoutHref, myWorkoutHref } from '@/lib/athlete-workouts-navigation';
import { createCopyRequestKeys } from '@/lib/community-copy-keys';
import { formatDuration } from '@/lib/format-duration';
import { summarizeOwnedWorkout, type OwnedWorkoutRecord, type OwnedWorkoutSummary } from '@/lib/owned-workout-summary';
import type { PerformanceProfile } from '@/lib/performance-profile';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import { countCollectionBySport, filterCollection, toWorkoutSport, type CatalogQuery, type CollectionItem } from '@/lib/workout-catalog/query';

/** A workout another athlete shares; content only, never their notes or history. */
export type CommunityWorkout = OwnedWorkoutRecord & { author: string };

const communityFilters: readonly CollectionFilterKind[] = ['duration', 'tss', 'if'];

function summarizeCommunityWorkouts(workouts: readonly CommunityWorkout[], performanceProfile: PerformanceProfile | null) {
  return new Map(workouts.map((workout) => [workout.id, summarizeOwnedWorkout(workout, performanceProfile)]));
}

export function describeCommunityWorkout(workout: CommunityWorkout, summary: OwnedWorkoutSummary | undefined): CollectionItem {
  return {
    key: String(workout.id), name: workout.title, search: [workout.title, workout.summary ?? '', workout.author],
    sport: toWorkoutSport(workout.sport), bucket: summary?.bucket,
    durationSec: summary?.durationSec ?? 0, tss: summary?.tss ?? 0, intensityFactor: summary?.intensityFactor ?? null,
  };
}

/** POSTs a copy into My workouts; the result links to the new workout. */
export function useSaveCommunityWorkout() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ title: string; workoutId: number | null; error: string | null } | null>(null);
  const [copyKeys] = useState(() => createCopyRequestKeys('workout'));
  // Workouts copied on this page stay "Saved", so a late second click can't start another copy.
  const [savedIds, setSavedIds] = useState<ReadonlySet<number>>(new Set());
  const inFlight = useRef(false);
  function save(workout: { id: number; title: string }) {
    if (inFlight.current || savedIds.has(workout.id)) return;
    inFlight.current = true;
    setResult(null);
    const requestKey = copyKeys.keyFor(workout.id);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/athlete/community/workouts/${workout.id}/copy`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestKey }),
        });
        const payload = await response.json().catch(() => ({})) as { error?: string; workoutId?: number };
        if (!response.ok || typeof payload.workoutId !== 'number') {
          setResult({ title: workout.title, workoutId: null, error: payload.error ?? 'Could not save a copy of this workout. Try again.' });
          return;
        }
        copyKeys.copied(workout.id, requestKey);
        setSavedIds(current => new Set(current).add(workout.id));
        setResult({ title: workout.title, workoutId: payload.workoutId, error: null });
        router.refresh();
      } catch {
        setResult({ title: workout.title, workoutId: null, error: 'Could not reach TempoBuilder. Check your connection and try again.' });
      } finally {
        inFlight.current = false;
      }
    });
  }
  const message = result ? result.error
    ? <p role="alert" className={dangerTextClassName}>{result.error}</p>
    : <p role="status" className={successTextClassName}>Saved “{result.title}” to My workouts. <Link className="underline underline-offset-4" href={myWorkoutHref(result.workoutId!)}>Open your copy</Link></p>
    : null;
  return { save, isPending, message, isSaved: (id: number) => savedIds.has(id) };
}

/** Community tab: workouts other athletes share, filtered by the page's shared sport, search and filters. */
export function CommunityWorkoutsBrowser({ workouts, performanceProfile, query, onChange, action }: {
  workouts: CommunityWorkout[];
  performanceProfile: PerformanceProfile | null;
  query: CatalogQuery;
  onChange: CollectionQueryUpdate;
  action?: ReactNode;
}) {
  const deferredQuery = useDeferredValue(query);
  const summaries = useMemo(() => summarizeCommunityWorkouts(workouts, performanceProfile), [workouts, performanceProfile]);
  const describe = (workout: CommunityWorkout) => describeCommunityWorkout(workout, summaries.get(workout.id));
  const results = filterCollection(workouts, deferredQuery, describe);
  const sportTotals = countCollectionBySport(workouts, describe);
  const searchCounts = countCollectionBySport(workouts, describe, deferredQuery.q);
  const saver = useSaveCommunityWorkout();

  if (workouts.length === 0) {
    return <EmptyState title="Nobody shares a workout yet" description="When athletes make a workout or training plan public, its workouts appear here. Share one of yours with Make public in its ⋯ menu." />;
  }

  return (
    <div className="@container flex min-w-0 flex-col gap-5">
      <CollectionControls
        id="community"
        query={query}
        onChange={onChange}
        filters={communityFilters}
        searchLabel="Search by name, notes or author"
        resultCount={results.length}
        total={sportTotals[deferredQuery.sport]}
        heading={sportWorkoutsLabel(deferredQuery.sport)}
        action={action}
      />
      {saver.message}
      {results.length === 0 ? (
        <CollectionEmpty
          query={query}
          onChange={onChange}
          filters={communityFilters}
          searchCounts={searchCounts}
          title="No shared workouts for this sport"
          description="Athletes haven’t shared a workout like this yet."
        />
      ) : (
        <WorkoutCardGrid>
          {results.map((workout) => {
            const summary = summaries.get(workout.id)!;
            const peakZone = summary.peakZone ? getTempoZoneMeta(summary.peakZone).name : null;
            return (
              <li key={workout.id} className="min-w-0">
                <WorkoutCard>
                  <WorkoutCardProfile>
                    {summary.profile.steps.length
                      ? <CatalogProfile steps={summary.profile.steps} idPrefix={`community-${workout.id}`} label={`${workout.title} intensity profile, ${formatDuration(summary.durationSec)}`} className="h-14" />
                      : <div aria-hidden="true" className="h-14 border-b border-dashed border-[var(--border)]" />}
                  </WorkoutCardProfile>
                  <WorkoutCardHeader href={communityWorkoutHref(workout.id)} aside={formatDuration(summary.durationSec)}>{workout.title}</WorkoutCardHeader>
                  <WorkoutCardMeta><SportBadge sport={workout.sport} />{' '}<span>by {workout.author}</span>{peakZone ? <>{' '}<span>{peakZone}</span></> : null}</WorkoutCardMeta>
                  {summary.lead ? <WorkoutCardSummary>{summary.lead}</WorkoutCardSummary> : null}
                  <WorkoutCardFooter
                    metrics={[
                      { label: 'TSS', value: summary.tss },
                      ...(summary.intensityFactor === null ? [] : [{ label: 'IF', value: summary.intensityFactor.toFixed(2) }]),
                    ]}
                    actions={
                      <button type="button" disabled={saver.isPending || saver.isSaved(workout.id)} className={`${compactSecondaryButtonClassName} max-md:min-h-11`} onClick={() => saver.save(workout)}>
                        {saver.isSaved(workout.id) ? 'Saved' : 'Save copy'}<span className="sr-only">: {workout.title}</span>
                      </button>
                    }
                  />
                </WorkoutCard>
              </li>
            );
          })}
        </WorkoutCardGrid>
      )}
    </div>
  );
}
