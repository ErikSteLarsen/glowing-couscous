import { isValid, parseISO } from 'date-fns';

import { parseDateKey } from './user-time.ts';
import { isUnsavedStartedWorkout } from './started-workout.ts';
import { prisma } from './prisma.ts';
import { SESSION_CHANGED_ERROR, SKIPPED_SESSION_STATUS } from './athlete-session-status-service.ts';
import { createSessionEditorBlockData, createSessionEditorDraftFromPersisted, serializeSessionEditorDraft, type SessionEditorDraft } from './session-editor.ts';
import { deriveSessionEditorMetrics } from './session-editor.ts';
import {
  createSessionSnapshotJson,
  serializeSessionSnapshot,
  validateSessionSnapshotDraft,
} from './session-snapshot-service.ts';

const SKIPPED_OUTCOME_ERROR = 'You can’t log a result for a skipped workout.';
const RECORDED_OUTCOME_ERROR = 'This workout already belongs to a recorded activity.';
// These sources hold estimates from workout blocks.
const COMPLETION_OWNED_SOURCES = new Set(['manual-actual', 'manual-planned']);

function isRecordedOutcome(activity: { metricsSource: string } | null | undefined) {
  return Boolean(activity && !COMPLETION_OWNED_SOURCES.has(activity.metricsSource));
}

type OutcomeSession = {
  id: number;
  athleteId: number | null;
  date: Date | null;
  timeLabel: string | null;
  sport: string;
  title: string;
  summary: string | null;
  athleteNotes: string | null;
  sportMetricsJson: string | null;
  rpe: number | null;
  status: string;
  updatedAt: Date;
  source: string;
  adjusted: boolean;
  plannedBaselineJson: string | null;
  blocks: Array<{
    id: number;
    kind: string;
    zone: number;
    durationSec: number;
    reps: number | null;
    targetType: string | null;
    targetMode?: string | null;
    targetReference?: string | null;
    targetLow: number | null;
    targetHigh: number | null;
    targetLowDecimal?: string | null;
    targetHighDecimal?: string | null;
    note: string | null;
    skipped: boolean;
    sortOrder: number;
  }>;
  rideWorkoutLink?: { activityId: number; activity: { completedAt: Date; notes: string | null; metricsSource: string } } | null;
  activity: {
    completedAt: Date;
    notes: string | null;
    metricsSource: string;
  } | null;
};

type CompletionTransaction = {
  session: {
    update(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  block: {
    deleteMany(args: unknown): Promise<unknown>;
  };
  activity: {
    upsert(args: unknown): Promise<unknown>;
  };
};

type CompletionDatabase = {
  session: {
    findUnique(args: unknown): Promise<OutcomeSession | null>;
  };
  $transaction<T>(run: (tx: CompletionTransaction) => Promise<T>): Promise<T>;
};

const SESSION_CHANGED: { ok: false; status: 409; error: string } = { ok: false, status: 409, error: SESSION_CHANGED_ERROR };

// Claim the exact row the caller validated: if a ride upload, completion or
// other edit committed after that read, updatedAt, status or the outcome no
// longer match and nothing is written. The claim also locks the row for the
// rest of the transaction.
function claimValidatedSession(tx: CompletionTransaction, session: OutcomeSession, data: Record<string, unknown>) {
  return tx.session.updateMany({
    where: {
      id: session.id,
      athleteId: session.athleteId,
      status: session.status,
      updatedAt: session.updatedAt,
      rideWorkoutLink: { is: null },
      activity: session.activity ? { is: { metricsSource: session.activity.metricsSource } } : { is: null },
    },
    data,
  });
}

/** `localDay` is the athlete's day, for a started workout that gets its date from this result. */
type CompletionInput = { localDay?: string };

type CompletionResult =
  | { ok: true; sessionId: number; isDone: boolean; notes: string; completedAt: Date | null }
  | { ok: false; status: 400 | 404 | 409; error: string };

type ActualOutcomeResult =
  | { ok: true; sessionId: number; isDone: true; completedAt: Date }
  | { ok: false; status: 400 | 404 | 409; error: string };

export function createAthleteCompletionService({
  db = prisma as unknown as CompletionDatabase,
}: { db?: CompletionDatabase } = {}) {
  async function loadSessionForAthlete(athleteId: number, sessionId: number) {
    const session = await db.session.findUnique({
      where: { id: sessionId },
      include: {
        blocks: { orderBy: { sortOrder: 'asc' } },
        activity: true,
        rideWorkoutLink: { select: { activityId: true, activity: { select: { completedAt: true, notes: true, metricsSource: true } } } },
      },
    });
    return session && session.athleteId === athleteId ? session : null;
  }

  async function saveActualForSession(
    athleteId: number,
    session: OutcomeSession,
    draft: SessionEditorDraft,
  ): Promise<ActualOutcomeResult> {
    if (draft.mode !== 'actual') {
      return { ok: false, status: 400, error: 'Could not save your result. Reload the page and try again.' };
    }
    const validationError = validateSessionSnapshotDraft(draft);
    if (validationError) return { ok: false, status: 400, error: validationError };
    if (session.athleteId !== athleteId) {
      return { ok: false, status: 404, error: 'Workout not found.' };
    }
    if (session.status === SKIPPED_SESSION_STATUS) {
      return { ok: false, status: 409, error: SKIPPED_OUTCOME_ERROR };
    }
    if (session.rideWorkoutLink || isRecordedOutcome(session.activity)) {
      return { ok: false, status: 409, error: RECORDED_OUTCOME_ERROR };
    }
    if (draft.athleteId !== null && draft.athleteId !== session.athleteId) {
      return { ok: false, status: 404, error: 'Workout not found.' };
    }

    const metrics = deriveSessionEditorMetrics(draft);
    const serialized = serializeSessionEditorDraft(draft);
    const actualSnapshotJson = serializeSessionSnapshot(draft);
    const plannedBaselineJson =
      session.plannedBaselineJson ??
      (session.status !== 'completed'
        ? createSessionSnapshotJson({
            ...session,
            scheduledDate: session.date,
            blocks: session.blocks,
          })
        : null);
    const completedAt = session.activity?.completedAt ?? new Date();
    const blocks = createSessionEditorBlockData(serialized.blocks);

    const sessionDate = session.date ?? parseSessionDate(draft.scheduledDate);
    const claimed = await db.$transaction(async (tx) => {
      const claim = await claimValidatedSession(tx, session, {
          date: sessionDate,
          timeLabel: serialized.timeLabel ?? session.timeLabel,
          sport: serialized.sport,
          title: serialized.title,
          summary: serialized.summary,
          athleteNotes: serialized.athleteNotes,
          sportMetricsJson: JSON.stringify(serialized.sportMetrics),
          rpe: serialized.rpe,
          status: 'completed',
          adjusted: session.adjusted,
          plannedBaselineJson: plannedBaselineJson,
      });
      if (claim.count !== 1) return false;
      await tx.block.deleteMany({ where: { sessionId: session.id } });
      await tx.session.update({ where: { id: session.id }, data: { blocks: { create: blocks } } });
      await tx.activity.upsert({
        where: { sessionId: session.id },
        update: {
          completedAt,
          durationSec: metrics.durationSec,
          tss: metrics.tss,
          compliancePct: null,
          zoneDistributionJson: JSON.stringify(metrics.zoneDistributionSec),
          segmentsJson: JSON.stringify(metrics.segments),
          metricsSource: 'manual-actual',
          notes: serialized.athleteNotes,
          actualSnapshotJson,
          rpe: serialized.rpe,
          recordedWith: 'live',
        },
        create: {
          sessionId: session.id,
          athleteId,
          completedAt,
          durationSec: metrics.durationSec,
          tss: metrics.tss,
          compliancePct: null,
          zoneDistributionJson: JSON.stringify(metrics.zoneDistributionSec),
          segmentsJson: JSON.stringify(metrics.segments),
          metricsSource: 'manual-actual',
          notes: serialized.athleteNotes,
          actualSnapshotJson,
          rpe: serialized.rpe,
          recordedWith: 'live',
        },
      });
      return true;
    });
    if (!claimed) return SESSION_CHANGED;

    return { ok: true, sessionId: session.id, isDone: true, completedAt };
  }

  return {
    async completeSession(athleteId: number, sessionId: number, input: CompletionInput): Promise<CompletionResult> {
      const session = await loadSessionForAthlete(athleteId, sessionId);
      if (!session) return { ok: false, status: 404, error: 'Workout not found.' };
      if (session.status === SKIPPED_SESSION_STATUS) return { ok: false, status: 409, error: SKIPPED_OUTCOME_ERROR };
      const unsaved = isUnsavedStartedWorkout(session);
      const localDay = unsaved ? parseDateKey(input.localDay) : null;
      if (unsaved && !localDay) return { ok: false, status: 400, error: 'Something went wrong. Reload the page and try again.' };

      const recording = session.activity ?? session.rideWorkoutLink?.activity;
      const retainedNotes = recording?.notes ?? session.athleteNotes ?? null;
      if (recording && isRecordedOutcome(recording)) {
        return { ok: true, sessionId: session.id, isDone: true, notes: retainedNotes ?? '', completedAt: recording.completedAt };
      }
      const draft = createSessionEditorDraftFromPersisted('actual', {
        ...session,
        status: 'completed',
        scheduledDate: session.date ?? localDay,
        athleteNotes: retainedNotes,
        blocks: session.blocks,
      });
      const result = await saveActualForSession(athleteId, session, draft);
      if (!result.ok) return { ok: false, status: result.status, error: result.error };
      return { ok: true, sessionId: result.sessionId, isDone: true, notes: retainedNotes ?? '', completedAt: result.completedAt };
    },
  };
}

function parseSessionDate(input: string | null) {
  if (!input) return null;
  const parsed = parseISO(`${input}T00:00:00.000Z`);
  return isValid(parsed) ? parsed : null;
}

export const athleteCompletionService = createAthleteCompletionService();
