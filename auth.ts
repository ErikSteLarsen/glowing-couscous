import NextAuth from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import Google from 'next-auth/providers/google';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { isAppRole, normalizeStoredRole, parseApplicationUserId } from '@/lib/auth-principal';
import { loadValidSessionIdentity } from '@/lib/auth-session-identity';
import { authConfig } from '@/auth.config';
import { isPlausibleEmailAddress, normalizeEmailAddress } from '@/lib/email-address';
import { secureGoogleLinkedAccount } from '@/lib/google-account-link';
import { authRateLimiter, authRateLimits, clientAddressOf } from '@/lib/auth-rate-limit';

const googleClientId = process.env.AUTH_GOOGLE_ID ?? process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET ?? process.env.GOOGLE_CLIENT_SECRET;
const googleProvider =
  googleClientId && googleClientSecret
    ? Google({
        clientId: googleClientId,
        clientSecret: googleClientSecret,
        checks: ['pkce', 'state'],
        // Google proves ownership of the address; the signIn callback refuses
        // unverified ones, and the linkAccount event drops any password the
        // owner never verified, so a Google login may join an existing account.
        allowDangerousEmailAccountLinking: true,
      })
    : null;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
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
        const withinClientLimit = await authRateLimiter.consume(authRateLimits.signInClient, clientAddressOf(request));
        const withinEmailLimit = await authRateLimiter.consume(authRateLimits.signInEmail, email);
        if (!withinClientLimit || !withinEmailLimit) return null;
        const user = await prisma.user.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } },
        });
        if (!user?.passwordHash) return null;
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;
        await authRateLimiter.clear(authRateLimits.signInEmail, email);
        return { id: String(user.id), email: user.email, name: user.name, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
  events: {
    async linkAccount({ user, account }) {
      const userId = parseApplicationUserId(user.id);
      if (account.provider === 'google' && userId !== null) await secureGoogleLinkedAccount(prisma, userId);
    },
  },
  callbacks: {
    signIn({ account, profile }) {
      if (account?.provider === 'google') return profile?.email_verified === true;
      return true;
    },
    async jwt({ token, user, trigger, account }) {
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
