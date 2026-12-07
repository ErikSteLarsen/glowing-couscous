import { compactProfile, type CompactProfileStep } from './compact-profile.ts';
import { summarizeOwnedWorkout, type OwnedWorkoutRecord, type OwnedWorkoutSummary } from './owned-workout-summary.ts';
import type { PerformanceProfile } from './performance-profile.ts';
import { createSessionEditorDraftFromPersisted } from './session-editor.ts';
import { durationBucketFor, toWorkoutSport, type CollectionItem } from './workout-catalog/query.ts';
import { workoutContentKey } from './workout-recovery.ts';

/** What a workout card shows, searches and sorts by. Blocks stay on the server until a workout is opened. */
export type WorkoutCardRecord = {
  id: number;
  sport: string;
  title: string;
  /** The whole notes: search reads all of them, the card shows the first paragraph. */
  summary: string | null;
  durationSec: number;
  tss: number;
  intensityFactor: number | null;
  peakZone: number | null;
  profile: CompactProfileStep[];
};

export type OwnedWorkoutCard = WorkoutCardRecord & {
  /** Peak % of FTP for the profile's label; null when heights are zones. */
  peakPct: number | null;
  updatedAt: Date;
  publishedAt: Date | null;
  catalogWorkoutSlug: string | null;
  /** Lets draft recovery recognise a draft that changes nothing, without the blocks. */
  contentKey: string;
};

export type CommunityWorkoutCard = WorkoutCardRecord & { author: string };

function cardRecord(workout: OwnedWorkoutRecord, summary: OwnedWorkoutSummary): WorkoutCardRecord {
  return {
    id: workout.id,
    sport: workout.sport,
    title: workout.title,
    summary: workout.summary,
    durationSec: summary.durationSec,
    tss: summary.tss,
    intensityFactor: summary.intensityFactor,
    peakZone: summary.peakZone,
    profile: compactProfile(summary.profile.steps),
  };
}

export function toOwnedWorkoutCard(
  workout: OwnedWorkoutRecord & Pick<OwnedWorkoutCard, 'updatedAt' | 'publishedAt' | 'catalogWorkoutSlug'>,
  performanceProfile: PerformanceProfile | null,
): OwnedWorkoutCard {
  const summary = summarizeOwnedWorkout(workout, performanceProfile);
  return {
    ...cardRecord(workout, summary),
    peakPct: summary.axis === 'power' ? Math.round(summary.maxPct) : null,
    updatedAt: workout.updatedAt,
    publishedAt: workout.publishedAt,
    catalogWorkoutSlug: workout.catalogWorkoutSlug,
    contentKey: workoutContentKey(createSessionEditorDraftFromPersisted('create', { ...workout, date: null, scheduledDate: null })),
  };
}

/** Only these fields of a shared workout reach another athlete's list. */
export function toCommunityWorkoutCard(workout: OwnedWorkoutRecord & { author: string }, performanceProfile: PerformanceProfile | null): CommunityWorkoutCard {
  return { ...cardRecord(workout, summarizeOwnedWorkout(workout, performanceProfile)), author: workout.author };
}

/** How a card takes part in the page's search, filters, sort and sport counts. */
export function describeWorkoutCard(card: WorkoutCardRecord): CollectionItem {
  return {
    key: String(card.id), name: card.title, search: [card.title, card.summary ?? ''],
    sport: toWorkoutSport(card.sport), bucket: durationBucketFor(card.durationSec),
    durationSec: card.durationSec, tss: card.tss, intensityFactor: card.intensityFactor,
  };
}
