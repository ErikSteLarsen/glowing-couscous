import { createExecutionSteps, type ExecutionStep } from '../athlete-execution.ts';
import { athleteService } from '../athlete-service.ts';
import { prisma } from '../prisma.ts';
import { isPlannedCopyOf, plannedWindow, sortByPlannedDay } from '../planned-copy.ts';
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
  /** Started without planning it: in the Calendar only once a ride is saved to it. */
  notPlanned: boolean;
  /** The planned day (yyyy-MM-dd); null when not planned. */
  plannedDay: string | null;
};

export type RideWorkoutLoad =
  | { ok: true; workout: RideWorkout; heartRateMaxBpm: number | null }
  | { ok: false; reason: 'missing' | 'skipped' | 'completed' | 'not-biking'; title?: string; sessionId?: number; canFollowAlong?: boolean };

/**
 * A workout the rider can start in the middle of a ride. `plannedDay` (yyyy-MM-dd) is the day a planned choice is on,
 * or for a saved workout the day of its planned copy that starting it opens instead of a new one.
 */
export type RideWorkoutChoice = { source: 'planned' | 'saved'; id: number; title: string; durationSec: number; plannedDay?: string };

function durationOf(session: Parameters<typeof createSessionEditorDraftFromPersisted>[1]): number {
  return createRidePlan(createSessionEditorDraftFromPersisted('create', { ...session, date: null, scheduledDate: null }).blocks).totalSec;
}

type Deps = {
  db?: typeof prisma;
  athlete?: Pick<typeof athleteService, 'loadSessionDetail'>;
  library?: Pick<typeof workoutLibraryService, 'listForOwner'>;
};

export function createRideWorkoutService({ db = prisma, athlete = athleteService, library = workoutLibraryService }: Deps = {}) {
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
          plannedTss: session.unsaved ? session.tss ?? 0 : session.plannedTss,
          notPlanned: session.unsaved,
          plannedDay: session.unsaved ? null : session.date.toISOString().slice(0, 10),
        },
      };
    },

    /**
     * Bike workouts planned around `day` and not done yet (that day, the coming week, then missed ones from the week
     * before), then the rider's saved bike workouts.
     */
    async listChoices(userId: number, day: string): Promise<RideWorkoutChoice[]> {
      const [plannedSessions, saved] = await Promise.all([
        db.session.findMany({
          where: { athleteId: userId, sport: 'BIKING', status: 'planned', date: plannedWindow(day), activity: { is: null }, rideWorkoutLink: { is: null } },
          include: { blocks: { orderBy: { sortOrder: 'asc' } } },
          orderBy: [{ date: 'asc' }, { id: 'asc' }],
        }),
        library.listForOwner(userId),
      ]);
      const dayOf = (session: { date: Date | null }) => session.date?.toISOString().slice(0, 10) ?? day;
      const planned = sortByPlannedDay(day, plannedSessions, dayOf);
      const choice = (source: RideWorkoutChoice['source']) => (session: (typeof plannedSessions)[number]): RideWorkoutChoice[] => {
        const durationSec = durationOf(session);
        if (durationSec <= 0) return [];
        const copy = source === 'planned' ? session : planned.find((candidate) => isPlannedCopyOf(session, candidate));
        return [{ source, id: session.id, title: session.title, durationSec, ...(copy ? { plannedDay: dayOf(copy) } : {}) }];
      };
      return [
        ...planned.flatMap(choice('planned')),
        ...saved.filter((session) => session.sport === 'BIKING').flatMap(choice('saved')),
      ];
    },
  };
}

export const rideWorkoutService = createRideWorkoutService();
