import { prisma } from './prisma.ts';

export const SKIPPED_SESSION_STATUS = 'skipped';
/** Returned with 409 when a write's claim finds the session changed since it was read. */
export const SESSION_CHANGED_ERROR = 'This workout changed while you had it open. It may have been ridden or marked as done. Reload the page to see the latest version.';

type StatusSession = {
  id: number;
  athleteId: number | null;
  status: string;
  activity: { id: number } | null;
};

export type SessionStatusAction = 'skip' | 'plan-again';

export type SessionStatusResult =
  | { ok: true; sessionId: number; status: 'planned' | 'skipped' }
  | { ok: false; status: 404 | 409; error: string };

type StatusDatabase = {
  session: {
    findUnique(args: unknown): Promise<StatusSession | null>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
};

export type SessionDisplayStatus = 'planned' | 'completed' | 'adjusted' | 'missed' | 'skipped';

export function getSessionDisplayStatus(session: {
  status: string;
  adjusted: boolean;
  activity?: unknown;
}): SessionDisplayStatus {
  if (session.activity) return 'completed';
  if (session.status === SKIPPED_SESSION_STATUS) return 'skipped';
  if (session.status === 'missed') return 'missed';
  if (session.adjusted) return 'adjusted';
  return 'planned';
}

/** Returns the status action the athlete may take from the session detail page, or null. */
export function getSessionStatusAction(
  session: Pick<StatusSession, 'athleteId' | 'status' | 'activity'>,
  athleteId: number,
): SessionStatusAction | null {
  if (session.athleteId !== athleteId || session.activity || session.status === 'completed') return null;
  if (session.status === 'planned') return 'skip';
  if (session.status === SKIPPED_SESSION_STATUS) return 'plan-again';
  return null;
}

export function createAthleteSessionStatusService({
  db = prisma as unknown as StatusDatabase,
}: { db?: StatusDatabase } = {}) {
  async function transition(
    athleteId: number,
    sessionId: number,
    from: 'planned' | 'skipped',
    to: 'planned' | 'skipped',
  ): Promise<SessionStatusResult> {
    const session = await db.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        athleteId: true,
        status: true,
        activity: { select: { id: true } },
      },
    });
    if (!session || session.athleteId !== athleteId) {
      return { ok: false, status: 404, error: 'Workout not found.' };
    }
    if (session.activity || session.status === 'completed') {
      return {
        ok: false,
        status: 409,
        error: to === 'skipped'
          ? 'Workouts marked as done can’t be skipped.'
          : 'Workouts marked as done can’t be planned again. Mark it as not done first.',
      };
    }
    if (session.status !== from) {
      return {
        ok: false,
        status: 409,
        error: from === 'planned' ? 'Only planned workouts can be skipped.' : 'Only skipped workouts can be planned again.',
      };
    }

    // Compare-and-set so a concurrent completion or status change cannot be overwritten.
    const result = await db.session.updateMany({
      where: { id: sessionId, athleteId, status: from, activity: { is: null }, rideWorkoutLink: { is: null } },
      data: { status: to },
    });
    if (result.count !== 1) {
      return { ok: false, status: 409, error: 'This workout has changed. Reload the page and try again.' };
    }

    return { ok: true, sessionId, status: to };
  }

  return {
    skipSession(athleteId: number, sessionId: number) {
      return transition(athleteId, sessionId, 'planned', SKIPPED_SESSION_STATUS);
    },
    planAgainSession(athleteId: number, sessionId: number) {
      return transition(athleteId, sessionId, SKIPPED_SESSION_STATUS, 'planned');
    },
  };
}

export const athleteSessionStatusService = createAthleteSessionStatusService();
