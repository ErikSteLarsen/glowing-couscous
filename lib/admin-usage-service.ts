import type { PrismaClient } from './generated/prisma/client.ts';
import { prisma } from './prisma.ts';
import { weekStartOf } from './day-key.ts';
import { startOfDayInZone, todayInZone } from './user-time.ts';

export const MIN_USAGE_WORKOUT_MINUTES = 5;

export async function recordUsageSignIn(
  { userId, sessionVersion, signedInAt }: { userId: number; sessionVersion: number; signedInAt: Date },
  db: Pick<PrismaClient, '$executeRaw'> = prisma,
) {
  // Account preference writes use updatedAt for concurrency control.
  await db.$executeRaw`
    UPDATE "User" SET "lastSignInAt" = ${signedInAt}
    WHERE id = ${userId} AND "sessionVersion" = ${sessionVersion}
      AND ("lastSignInAt" IS NULL OR "lastSignInAt" < ${signedInAt})
  `;
}

type UsageCounts = {
  accounts: bigint;
  signUpsThisWeek: bigint;
  signedInToday: bigint;
  signedInThisWeek: bigint;
  completedSessions: bigint;
  completedThisWeek: bigint;
  accountsWithSessions: bigint;
};

export async function getAdminUsageStats(
  { timeZone, now = new Date() }: { timeZone: string; now?: Date },
  db: Pick<PrismaClient, '$queryRaw'> = prisma,
) {
  const today = todayInZone(timeZone, now);
  const dayStart = startOfDayInZone(today, timeZone);
  const weekStart = startOfDayInZone(weekStartOf(today), timeZone);
  const [counts] = await db.$queryRaw<UsageCounts[]>`
    WITH accounts AS (
      SELECT count(*) AS "accounts",
        count(*) FILTER (WHERE "createdAt" BETWEEN ${weekStart} AND ${now}) AS "signUpsThisWeek",
        count(*) FILTER (WHERE "lastSignInAt" BETWEEN ${dayStart} AND ${now}) AS "signedInToday",
        count(*) FILTER (WHERE "lastSignInAt" BETWEEN ${weekStart} AND ${now}) AS "signedInThisWeek"
      FROM "User"
    ), workouts AS (
      SELECT count(*) AS "completedSessions",
        count(*) FILTER (WHERE a."completedAt" >= ${weekStart}) AS "completedThisWeek",
        count(DISTINCT a."athleteId") AS "accountsWithSessions"
      FROM "Activity" a
      JOIN "Session" s ON s.id = a."sessionId" AND s."athleteId" = a."athleteId"
      WHERE s.status = 'completed'
        AND a."durationSec" >= ${MIN_USAGE_WORKOUT_MINUTES * 60}
        AND a."completedAt" <= ${now}
    )
    SELECT * FROM accounts CROSS JOIN workouts
  `;

  const accounts = Number(counts.accounts);
  const completedSessions = Number(counts.completedSessions);
  const accountsWithSessions = Number(counts.accountsWithSessions);
  return {
    accounts,
    signUpsThisWeek: Number(counts.signUpsThisWeek),
    signedInToday: Number(counts.signedInToday),
    signedInThisWeek: Number(counts.signedInThisWeek),
    completedSessions,
    completedThisWeek: Number(counts.completedThisWeek),
    accountsWithSessions,
    accountsWithSessionsShare: accounts > 0 ? accountsWithSessions / accounts : null,
    sessionsPerAccount: accounts > 0 ? completedSessions / accounts : null,
  };
}

const ACCOUNT_LIST_LIMIT = 500;

/** Names and emails of every account. Call only after the admin access check. */
export async function listAccountsForAdmin(db: Pick<PrismaClient, 'user'> = prisma, limit = ACCOUNT_LIST_LIMIT) {
  const [accounts, total] = await Promise.all([
    db.user.findMany({
      orderBy: [{ lastSignInAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: { id: true, name: true, email: true, lastSignInAt: true, createdAt: true },
    }),
    db.user.count(),
  ]);
  return { accounts, total };
}
