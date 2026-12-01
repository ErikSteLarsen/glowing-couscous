import { createHash } from 'node:crypto';
import { prisma } from './prisma.ts';

type RateLimitRule = { scope: string; limit: number; windowMs: number };
type RateLimitDb = Pick<typeof prisma, '$queryRaw' | '$executeRaw'>;

const MINUTE = 60_000;

/** Attempts allowed per fixed window. Counters live in AuthRateLimit so every server instance shares them. */
export const authRateLimits = {
  signInClient: { scope: 'sign-in:client', limit: 100, windowMs: 15 * MINUTE },
  signInClientEmail: { scope: 'sign-in:client-email', limit: 30, windowMs: 15 * MINUTE },
  // Loose account-wide cap against distributed guessing; one client cannot reach it alone.
  signInEmail: { scope: 'sign-in:email', limit: 200, windowMs: 60 * MINUTE },
  signUpClient: { scope: 'sign-up:client', limit: 10, windowMs: 60 * MINUTE },
  // Signed-in password checks for changing the password or email, per account.
  credentialChangeUser: { scope: 'credential-change:user', limit: 5, windowMs: 15 * MINUTE },
} satisfies Record<string, RateLimitRule>;

const STALE_AFTER_MS = 24 * 60 * MINUTE;

function rateLimitKey(rule: RateLimitRule, subject: string) {
  return `${rule.scope}:${createHash('sha256').update(subject.trim().toLowerCase()).digest('hex')}`;
}

/** The client address Vercel reports; null when the request has none (local runs, tests). */
export function clientAddressOf(request: Request | undefined) {
  const headers = request?.headers;
  const address = headers?.get('x-real-ip') ?? headers?.get('x-forwarded-for')?.split(',')[0];
  return address?.trim() || null;
}

export function createAuthRateLimiter({
  db = prisma as RateLimitDb,
  now = () => new Date(),
  random = Math.random,
}: { db?: RateLimitDb; now?: () => Date; random?: () => number } = {}) {
  return {
    /** Counts one attempt and reports whether it is within the limit. */
    async consume(rule: RateLimitRule, subject: string | null) {
      if (!subject) return true;
      const at = now();
      const windowStart = new Date(at.getTime() - rule.windowMs);
      if (random() < 0.01) {
        await db.$executeRaw`DELETE FROM "AuthRateLimit" WHERE "windowStartedAt" < ${new Date(at.getTime() - STALE_AFTER_MS)}`;
      }
      const rows = await db.$queryRaw<Array<{ count: number }>>`
        INSERT INTO "AuthRateLimit" ("key", "windowStartedAt", "count")
        VALUES (${rateLimitKey(rule, subject)}, ${at}, 1)
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE WHEN "AuthRateLimit"."windowStartedAt" <= ${windowStart} THEN 1 ELSE "AuthRateLimit"."count" + 1 END,
          "windowStartedAt" = CASE WHEN "AuthRateLimit"."windowStartedAt" <= ${windowStart} THEN ${at} ELSE "AuthRateLimit"."windowStartedAt" END
        RETURNING "count"`;
      return Number(rows[0]?.count ?? 0) <= rule.limit;
    },
    async clear(rule: RateLimitRule, subject: string) {
      await db.$executeRaw`DELETE FROM "AuthRateLimit" WHERE "key" = ${rateLimitKey(rule, subject)}`;
    },
  };
}

export const authRateLimiter = createAuthRateLimiter();
