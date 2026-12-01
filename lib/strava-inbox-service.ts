import { prisma } from './prisma.ts';

type StravaInboxAction = 'discard' | 'restore';

export function createStravaInboxService({ db = prisma } = {}) {
  return {
    async reviewForUser(userId: number, ids: string[], action: StravaInboxAction) {
      // The relation constraint also handles disconnect/reconnect races without relinking a row.
      const result = await db.stravaInboxActivity.updateMany({
        where: { connection: { userId }, stravaActivityId: { in: ids } },
        data: { dismissedAt: action === 'discard' ? new Date() : null },
      });
      return { updated: result.count };
    },
  };
}

export const stravaInboxService = createStravaInboxService();
