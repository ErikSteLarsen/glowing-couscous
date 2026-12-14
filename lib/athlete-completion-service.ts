import type { Block, Session } from './generated/prisma/client.ts';
import { parseDateKey } from './user-time.ts';
import { isUnsavedStartedWorkout } from './started-workout.ts';
import { prisma } from './prisma.ts';
import { SESSION_CHANGED_ERROR } from './athlete-session-status-service.ts';
import { createSessionEditorDraftFromPersisted, deriveSessionEditorMetrics, validateSessionEditorDraft } from './session-editor.ts';

type OutcomeSession = Session & {
  blocks: Block[];
  rideWorkoutLink: { activityId: number } | null;
  activity: { id: number } | null;
};

type CompletionTransaction = {
  session: { updateMany(args: unknown): Promise<{ count: number }> };
  activity: { create(args: unknown): Promise<unknown> };
};

type CompletionDatabase = {
  session: { findUnique(args: unknown): Promise<OutcomeSession | null> };
  $transaction<T>(run: (tx: CompletionTransaction) => Promise<T>): Promise<T>;
};

type CompletionResult =
  | { ok: true }
  | { ok: false; status: 400 | 404 | 409; error: string };

export function createAthleteCompletionService({
  db = prisma as unknown as CompletionDatabase,
}: { db?: CompletionDatabase } = {}) {
  return {
    async completeSession(athleteId: number, sessionId: number, { localDay }: { localDay?: string }): Promise<CompletionResult> {
      const session = await db.session.findUnique({
        where: { id: sessionId },
        include: {
          blocks: { orderBy: { sortOrder: 'asc' } },
          activity: { select: { id: true } },
          rideWorkoutLink: { select: { activityId: true } },
        },
      });
      if (session?.athleteId !== athleteId) return { ok: false, status: 404, error: 'Workout not found.' };
      if (session.activity || session.rideWorkoutLink) return { ok: true };
      if (!isUnsavedStartedWorkout(session)) return { ok: false, status: 404, error: 'Workout not found.' };

      const day = parseDateKey(localDay);
      if (!day) return { ok: false, status: 400, error: 'Something went wrong. Reload the page and try again.' };
      const draft = createSessionEditorDraftFromPersisted('actual', { ...session, scheduledDate: day });
      const validationError = validateSessionEditorDraft(draft);
      if (validationError) return { ok: false, status: 400, error: validationError };
      if (draft.athleteNotes.length > 2000) return { ok: false, status: 400, error: 'Your note is too long.' };

      const metrics = deriveSessionEditorMetrics(draft);
      const claimed = await db.$transaction(async (tx) => {
        // Lock the validated workout and detect a concurrent edit or ride save.
        const claim = await tx.session.updateMany({
          where: {
            id: sessionId, athleteId, status: session.status, updatedAt: session.updatedAt, date: null,
            rideWorkoutLink: { is: null }, activity: { is: null },
          },
          data: { date: new Date(`${day}T00:00:00.000Z`), status: 'completed' },
        });
        if (claim.count !== 1) return false;

        await tx.activity.create({
          data: {
            sessionId,
            athleteId,
            completedAt: new Date(),
            durationSec: metrics.durationSec,
            tss: metrics.tss,
            zoneDistributionJson: JSON.stringify(metrics.zoneDistributionSec),
            segmentsJson: JSON.stringify(metrics.segments),
            metricsSource: 'manual-actual',
            notes: draft.athleteNotes || null,
            rpe: draft.rpe,
            recordedWith: 'live',
          },
        });
        return true;
      });
      return claimed ? { ok: true } : { ok: false, status: 409, error: SESSION_CHANGED_ERROR };
    },
  };
}

export const athleteCompletionService = createAthleteCompletionService();
