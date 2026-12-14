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
    const shared = await communityService.getWorkout(user.id, communityId);
    if (shared) return { title: `Customize ${shared.title}` };
  }
  const workoutId = typeof edit === 'string' && /^[1-9]\d*$/.test(edit) ? Number(edit) : null;
  const workout = user && workoutId !== null && Number.isSafeInteger(workoutId) ? await workoutLibraryService.getForOwner(user.id, workoutId) : null;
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
  const parsedWorkoutId = typeof edit === 'string' && /^[1-9]\d*$/.test(edit) ? Number(edit) : null;
  const initialWorkoutId = parsedWorkoutId !== null && Number.isSafeInteger(parsedWorkoutId) ? parsedWorkoutId : null;
  const communityId = typeof community === 'string' ? parsePositiveInteger(community) : null;
  const [workouts, account, communityWorkouts, sharedWorkout] = await Promise.all([
    workoutLibraryService.listForOwner(user.id),
    accountService.getAccount(user.id),
    communityService.listWorkouts(user.id),
    communityId ? communityService.getWorkout(user.id, communityId) : null,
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
    initialWorkout={customization ? null : workouts.find((workout) => workout.id === initialWorkoutId) ?? null}
    initialCustomization={customization}
    catalogEntries={catalogEntries}
    communityWorkouts={communityWorkouts.map((workout) => toCommunityWorkoutCard(workout, performanceProfile))}
  />;
}
