import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { PageShell, TopBar } from '@/components/ui';
import { MobileLibrarySwitch } from '@/components/MobileLibrarySwitch';
import { getCurrentUser, hasAppRole } from '@/lib/auth-session';
import { templateService } from '@/lib/template-service';
import { communityService } from '@/lib/community-service';
import { loadAddableWorkouts } from '@/lib/placement-options';

import { builtInPlanPreviews } from '@/lib/plan-catalog';
import { parseTemplateRoutine } from '@/lib/template-routine';
import { TrainingTemplatesClient } from '@/components/TrainingTemplatesClient';

export const metadata: Metadata = { title: 'Training plans' };

export default async function AthleteTemplatesPage({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!hasAppRole(user)) redirect('/setup');

  const { plan } = await searchParams;
  const [templates, workouts, communityPlans] = await Promise.all([
    templateService.listForOwner(user.id),
    loadAddableWorkouts(user.id),
    communityService.listPlans(user.id),
  ]);

  return (
    <PageShell>
      <TopBar
        title="Training plans"
        description="Choose a built-in week, build your own from your workouts and the public library, or start from a plan another athlete shares."
      />
      <MobileLibrarySwitch />
      <TrainingTemplatesClient
        openPlanSlug={typeof plan === 'string' ? plan : null}
        builtInPlans={builtInPlanPreviews}
        communityPlans={communityPlans}
        templates={templates.map(({ id, name, summary, routineJson, publishedAt }) => ({
          id, name, summary, isPublic: publishedAt !== null,
          entries: parseTemplateRoutine(routineJson)?.entries.map(({ weekday, title, sport, workoutId, catalogWorkoutSlug }) =>
            workoutId === undefined ? { weekday, title, sport, catalogWorkoutSlug } : { weekday, title, sport, workoutId },
          ) ?? null,
        }))}
        workouts={workouts}
      />
    </PageShell>
  );
}
