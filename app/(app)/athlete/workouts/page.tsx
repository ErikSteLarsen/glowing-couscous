import { cache } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth-session';
import { workoutLibraryService } from '@/lib/workout-library-service';
import { accountService } from '@/lib/account-service';
import { communityService } from '@/lib/community-service';
import { workoutCatalog } from '@/lib/workout-catalog';
import { createCatalogListEntries, findCatalogWorkout } from '@/lib/workout-catalog/query';
import { createCatalogWorkoutDraft } from '@/lib/workout-catalog/session';
import { FocusWorkouts } from '@/components/FocusWorkouts';
import { createSessionEditorDraftFromPersisted } from '@/lib/session-editor';
import { parsePositiveInteger } from '@/lib/route-params';
import { toCommunityWorkoutCard, toOwnedWorkoutCard } from '@/lib/workout-card';

const getOwnedWorkout = cache(workoutLibraryService.getForOwner);
const getSharedWorkout = cache(communityService.getWorkout);
const catalogEntries = createCatalogListEntries(workoutCatalog);

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** "Workouts", or the workout the editor opens on (the editor renames the tab as you edit). */
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { edit, customize, community } = await searchParams;
  const catalogWorkout = typeof customize === 'string' ? findCatalogWorkout(workoutCatalog, customize) : null;
  if (catalogWorkout) return { title: `Customize ${catalogWorkout.name}` };
  const user = await getCurrentUser();
  const communityId = typeof community === 'string' ? parsePositiveInteger(community) : null;
  if (user && communityId) {
    const shared = await getSharedWorkout(user.id, communityId);
    if (shared) return { title: `Customize ${shared.title}` };
  }
  const workoutId = parsePositiveInteger(edit);
  const workout = user && workoutId !== null ? await getOwnedWorkout(user.id, workoutId) : null;
  return { title: workout ? `Edit ${workout.title}` : 'Workouts' };
}

export default async function AthleteWorkoutsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { edit, customize, community } = await searchParams;
  const initialWorkoutId = parsePositiveInteger(edit);
  const communityId = typeof community === 'string' ? parsePositiveInteger(community) : null;
  const [workouts, account, communityWorkouts, sharedWorkout, initialWorkout] = await Promise.all([
    workoutLibraryService.listForOwner(user.id),
    accountService.getAccount(user.id),
    communityService.listWorkouts(user.id),
    communityId ? getSharedWorkout(user.id, communityId) : null,
    initialWorkoutId ? getOwnedWorkout(user.id, initialWorkoutId) : null,
  ]);

  const catalogWorkout = typeof customize === 'string' ? findCatalogWorkout(workoutCatalog, customize) : null;
  const performanceProfile = account?.performanceProfile ?? null;
  const customization = catalogWorkout
    ? { slug: catalogWorkout.slug, name: catalogWorkout.name, draft: createCatalogWorkoutDraft(catalogWorkout) }
    : sharedWorkout ? {
      communityId: sharedWorkout.id,
      name: sharedWorkout.title,
      draft: createSessionEditorDraftFromPersisted('create', sharedWorkout),
      structureJson: sharedWorkout.structureJson,
    } : null;

  // The lists get card summaries; only a workout opened by the URL is sent with its blocks.
  return <FocusWorkouts
    ownerId={user.id}
    workouts={workouts.map((workout) => toOwnedWorkoutCard(workout, performanceProfile))}
    endpoint="/api/athlete/workouts"
    performanceProfile={performanceProfile}
    initialWorkoutId={customization ? null : initialWorkoutId}
    initialWorkout={customization ? null : initialWorkout}
    initialCustomization={customization}
    catalogEntries={catalogEntries}
    communityWorkouts={communityWorkouts.map((workout) => toCommunityWorkoutCard(workout, performanceProfile))}
  />;
}
