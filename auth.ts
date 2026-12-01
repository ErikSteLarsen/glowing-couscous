import NextAuth, { CredentialsSignin, type NextAuthConfig } from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import type { Adapter, AdapterUser } from 'next-auth/adapters';
import { decode, type JWT } from 'next-auth/jwt';
import Google from 'next-auth/providers/google';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { isAppRole, normalizeStoredRole, parseApplicationUserId } from '@/lib/auth-principal';
import { loadOAuthSessionUser, loadValidSessionIdentity, lockSessionVersion } from '@/lib/auth-session-identity';
import { authConfig } from '@/auth.config';
import { isPlausibleEmailAddress, normalizeEmailAddress } from '@/lib/email-address';
import { authRateLimiter, authRateLimits, clientAddressOf } from '@/lib/auth-rate-limit';
import { acceptSessionRotation } from '@/lib/auth-session-rotation';
import { recordUsageSignIn } from '@/lib/admin-usage-service';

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

const config = {
  ...authConfig,
  adapter: prismaAdapter,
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
        try {
          await recordUsageSignIn({ userId, sessionVersion, signedInAt: new Date(token.authenticatedAt) });
        } catch {
          // Usage reporting must not block authentication or log account details.
          console.error(JSON.stringify({ event: 'usage_sign_in_write_failed' }));
        }
      }
      const userId = parseApplicationUserId(token.userId);
      if (!user) {
        if (userId === null) return null;
        // The credential change route signs this proof for the session that made the change.
        const rotatedVersion = trigger === 'update' ? acceptSessionRotation(session, token) : null;
        if (rotatedVersion !== null) token.sessionVersion = rotatedVersion;
        const dbUser = await loadValidSessionIdentity(userId, token.sessionVersion);
        if (!dbUser) return null;
        token.email = dbUser.email;
        if (trigger === 'update' || !isAppRole(token.role)) {
          token.role = dbUser.role;
          token.name = dbUser.name;
        }
      }
      return token;
    },
    session: authConfig.callbacks.session,
  },
} satisfies NextAuthConfig;

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth((request) => {
  if (!request) return config;

  // Auth.js decodes the session and resolves its subject through getUser before
  // calling jwt(). Keep that lookup tied to the version decoded in this request.
  let sessionToken: JWT | null = null;
  let linkSession: { userId: number; sessionVersion: number } | undefined;
  const adapter: Adapter = {
    ...prismaAdapter,
    async getUser(subject) {
      const user = await loadOAuthSessionUser(subject, sessionToken);
      if (!user) return null;
      linkSession = { userId: user.id, sessionVersion: user.sessionVersion };
      // Keep the integer ID expected by the other Prisma adapter methods.
      return user as unknown as AdapterUser;
    },
    async linkAccount(account) {
      if (!linkSession) {
        await prismaAdapter.linkAccount?.(account);
        return;
      }
      const { userId, sessionVersion } = linkSession;
      await prisma.$transaction(async (tx) => {
        if (parseApplicationUserId(account.userId) !== userId || await lockSessionVersion(tx, userId) !== sessionVersion) {
          throw new Error('The session changed before the Google account could be linked');
        }
        await tx.account.create({ data: { ...account, userId } });
      }, { isolationLevel: 'ReadCommitted' });
    },
  };

  return {
    ...config,
    adapter,
    jwt: {
      async decode(params) {
        sessionToken = await decode(params);
        return sessionToken;
      },
    },
  };
});
