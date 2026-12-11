import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.ts';
import { normalizeOverviewCards, parsePrefsJson } from './overview-preferences.ts';
import { normalizePerformanceProfile, parsePerformanceProfileJson, serializePerformanceProfile, validatePerformanceProfile } from './performance-profile.ts';
import { parseTrainingSports } from './training-setup.ts';

type AccountServiceDeps = {
  db?: typeof prisma;
};

type ProfileTransaction = Pick<Prisma.TransactionClient, 'user'>;

export function createAccountService({ db = prisma }: AccountServiceDeps = {}) {
  return {
    async getControls(userId: number) {
      const account = await db.user.findUnique({
        where: { id: userId },
        select: { email: true, passwordHash: true, accounts: { select: { provider: true } }, stravaConnection: { select: { athleteName: true } } },
      });
      if (!account) return null;
      return { email: account.email, hasPassword: Boolean(account.passwordHash), providers: [...new Set(account.accounts.map((entry) => entry.provider))], strava: account.stravaConnection ? { connected: true, athleteName: account.stravaConnection.athleteName } : { connected: false, athleteName: null } };
    },

    async signOutEverywhere(userId: number) {
      await db.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } }, select: { id: true } });
    },

    async getAccount(userId: number) {
      const account = await db.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, prefsJson: true, performanceProfileJson: true, updatedAt: true },
      });
      return account ? { ...account, name: account.name ?? '', performanceProfile: parsePerformanceProfileJson(account.performanceProfileJson) } : null;
    },

    /** Pass `transaction` to make the save part of a caller's transaction; otherwise it runs in its own. */
    async updateProfile(userId: number, input: Record<string, unknown>, transaction?: ProfileTransaction) {
      const { name, overviewCards, performanceProfile, expectedUpdatedAt, trainingSports } = input;
      if (name === undefined && overviewCards === undefined && performanceProfile === undefined && trainingSports === undefined) return { ok: false as const, status: 400, error: 'There are no changes to save.' };
      if (trainingSports !== undefined && !parseTrainingSports(trainingSports)) return { ok: false as const, status: 400, error: 'Choose at least one sport.' };
      if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 200)) return { ok: false as const, status: 400, error: 'Enter a name of 1–200 characters.' };
      if (overviewCards !== undefined && !Array.isArray(overviewCards)) return { ok: false as const, status: 400, error: 'Something went wrong. Reload the page and try again.' };
      if (performanceProfile !== undefined) {
        const error = validatePerformanceProfile(performanceProfile);
        if (error) return { ok: false as const, status: 400, error };
      }
      if (expectedUpdatedAt !== undefined && (typeof expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(expectedUpdatedAt)))) return { ok: false as const, status: 400, error: 'Something went wrong. Reload the page and try again.' };
      const save = async (tx: ProfileTransaction) => {
        const existing = await tx.user.findUnique({ where: { id: userId }, select: { prefsJson: true, updatedAt: true } });
        if (!existing) return { ok: false as const, status: 404, error: 'Account not found.' };
        if (typeof expectedUpdatedAt === 'string' && existing.updatedAt.getTime() !== Date.parse(expectedUpdatedAt)) return { ok: false as const, status: 409, error: 'Your Profile was changed in another tab or window. Reload the page before saving these changes.' };
        const updatedAt = new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1));
        const result = await tx.user.updateMany({
          where: { id: userId, updatedAt: existing.updatedAt },
          data: {
            ...(typeof name === 'string' ? { name: name.trim() } : {}),
            ...(overviewCards !== undefined || trainingSports !== undefined ? { prefsJson: JSON.stringify({ ...parsePrefsJson(existing.prefsJson), ...(overviewCards !== undefined ? { overviewCards: normalizeOverviewCards(overviewCards) } : {}), ...(trainingSports !== undefined ? { trainingSports: parseTrainingSports(trainingSports) } : {}) }) } : {}),
            ...(performanceProfile !== undefined ? { performanceProfileJson: serializePerformanceProfile(normalizePerformanceProfile(performanceProfile)) } : {}),
            updatedAt,
          },
        });
        if (result.count !== 1) return { ok: false as const, status: 409, error: 'Your Profile changed while saving. Reload the page and try again.' };
        return { ok: true as const, updatedAt: updatedAt.toISOString() };
      };
      return transaction ? save(transaction) : db.$transaction(save);
    },
  };
}

export const accountService = createAccountService();
