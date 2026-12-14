'use client';

import { useDeferredValue, useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CollectionControls, CollectionEmpty, type CollectionFilterKind, type CollectionQueryUpdate } from '@/components/library/CollectionToolbar';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { WorkoutCard, WorkoutCardFooter, WorkoutCardGrid, WorkoutCardHeader, WorkoutCardMeta, WorkoutCardProfile, WorkoutCardSummary } from '@/components/library/WorkoutCard';
import { compactSecondaryButtonClassName, dangerTextClassName, EmptyState, successTextClassName } from '@/components/ui';
import { customizeCommunityWorkoutHref, communityWorkoutHref, myWorkoutHref } from '@/lib/athlete-workouts-navigation';
import { expandProfile } from '@/lib/compact-profile';
import { loadCommunityWorkouts } from '@/lib/community-workouts-client';
import { createCopyRequestKeys } from '@/lib/community-copy-keys';
import { formatDuration } from '@/lib/format-duration';
import { splitWorkoutNotes } from '@/lib/owned-workout-summary';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import { describeWorkoutCard, type CommunityWorkoutCard } from '@/lib/workout-card';
import { filterCollection, type CatalogQuery, type CollectionItem } from '@/lib/workout-catalog/query';

const communityFilters: readonly CollectionFilterKind[] = ['duration', 'tss', 'if'];

function describeCommunityWorkout(workout: CommunityWorkoutCard): CollectionItem {
  const item = describeWorkoutCard(workout);
  return { ...item, search: [...item.search, workout.author] };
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

/** Community tab: workouts other athletes share, filtered by the page's shared search and filters. */
export function CommunityWorkoutsBrowser({ query, onChange, action }: {
  query: CatalogQuery;
  onChange: CollectionQueryUpdate;
  action?: ReactNode;
}) {
  const [workouts, setWorkouts] = useState<CommunityWorkoutCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(60);
  useEffect(() => {
    const controller = new AbortController();
    loadCommunityWorkouts(controller.signal).then(
      (cards) => { if (!controller.signal.aborted) setWorkouts(cards); },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [attempt]);

  const deferredQuery = useDeferredValue(query);
  const saver = useSaveCommunityWorkout();

  if (failed) return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      Could not load Community workouts.
      <button type="button" className={compactSecondaryButtonClassName} onClick={() => {
        setFailed(false);
        setAttempt((value) => value + 1);
      }}>Try again</button>
    </div>
  );
  if (!workouts) return <p role="status">Loading Community workouts…</p>;
  if (workouts.length === 0) {
    return <EmptyState title="Nobody shares a workout yet" description="When athletes make a workout public, it appears here. Share one of yours with Make public in its ⋯ menu." />;
  }

  const results = filterCollection(workouts, deferredQuery, describeCommunityWorkout);
  return (
    <div className="@container flex min-w-0 flex-col gap-5">
      <CollectionControls
        id="community"
        query={query}
        onChange={onChange}
        filters={communityFilters}
        searchLabel="Search by name, notes or author"
        resultCount={results.length}
        total={workouts.length}
        heading="Workouts"
        action={action}
      />
      {saver.message}
      {results.length === 0 ? (
        <CollectionEmpty
          query={query}
          onChange={onChange}
          filters={communityFilters}
          title="No shared workouts match"
          description="Athletes haven’t shared a workout like this yet."
        />
      ) : (
        <WorkoutCardGrid>
          {results.slice(0, visible).map((workout) => {
            const peakZone = workout.peakZone ? getTempoZoneMeta(workout.peakZone).name : null;
            const { lead } = splitWorkoutNotes(workout.summary);
            return (
              <li key={workout.id} className="min-w-0">
                <WorkoutCard>
                  <WorkoutCardProfile>
                    {workout.profile.length
                      ? <CatalogProfile steps={expandProfile(workout.profile)} idPrefix={`community-${workout.id}`} label={`${workout.title} intensity profile, ${formatDuration(workout.durationSec)}`} className="h-14" />
                      : <div aria-hidden="true" className="h-14 border-b border-dashed border-[var(--border)]" />}
                  </WorkoutCardProfile>
                  <WorkoutCardHeader href={communityWorkoutHref(workout.id)} aside={formatDuration(workout.durationSec)}>{workout.title}</WorkoutCardHeader>
                  <WorkoutCardMeta><span>by {workout.author}</span>{peakZone ? <>{' '}<span>{peakZone}</span></> : null}</WorkoutCardMeta>
                  {lead ? <WorkoutCardSummary>{lead}</WorkoutCardSummary> : null}
                  <WorkoutCardFooter
                    metrics={[
                      { label: 'TSS', value: workout.tss },
                      ...(workout.intensityFactor === null ? [] : [{ label: 'IF', value: workout.intensityFactor.toFixed(2) }]),
                    ]}
                    actions={
                      <div className="flex flex-wrap gap-1">
                        <Link href={customizeCommunityWorkoutHref(workout.id)} className={`${compactSecondaryButtonClassName} max-md:min-h-11`}>Customize<span className="sr-only">: {workout.title}</span></Link>
                        <button type="button" disabled={saver.isPending || saver.isSaved(workout.id)} className={`${compactSecondaryButtonClassName} max-md:min-h-11`} onClick={() => saver.save(workout)}>
                          {saver.isSaved(workout.id) ? 'Saved' : 'Save copy'}<span className="sr-only">: {workout.title}</span>
                        </button>
                      </div>
                    }
                  />
                </WorkoutCard>
              </li>
            );
          })}
        </WorkoutCardGrid>
      )}
      {results.length > visible ? (
        <button type="button" className={compactSecondaryButtonClassName} onClick={() => setVisible((count) => count + 60)}>Show more workouts</button>
      ) : null}
    </div>
  );
}
