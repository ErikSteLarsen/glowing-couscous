import type { PrismaClient } from '@prisma/client';

type LinkDb = Pick<PrismaClient, 'user'>;

/**
 * Runs when a Google login is attached to an account. Sign-up never verifies
 * email, so a password on an unverified account may have been set by someone
 * else who registered the address first. Google has now proven ownership:
 * drop that password, end its sessions, and mark the email verified.
 */
export async function secureGoogleLinkedAccount(db: LinkDb, userId: number, at = new Date()) {
  await db.user.updateMany({
    where: { id: userId, emailVerified: null, passwordHash: { not: null } },
    data: { passwordHash: null, sessionVersion: { increment: 1 } },
  });
  await db.user.updateMany({ where: { id: userId, emailVerified: null }, data: { emailVerified: at } });
}
