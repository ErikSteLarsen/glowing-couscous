import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.ts';
import { accountService } from './account-service.ts';
import { athletePlannerService } from './athlete-planner-service.ts';
import { parseCalendarDay } from './calendar-navigation.ts';
import { isOnboardingFtp, isOnboardingWorkoutSlug, isPlannableOnboardingDay } from './onboarding.ts';
import { parsePerformanceProfileJson } from './performance-profile.ts';
import { todayInZone } from './user-time.ts';
import { workoutCatalog } from './workout-catalog/index.ts';
import { findCatalogWorkout } from './workout-catalog/query.ts';
import { catalogWorkoutToSessionInput } from './workout-catalog/session.ts';

type OnboardingTransaction = Pick<Prisma.TransactionClient, 'user' | 'plan' | 'session' | 'template'>;
type OnboardingDatabase = Pick<typeof prisma, 'user'> & {
  $transaction<T>(run: (tx: OnboardingTransaction) => Promise<T>): Promise<T>;
};

type OnboardingDeps = {
  db?: OnboardingDatabase;
  accounts?: Pick<typeof accountService, 'updateProfile'>;
  planner?: Pick<typeof athletePlannerService, 'saveSession'>;
  now?: () => Date;
};

type Failure = { ok: false; status: number; error: string };

const RETRY = 'Something went wrong. Reload the page and try again.';

/** Rolls the whole finish back, the onboardedAt claim included. */
class OnboardingError extends Error {
  readonly failure: Failure;

  constructor(failure: Failure) {
    super(failure.error);
    this.failure = failure;
  }
}

function asRecord(input: unknown): Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input) ? input as Record<string, unknown> : {};
}

/**
 * Owns `User.onboardedAt` and finishing first-week onboarding. Choices are only sent
 * when the person presses Go to Home, then written in one transaction: the conditional
 * `onboardedAt` update claims the account first (it row-locks the user, so parallel
 * tabs wait and then find it taken), FTP goes through `account-service`, and the
 * planned workout through `athlete-planner-service` with public library lineage.
 * A failure rolls everything back, so the same request can simply be retried.
 */
export function createOnboardingService({
  db = prisma as unknown as OnboardingDatabase,
  accounts = accountService,
  planner = athletePlannerService,
  now = () => new Date(),
}: OnboardingDeps = {}) {
  async function read(userId: number) {
    return db.user.findUnique({ where: { id: userId }, select: { onboardedAt: true, performanceProfileJson: true } });
  }

  return {
    /** What the onboarding page starts from, or null when the account is already onboarded. */
    async getStart(userId: number): Promise<{ ftpWatts: number | null } | null> {
      const user = await read(userId);
      if (!user || user.onboardedAt !== null) return null;
      return { ftpWatts: parsePerformanceProfileJson(user.performanceProfileJson).cycling.ftpWatts };
    },

    /**
     * Body: `{ ftpWatts?: number | null, plan?: { slug, date } | null }`; Skip setup sends
     * neither. `onboarded: false` means another request had already finished it, and
     * nothing was written.
     */
    async complete(userId: number, input: unknown, timeZone: string): Promise<{ ok: true; onboarded: boolean; sessionIds: number[] } | Failure> {
      const record = asRecord(input);
      const ftpWatts = record.ftpWatts ?? null;
      if (ftpWatts !== null && !isOnboardingFtp(ftpWatts)) return { ok: false, status: 400, error: 'Choose an FTP with the slider.' };

      let plan: { workout: NonNullable<ReturnType<typeof findCatalogWorkout>>; date: string } | null = null;
      if (record.plan !== undefined && record.plan !== null) {
        const raw = asRecord(record.plan);
        const date = parseCalendarDay(raw.date);
        const workout = isOnboardingWorkoutSlug(raw.slug) ? findCatalogWorkout(workoutCatalog, raw.slug) : null;
        if (!workout || !date) return { ok: false, status: 400, error: RETRY };
        if (!isPlannableOnboardingDay(date, todayInZone(timeZone, now()))) {
          return { ok: false, status: 400, error: 'Choose today or a later day this week.' };
        }
        plan = { workout, date };
      }

      try {
        return await db.$transaction(async (tx) => {
          const claim = await tx.user.updateMany({ where: { id: userId, onboardedAt: null }, data: { onboardedAt: now() } });
          if (claim.count !== 1) return { ok: true as const, onboarded: false, sessionIds: [] };

          if (ftpWatts !== null) {
            // The claim holds the user row, so this read-merge-write cannot lose a parallel Profile save.
            const user = await tx.user.findUnique({ where: { id: userId }, select: { performanceProfileJson: true } });
            const profile = parsePerformanceProfileJson(user?.performanceProfileJson);
            if (profile.cycling.ftpWatts !== ftpWatts) {
              const saved = await accounts.updateProfile(userId, { performanceProfile: { ...profile, cycling: { ...profile.cycling, ftpWatts } } }, tx);
              if (!saved.ok) throw new OnboardingError({ ok: false, status: saved.status, error: saved.error });
            }
          }

          let sessionIds: number[] = [];
          if (plan) {
            const input = { ...catalogWorkoutToSessionInput(plan.workout), dates: [plan.date], timeLabel: null };
            const saved = await planner.saveSession(userId, input, undefined, { catalogWorkoutSlug: plan.workout.slug }, tx);
            if (!saved.ok) throw new OnboardingError({ ok: false, status: saved.status, error: saved.error });
            sessionIds = saved.sessionIds;
          }
          return { ok: true as const, onboarded: true, sessionIds };
        });
      } catch (error) {
        if (error instanceof OnboardingError) return error.failure;
        throw error;
      }
    },
  };
}

export const onboardingService = createOnboardingService();
