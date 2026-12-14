import type { FeedbackStatus, PrismaClient } from './generated/prisma/client.ts';
import { prisma } from './prisma.ts';

export const feedbackStatuses = ['NEW', 'TRIAGED', 'RESOLVED'] as const satisfies readonly FeedbackStatus[];
const FEEDBACK_MAX_LENGTH = 4000;
const DAILY_LIMIT = 20;
const DAY_MS = 86_400_000;

export function isFeedbackStatus(value: unknown): value is FeedbackStatus {
  return typeof value === 'string' && (feedbackStatuses as readonly string[]).includes(value);
}

type FeedbackDb = Pick<PrismaClient, 'feedback' | '$transaction'>;

export function createFeedbackService({ db = prisma as FeedbackDb, now = () => new Date() }: { db?: FeedbackDb; now?: () => Date } = {}) {
  return {
    async submit(userId: number, input: { message: unknown; pagePath?: unknown }) {
      const message = typeof input.message === 'string' ? input.message.trim() : '';
      if (!message) return { ok: false as const, status: 400, error: 'Write a message first.' };
      if (message.length > FEEDBACK_MAX_LENGTH) return { ok: false as const, status: 400, error: `Keep it under ${FEEDBACK_MAX_LENGTH} characters.` };
      const pagePath = typeof input.pagePath === 'string' && input.pagePath.startsWith('/') ? input.pagePath.slice(0, 300) : null;
      // Lock the author's row so concurrent submissions count one another.
      const accepted = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
        const recent = await tx.feedback.count({ where: { userId, createdAt: { gt: new Date(now().getTime() - DAY_MS) } } });
        if (recent >= DAILY_LIMIT) return false;
        await tx.feedback.create({ data: { userId, message, pagePath } });
        return true;
      });
      return accepted
        ? { ok: true as const }
        : { ok: false as const, status: 429, error: 'You’ve sent a lot of feedback today. Try again tomorrow.' };
    },
    async listForAdmin(status: FeedbackStatus) {
      const [items, counts] = await Promise.all([
        db.feedback.findMany({
          where: { status },
          orderBy: { createdAt: status === 'NEW' ? 'asc' : 'desc' },
          take: 200,
          select: { id: true, message: true, pagePath: true, status: true, createdAt: true, user: { select: { name: true, email: true } } },
        }),
        db.feedback.groupBy({ by: ['status'], _count: { _all: true } }),
      ]);
      const totals = Object.fromEntries(feedbackStatuses.map((value) => [value, 0])) as Record<FeedbackStatus, number>;
      for (const row of counts) totals[row.status] = row._count._all;
      return { items, totals };
    },
    async setStatus(id: number, status: FeedbackStatus) {
      const result = await db.feedback.updateMany({ where: { id }, data: { status } });
      return result.count === 1;
    },
  };
}

export const feedbackService = createFeedbackService();
