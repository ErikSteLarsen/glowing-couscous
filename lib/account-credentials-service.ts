import bcrypt from 'bcryptjs';
import { prisma } from './prisma.ts';
import { isAdminEmail } from './admin.ts';
import { authRateLimiter, authRateLimits } from './auth-rate-limit.ts';
import { isPlausibleEmailAddress, normalizeEmailAddress } from './email-address.ts';
import { newPasswordProblem } from './password-rules.ts';

type Field = 'currentPassword' | 'newPassword' | 'confirmPassword' | 'email';
type Failure = { ok: false; status: number; error: string; field?: Field };
type Identity = { sessionVersion: number };
type Limiter = Pick<typeof authRateLimiter, 'consume' | 'clear'>;

const fail = (status: number, error: string, field?: Field): Failure => ({ ok: false, status, error, ...(field ? { field } : {}) });
const emailTaken = () => fail(409, 'An account with this email already exists.', 'email');

export function createAccountCredentialsService({
  db = prisma,
  limiter = authRateLimiter as Limiter,
  hashPassword = (password: string) => bcrypt.hash(password, 12),
  comparePassword = (password: string, hash: string) => bcrypt.compare(password, hash),
  adminEmails = process.env.ADMIN_EMAILS,
}: {
  db?: typeof prisma;
  limiter?: Limiter;
  hashPassword?: (password: string) => Promise<string>;
  comparePassword?: (password: string, hash: string) => Promise<boolean>;
  adminEmails?: string;
} = {}) {
  /** Counts the attempt, then checks the signed-in session is current and the password is right. */
  async function verifyCurrentPassword(userId: number, identity: Identity, currentPassword: string) {
    const subject = String(userId);
    if (!(await limiter.consume(authRateLimits.credentialChangeUser, subject))) {
      return fail(429, 'Too many attempts. Try again in 15 minutes.');
    }
    const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true, sessionVersion: true } });
    if (!user || user.sessionVersion !== identity.sessionVersion) return fail(401, 'You were signed out. Sign in again.');
    if (!user.passwordHash) return fail(400, 'You sign in with Google, so this account has no password to check.');
    if (!(await comparePassword(currentPassword, user.passwordHash))) {
      return fail(400, 'That isn’t your current password. Check it and try again.', 'currentPassword');
    }
    await limiter.clear(authRateLimits.credentialChangeUser, subject);
    return { ok: true as const, user: { ...user, passwordHash: user.passwordHash } };
  }

  function readCurrentPassword(value: unknown) {
    return typeof value === 'string' && value && Buffer.byteLength(value, 'utf8') <= 72 ? value : null;
  }

  return {
    async changePassword(userId: number, identity: Identity, input: Record<string, unknown>) {
      const { currentPassword, newPassword, confirmPassword } = input;
      const current = readCurrentPassword(currentPassword);
      if (!current) return fail(400, 'Enter your current password.', 'currentPassword');
      if (typeof newPassword !== 'string' || typeof confirmPassword !== 'string') return fail(400, 'Something went wrong. Reload the page and try again.');
      const problem = newPasswordProblem(newPassword);
      if (problem) return fail(400, problem, 'newPassword');
      if (confirmPassword !== newPassword) return fail(400, 'The new passwords don’t match. Type the same password in both fields.', 'confirmPassword');
      if (newPassword === current) return fail(400, 'Choose a password that’s different from your current one.', 'newPassword');

      const verified = await verifyCurrentPassword(userId, identity, current);
      if (!verified.ok) return verified;
      const passwordHash = await hashPassword(newPassword);
      // Same effect as a password reset: the new version signs out every other session.
      const changed = await db.$transaction(async (tx) => {
        const result = await tx.user.updateMany({
          where: { id: userId, sessionVersion: identity.sessionVersion, passwordHash: verified.user.passwordHash },
          data: { passwordHash, sessionVersion: { increment: 1 } },
        });
        if (result.count !== 1) return false;
        await tx.passwordResetToken.deleteMany({ where: { userId } });
        return true;
      });
      if (!changed) return fail(409, 'Your account changed while saving. Reload the page and try again.');
      return { ok: true as const, sessionVersion: { from: identity.sessionVersion, to: identity.sessionVersion + 1 } };
    },

    /**
     * Changes the sign-in email after checking the current password. TempoBuilder
     * can't send email yet, so the new address is not verified; like sign-up, it
     * refuses addresses in use and admin addresses, which only Google sign-in may claim.
     */
    async changeEmail(userId: number, identity: Identity, input: Record<string, unknown>) {
      if (typeof input.email !== 'string') return fail(400, 'Enter a valid email address', 'email');
      const email = normalizeEmailAddress(input.email);
      if (!isPlausibleEmailAddress(email)) return fail(400, 'Enter a valid email address', 'email');
      if (isAdminEmail(email, adminEmails)) return emailTaken();
      const current = readCurrentPassword(input.currentPassword);
      if (!current) return fail(400, 'Enter your current password.', 'currentPassword');

      const verified = await verifyCurrentPassword(userId, identity, current);
      if (!verified.ok) return verified;
      if (normalizeEmailAddress(verified.user.email) === email) return fail(400, 'That’s already your email address.', 'email');
      const existing = await db.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, id: { not: userId } }, select: { id: true } });
      if (existing) return emailTaken();
      try {
        const changed = await db.$transaction(async (tx) => {
          const result = await tx.user.updateMany({
            where: { id: userId, sessionVersion: identity.sessionVersion },
            data: { email, sessionVersion: { increment: 1 } },
          });
          if (result.count !== 1) return false;
          await tx.passwordResetToken.deleteMany({ where: { userId } });
          return true;
        });
        if (!changed) return fail(409, 'Your account changed while saving. Reload the page and try again.');
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return emailTaken();
        throw error;
      }
      return { ok: true as const, email, sessionVersion: { from: identity.sessionVersion, to: identity.sessionVersion + 1 } };
    },
  };
}

export const accountCredentialsService = createAccountCredentialsService();
