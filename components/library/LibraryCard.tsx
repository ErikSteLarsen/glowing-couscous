import { LibraryWorkoutMenu } from '@/components/library/LibraryWorkoutMenu';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { WorkoutCard, WorkoutCardFooter, WorkoutCardHeader, WorkoutCardMeta, WorkoutCardProfile, WorkoutCardSummary } from '@/components/library/WorkoutCard';
import { formatDuration } from '@/lib/format-duration';
import { expandCatalogItems } from '@/lib/workout-catalog/metrics';
import { categoryLabel, levelLabel, type CatalogEntry } from '@/lib/workout-catalog/query';

export function LibraryCard({ entry, headingLevel }: { entry: CatalogEntry; headingLevel?: 'h3' | 'h4' }) {
  const { workout, metrics } = entry;
  const steps = expandCatalogItems(workout.items);
  const href = `/athlete/library/${workout.slug}`;

  return (
    <WorkoutCard>
      <WorkoutCardProfile>
        <CatalogProfile steps={steps} idPrefix={`card-${workout.slug}`} label={`${workout.name} intensity profile, ${formatDuration(metrics.durationSec)}, peak ${Math.round(metrics.maxPct)}% FTP`} className="h-14" />
      </WorkoutCardProfile>
      <WorkoutCardHeader level={headingLevel} href={href} aside={formatDuration(metrics.durationSec)}>{workout.name}</WorkoutCardHeader>
      <WorkoutCardMeta><span>{categoryLabel(workout.category)}</span>{' '}<span>{levelLabel(workout.level)}</span></WorkoutCardMeta>
      <WorkoutCardSummary>{workout.summary}</WorkoutCardSummary>
      <WorkoutCardFooter
        metrics={[
          { label: 'TSS', value: metrics.tss },
          { label: 'IF', value: metrics.intensityFactor.toFixed(2) },
        ]}
        actions={<LibraryWorkoutMenu slug={workout.slug} name={workout.name} />}
      />
    </WorkoutCard>
  );
}
