import NextAuth, { CredentialsSignin } from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import type { Adapter, AdapterUser } from 'next-auth/adapters';
import Google from 'next-auth/providers/google';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { isAppRole, normalizeStoredRole, parseApplicationUserId } from '@/lib/auth-principal';
import { loadValidSessionIdentity } from '@/lib/auth-session-identity';
import { authConfig } from '@/auth.config';
import { isPlausibleEmailAddress, normalizeEmailAddress } from '@/lib/email-address';
import { authRateLimiter, authRateLimits, clientAddressOf } from '@/lib/auth-rate-limit';
import { acceptSessionRotation } from '@/lib/auth-session-rotation';

/**
 * Sign-in is throttled. Auth.js puts `code` in the redirect URL, and signIn(..., { redirect: false })
 * returns it as `result.code`. Limits apply before the account lookup, so it says nothing about
 * whether the account exists.
 */
class SignInRateLimited extends CredentialsSignin {
  code = 'rate_limited';
}

const googleClientId = process.env.AUTH_GOOGLE_ID ?? process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET ?? process.env.GOOGLE_CLIENT_SECRET;
const googleProvider =
  googleClientId && googleClientSecret
    ? Google({ clientId: googleClientId, clientSecret: googleClientSecret, checks: ['pkce', 'state'] })
    : null;

const prismaAdapter = PrismaAdapter(prisma);
// Auth.js passes user IDs as strings (the session's `sub`), but User.id is an integer.
// Without this, a signed-in Google link (Profile → Connect Google) can't find the
// current user and falls back to the signed-out path.
const adapter: Adapter = {
  ...prismaAdapter,
  async getUser(id) {
    const userId = parseApplicationUserId(id);
    return userId === null ? null : (await prisma.user.findUnique({ where: { id: userId } })) as AdapterUser | null;
  },
};

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  adapter,
  providers: [
    ...(googleProvider ? [googleProvider] : []),
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) return null;
        const email = normalizeEmailAddress(String(credentials.email));
        const password = String(credentials.password);
        if (!isPlausibleEmailAddress(email) || Buffer.byteLength(password, 'utf8') > 72) return null;
        const client = clientAddressOf(request);
        if (!(await authRateLimiter.consume(authRateLimits.signInClient, client))) throw new SignInRateLimited();
        if (!(await authRateLimiter.consume(authRateLimits.signInClientEmail, client && `${client} ${email}`))) throw new SignInRateLimited();
        if (!(await authRateLimiter.consume(authRateLimits.signInEmail, email))) throw new SignInRateLimited();
        const user = await prisma.user.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } },
        });
        if (!user?.passwordHash) return null;
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;
        if (client) await authRateLimiter.clear(authRateLimits.signInClientEmail, `${client} ${email}`);
        return { id: String(user.id), email: user.email, name: user.name, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
  callbacks: {
    signIn({ account, profile }) {
      if (account?.provider === 'google') return profile?.email_verified === true;
      return true;
    },
    async jwt({ token, user, trigger, account, session }) {
      if (user) {
        const userId = parseApplicationUserId(user.id);
        if (userId === null) return null;
        // Keep the version read alongside the password hash. A reset during
        // verification must invalidate this sign-in along with existing sessions.
        const sessionVersion = account?.provider === 'credentials'
          ? user.sessionVersion
          : (await prisma.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } }))?.sessionVersion;
        if (sessionVersion === undefined) return null;
        token.userId = userId;
        token.role = normalizeStoredRole(user.role);
        token.sessionVersion = sessionVersion;
        token.signInProvider = account?.provider;
        token.authenticatedAt = Date.now();
      }
      const userId = parseApplicationUserId(token.userId);
      if (!user && userId !== null) {
        // Only the password-change route can produce this proof, for the session that made the change.
        const rotatedVersion = trigger === 'update' ? acceptSessionRotation(session, token) : null;
        if (rotatedVersion !== null) token.sessionVersion = rotatedVersion;
        const dbUser = await loadValidSessionIdentity(userId, token.sessionVersion);
        if (!dbUser) return null;
        if (trigger === 'update' || !isAppRole(token.role)) {
          token.role = dbUser.role;
          token.name = dbUser.name;
          token.email = dbUser.email;
        }
      }
      return token;
    },
    session: authConfig.callbacks.session,
  },
});
