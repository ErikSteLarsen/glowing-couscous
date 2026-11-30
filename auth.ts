import NextAuth from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import Google from 'next-auth/providers/google';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { parseApplicationUserId } from '@/lib/auth-principal';
import { authConfig } from '@/auth.config';
import { isPlausibleEmailAddress, normalizeEmailAddress } from '@/lib/email-address';

const googleClientId = process.env.AUTH_GOOGLE_ID ?? process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET ?? process.env.GOOGLE_CLIENT_SECRET;
const googleProvider =
  googleClientId && googleClientSecret
    ? Google({ clientId: googleClientId, clientSecret: googleClientSecret, checks: ['pkce', 'state'] })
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
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        const email = normalizeEmailAddress(String(credentials.email));
        const password = String(credentials.password);
        if (!isPlausibleEmailAddress(email) || Buffer.byteLength(password, 'utf8') > 72) return null;
        const user = await prisma.user.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } },
        });
        if (!user?.passwordHash) return null;
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;
        return { id: String(user.id), email: user.email, name: user.name, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
  callbacks: {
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
          token.role = user.role ?? null;
          token.sessionVersion = sessionVersion;
          token.signInProvider = account?.provider;
          token.authenticatedAt = Date.now();
        }
        const userId = parseApplicationUserId(token.userId);
        if (!user && userId !== null) {
          const dbUser = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true, name: true, email: true, sessionVersion: true },
          });
          if (!dbUser || dbUser.sessionVersion !== (token.sessionVersion ?? 0)) return null;
          if (trigger === 'update' || !token.role) {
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
