import type { BackTarget } from './app-navigation.ts';

export type WorkoutTab = 'mine' | 'library' | 'community';

export function resolveWorkoutTab(tab: string | null, ownedCount: number): WorkoutTab {
  if (tab === 'mine' || tab === 'library' || tab === 'community') return tab;
  return ownedCount > 0 ? 'mine' : 'library';
}

export function athleteWorkoutsHref(params: URLSearchParams) {
  const query = params.toString();
  return query ? `/athlete/workouts?${query}` : '/athlete/workouts';
}

/** Opens the editor on a copy of a public library workout. */
export function customizeWorkoutHref(slug: string) {
  return athleteWorkoutsHref(new URLSearchParams([['customize', slug]]));
}

export function customizeCommunityWorkoutHref(id: number) {
  return athleteWorkoutsHref(new URLSearchParams({ tab: 'community', community: String(id) }));
}

/** Workouts other athletes share. */
export function communityWorkoutsHref() {
  return athleteWorkoutsHref(new URLSearchParams([['tab', 'community']]));
}

/** Detail page of a workout someone shares in Community. */
export function communityWorkoutHref(id: number) {
  return `/athlete/workouts/community/${id}`;
}

/** Detail page of one saved workout, the owned counterpart of `/athlete/library/<slug>`. */
export function myWorkoutHref(id: number) {
  return `/athlete/workouts/${id}`;
}

/** My workouts. */
export function myWorkoutsHref() {
  return athleteWorkoutsHref(new URLSearchParams([['tab', 'mine']]));
}

/** Opens the editor; `from: 'detail'` makes its Back return to the workout's detail page. */
export function editWorkoutHref(id: number, from?: 'detail') {
  const params = new URLSearchParams({ edit: String(id) });
  if (from) params.set('from', from);
  return athleteWorkoutsHref(params);
}
