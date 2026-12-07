export const account = { id: 7, name: 'Athlete', email: 'athlete@example.test' };
export const authState = { session: null };
export const auth = async () => authState.session;

export const savedSessions = [];

export const prisma = {
  user: { findUnique: async ({ where }) => where.id === account.id ? { id: account.id } : null },
  session: {
    findMany: async () => [],
    async create({ data }) {
      const session = { ...data, id: 41 + savedSessions.length };
      savedSessions.push(session);
      return { id: session.id };
    },
  },
  activity: {
    async findFirst({ where }) {
      const match = savedSessions.find(({ activity }) =>
        activity.create.athleteId === where.athleteId && activity.create.importFingerprint === where.importFingerprint);
      return match ? { sessionId: match.id, session: match } : null;
    },
  },
};
