import type { CommunityWorkoutCard } from './workout-card.ts';

/** The shared filters and sort need the whole collection. Fetch only on the Community tab. */
export async function loadCommunityWorkouts(signal: AbortSignal, fetcher: typeof fetch = fetch) {
  const workouts: CommunityWorkoutCard[] = [];
  let before: string | null = null;
  do {
    signal.throwIfAborted();
    const url: string = '/api/athlete/community/workouts' + (before ? '?before=' + encodeURIComponent(before) : '');
    const response = await fetcher(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
    if (!response.ok) throw new Error('Could not load Community workouts.');
    const page: { workouts: CommunityWorkoutCard[]; next: string | null } = await response.json();
    workouts.push(...page.workouts);
    before = page.next;
  } while (before);
  return workouts;
}
