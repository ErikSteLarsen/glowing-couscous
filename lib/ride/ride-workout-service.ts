import { createExecutionSteps, type ExecutionStep } from '../athlete-execution.ts';
import { athleteService } from '../athlete-service.ts';
import { createSessionEditorDraftFromPersisted } from '../session-editor.ts';
import { workoutLibraryService } from '../workout-library-service.ts';
import { canStartWorkout } from '../workout-start.ts';
import { createRidePlan, type RidePlan } from './ride-plan.ts';

/** Everything the ride screen needs to follow one bike workout. */
export type RideWorkout = {
  sessionId: number;
  title: string;
  plan: RidePlan;
  steps: ExecutionStep[];
  plannedTss: number;
};

export type RideWorkoutLoad =
  | { ok: true; workout: RideWorkout; heartRateMaxBpm: number | null }
  | { ok: false; reason: 'missing' | 'skipped' | 'completed' | 'not-biking'; title?: string; sessionId?: number; canFollowAlong?: boolean };

/** A saved bike workout the rider can start during a ride. */
export type RideWorkoutChoice = { id: number; title: string; durationSec: number };

function durationOf(session: Parameters<typeof createSessionEditorDraftFromPersisted>[1]): number {
  return createRidePlan(createSessionEditorDraftFromPersisted('create', { ...session, date: null, scheduledDate: null }).blocks).totalSec;
}

type Deps = {
  athlete?: Pick<typeof athleteService, 'loadSessionDetail'>;
  library?: Pick<typeof workoutLibraryService, 'listForOwner'>;
};

export function createRideWorkoutService({ athlete = athleteService, library = workoutLibraryService }: Deps = {}) {
  return {
    /** A bike workout the rider owns and can still ride, resolved into ERG targets with their Profile. */
    async load(userId: number, sessionId: number): Promise<RideWorkoutLoad> {
      const detail = await athlete.loadSessionDetail(userId, sessionId, { includeUnsaved: true });
      if (!detail) return { ok: false, reason: 'missing' };
      const { session } = detail;
      if (session.status === 'skipped' || session.status === 'completed') return { ok: false, reason: session.status, title: session.title, sessionId: session.id };
      if (session.sport !== 'BIKING') return { ok: false, reason: 'not-biking', title: session.title, sessionId: session.id, canFollowAlong: canStartWorkout(session) };
      const profile = detail.performanceProfile;
      return {
        ok: true,
        heartRateMaxBpm: profile?.heartRateMaxBpm ?? null,
        workout: {
          sessionId: session.id,
          title: session.title,
          plan: createRidePlan(session.editor.blocks, profile),
          steps: createExecutionSteps(session.editor.blocks, session.sport, profile),
          plannedTss: session.tss ?? 0,
        },
      };
    },

    async listChoices(userId: number): Promise<RideWorkoutChoice[]> {
      const saved = await library.listForOwner(userId);
      return saved.filter((session) => session.sport === 'BIKING').flatMap((session) => {
        const durationSec = durationOf(session);
        return durationSec > 0 ? [{ id: session.id, title: session.title, durationSec }] : [];
      });
    },
  };
}

export const rideWorkoutService = createRideWorkoutService();
