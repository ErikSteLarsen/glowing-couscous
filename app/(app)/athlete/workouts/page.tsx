import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasAppRole } from '@/lib/auth-session';
import { workoutLibraryService } from '@/lib/workout-library-service';
import { accountService } from '@/lib/account-service';
import { communityService } from '@/lib/community-service';
import { workoutCatalog } from '@/lib/workout-catalog';
import { createCatalogListEntries, findCatalogWorkout } from '@/lib/workout-catalog/query';
import { createCatalogWorkoutDraft } from '@/lib/workout-catalog/session';
import { FocusWorkouts } from '@/components/FocusWorkouts';

const catalogEntries = createCatalogListEntries(workoutCatalog);

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** "Workouts", or the workout the editor opens on (the editor renames the tab as you edit). */
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { edit, customize } = await searchParams;
  const catalogWorkout = typeof customize === 'string' ? findCatalogWorkout(workoutCatalog, customize) : null;
  if (catalogWorkout) return { title: `Customize ${catalogWorkout.name}` };
  const user = await getCurrentUser();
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
  if (!hasAppRole(user)) redirect('/setup');

  const { edit, customize } = await searchParams;
  const parsedWorkoutId = typeof edit === 'string' && /^[1-9]\d*$/.test(edit) ? Number(edit) : null;
  const initialWorkoutId = parsedWorkoutId !== null && Number.isSafeInteger(parsedWorkoutId) ? parsedWorkoutId : null;
  const showCatalog = user.role === 'ATHLETE';
  const [workouts, account, communityWorkouts] = await Promise.all([
    workoutLibraryService.listForOwner(user.id),
    accountService.getAccount(user.id),
    showCatalog ? communityService.listWorkouts(user.id) : [],
  ]);

  const catalogWorkout = showCatalog && typeof customize === 'string' ? findCatalogWorkout(workoutCatalog, customize) : null;

  return <FocusWorkouts
    ownerId={user.id}
    workouts={workouts}
    endpoint="/api/athlete/workouts"
    performanceProfile={account?.performanceProfile}
    initialWorkoutId={catalogWorkout ? null : initialWorkoutId}
    initialCustomization={catalogWorkout ? { slug: catalogWorkout.slug, name: catalogWorkout.name, draft: createCatalogWorkoutDraft(catalogWorkout) } : null}
    catalogEntries={showCatalog ? catalogEntries : null}
    communityWorkouts={communityWorkouts}
  />;
}
