import type { Prisma } from './generated/prisma/client.ts';
import { prisma } from './prisma.ts';
import { accountService } from './account-service.ts';
import { isOnboardingFtp } from './onboarding.ts';
import { parsePerformanceProfileJson } from './performance-profile.ts';

type OnboardingTransaction = Pick<Prisma.TransactionClient, 'user'>;
type OnboardingDatabase = Pick<typeof prisma, 'user'> & {
  $transaction<T>(run: (tx: OnboardingTransaction) => Promise<T>): Promise<T>;
};

type OnboardingDeps = {
  db?: OnboardingDatabase;
  accounts?: Pick<typeof accountService, 'updateProfile'>;
  now?: () => Date;
};

type Failure = { ok: false; status: number; error: string };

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

export function createOnboardingService({
  db = prisma as unknown as OnboardingDatabase,
  accounts = accountService,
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

    async complete(userId: number, input: unknown): Promise<{ ok: true; onboarded: boolean } | Failure> {
      const record = asRecord(input);
      const ftpWatts = record.ftpWatts ?? null;
      if (ftpWatts !== null && !isOnboardingFtp(ftpWatts)) return { ok: false, status: 400, error: 'Choose an FTP with the slider.' };

      try {
        return await db.$transaction(async (tx) => {
          const claim = await tx.user.updateMany({ where: { id: userId, onboardedAt: null }, data: { onboardedAt: now() } });
          if (claim.count !== 1) return { ok: true as const, onboarded: false };

          if (ftpWatts !== null) {
            // The claim holds the user row, so this read-merge-write cannot lose a parallel Profile save.
            const user = await tx.user.findUnique({ where: { id: userId }, select: { performanceProfileJson: true } });
            const profile = parsePerformanceProfileJson(user?.performanceProfileJson);
            if (profile.cycling.ftpWatts !== ftpWatts) {
              const saved = await accounts.updateProfile(userId, { performanceProfile: { ...profile, cycling: { ...profile.cycling, ftpWatts } } }, tx);
              if (!saved.ok) throw new OnboardingError({ ok: false, status: saved.status, error: saved.error });
            }
          }

          return { ok: true as const, onboarded: true };
        });
      } catch (error) {
        if (error instanceof OnboardingError) return error.failure;
        throw error;
      }
    },
  };
}

export const onboardingService = createOnboardingService();
