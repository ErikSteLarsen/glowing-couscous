import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { LibraryWorkoutActions } from '@/components/library/LibraryWorkoutActions';
import { FtpProfileNote, WorkoutDetail, type WorkoutDetailBlock } from '@/components/library/WorkoutDetail';
import { accountService } from '@/lib/account-service';
import { resolveBackTarget } from '@/lib/app-navigation';
import { getCurrentUser } from '@/lib/auth-session';
import { formatDuration } from '@/lib/format-duration';
import { workoutCatalog } from '@/lib/workout-catalog';
import { catalogStepZone, catalogWorkoutMetrics, expandCatalogItems, isCatalogRepeat, wattsForPct } from '@/lib/workout-catalog/metrics';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import { categoryLabel, findCatalogWorkout, levelLabel } from '@/lib/workout-catalog/query';
import type { CatalogStep } from '@/lib/workout-catalog/types';
import { catalogWorkoutToEditorBlocks } from '@/lib/workout-catalog/session';
import { buildWorkoutProfile, isKeyEffort, pctColor } from '@/lib/workout-profile';
import { formatResolvedWorkoutTarget, formatWorkoutTarget } from '@/lib/workout-target-resolution';
import { RIDE_SPORT } from '@/lib/sport';

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const workout = findCatalogWorkout(workoutCatalog, (await params).slug);
  return { title: workout ? workout.name : 'Public library' };
}

const KIND_LABEL: Record<CatalogStep['kind'], string> = { warmup: 'Warm-up', work: 'Effort', recovery: 'Recovery', cooldown: 'Cool-down', pause: 'Rest' };

export default async function LibraryWorkoutPage({ params, searchParams }: Params) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const [{ slug }, { from }] = await Promise.all([params, searchParams]);
  const workout = findCatalogWorkout(workoutCatalog, slug);
  if (!workout) notFound();

  const account = await accountService.getAccount(user.id);
  const performanceProfile = account?.performanceProfile ?? null;
  const ftp = performanceProfile?.cycling.ftpWatts ?? null;
  const metrics = catalogWorkoutMetrics(workout);
  const steps = expandCatalogItems(workout.items);
  const pct = (value: number) => ftp ? `${wattsForPct(value, ftp)}` : `${Math.round(value)}`;
  const pctUnit = ftp ? 'W' : '% FTP';
  const profile = buildWorkoutProfile(catalogWorkoutToEditorBlocks(workout).map((block) => {
    const written = block.target ? formatWorkoutTarget(block.target) : null;
    const resolved = block.target ? formatResolvedWorkoutTarget(block.target, performanceProfile) : null;
    return { ...block, id: block.clientId, targetLabel: [written, resolved].filter(Boolean).join(' – ') || null };
  }), { sport: RIDE_SPORT, profile: performanceProfile, ftpWatts: ftp });

  // Efforts are named by their zone ("Threshold"); the main ones are drawn larger.
  const label = (step: CatalogStep) => step.kind === 'work' ? getTempoZoneMeta(catalogStepZone(step)).name : KIND_LABEL[step.kind];
  const key = (step: CatalogStep) => isKeyEffort({ kind: step.kind, zone: catalogStepZone(step), durationSec: step.durationSec });
  const block = (step: CatalogStep): WorkoutDetailBlock => {
    const ranged = step.lowPct !== step.highPct;
    const ramp = ranged && (step.kind === 'warmup' || step.kind === 'cooldown');
    const [start, end] = step.kind === 'cooldown' ? [step.highPct, step.lowPct] : [step.lowPct, step.highPct];
    return {
      label: label(step),
      key: key(step),
      pct: { low: step.lowPct, high: step.highPct },
      note: [step.cue, step.cadence ? `${step.cadence[0]}–${step.cadence[1]} rpm` : null].filter(Boolean).join(' – ') || null,
      durationSec: step.durationSec,
      target: ramp ? `${pct(start)} → ${pct(end)}` : ranged ? `${pct(step.lowPct)}–${pct(step.highPct)}` : pct(step.lowPct),
      unit: pctUnit,
      color: pctColor((step.lowPct + step.highPct) / 2),
    };
  };

  return (
    <WorkoutDetail
      back={resolveBackTarget({ route: 'library-workout', from })}
      title={workout.name}
      description={workout.summary}
      badges={[{ label: categoryLabel(workout.category), tone: 'brand' }, { label: levelLabel(workout.level) }]}
      durationSec={metrics.durationSec}
      actions={<LibraryWorkoutActions slug={workout.slug} name={workout.name} durationSec={metrics.durationSec} hasSteps={steps.length > 0} />}
      profile={profile}
      profileNote={<FtpProfileNote ftpWatts={ftp} />}
      profileLabel={`${workout.name} intensity profile: ${formatDuration(metrics.durationSec)}, ${steps.length} ${steps.length === 1 ? 'block' : 'blocks'}, peak ${Math.round(metrics.maxPct)}% of FTP. Every block is listed under Blocks below.`}
      ftpWatts={ftp}
      about={{ heading: 'How to ride it', paragraphs: workout.description.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean) }}
      items={workout.items.map((item) => isCatalogRepeat(item) ? { repeat: item.repeat, blocks: item.steps.map(block) } : { repeat: null, blocks: [block(item)] })}
      itemsSummary={`${metrics.intervalCount}\u00A0${metrics.intervalCount === 1 ? 'effort' : 'efforts'}\u00A0– ${formatDuration(metrics.workSec)}\u00A0of work`}
      stats={[
        { label: 'Duration', value: formatDuration(metrics.durationSec) },
        { label: 'Training load', value: String(metrics.tss), unit: 'TSS' },
        { label: 'Intensity factor', value: metrics.intensityFactor.toFixed(2), unit: 'IF' },
        { label: 'Normalized power, est.', value: pct(metrics.npPct), unit: pctUnit },
        { label: 'Peak target', value: pct(metrics.maxPct), unit: pctUnit },
      ]}
      zoneSec={metrics.zoneSec}
    />
  );
}
