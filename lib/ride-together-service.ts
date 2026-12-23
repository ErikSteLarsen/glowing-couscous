import { createHmac } from 'node:crypto';
import { prisma } from './prisma.ts';
import { sign, type Ticket } from './ride-together/ticket.ts';
import { ALIAS_HINT, TOGETHER_OFF, parseTogetherSettings, type TogetherSettings } from './ride-together/settings.ts';
import { COURSES, courseForRide, isCourseId, type CourseId } from './ride/virtual-course.ts';

const TICKET_MS = 60_000;
const COUNTS_MS = 5_000;
const COUNTS_TIMEOUT_MS = 2_000;

const roomFor = (id: CourseId, revision?: 2) => `${id}.${revision ?? 1}`;

function readPrefs(json: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(json ?? '{}');
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

export function createRideTogetherService({
  db = prisma,
  /** The realtime service, such as wss://together.example. Without it and the secret, riding together doesn't exist. */
  url = process.env.RIDE_TOGETHER_URL,
  secret = process.env.RIDE_TOGETHER_SECRET,
  fetcher = fetch as typeof fetch,
  now = () => Date.now(),
}: { db?: Pick<typeof prisma, 'user'>; url?: string; secret?: string; fetcher?: typeof fetch; now?: () => number } = {}) {
  let counted: { at: number; riding: Promise<Partial<Record<CourseId, number>>> } | null = null;

  async function getSettings(userId: number): Promise<TogetherSettings> {
    const user = await db.user.findUnique({ where: { id: userId }, select: { prefsJson: true } });
    return parseTogetherSettings(readPrefs(user?.prefsJson ?? null).rideTogether) ?? TOGETHER_OFF;
  }

  async function countRiding(): Promise<Partial<Record<CourseId, number>>> {
    try {
      const ids = Object.keys(COURSES).filter(isCourseId);
      const authorization = await sign(secret!, { rooms: ids.map((id) => roomFor(id, 2)), expiresAt: now() + TICKET_MS });
      const response = await fetcher(`${url!.replace(/^ws/, 'http')}/riding`, { headers: { authorization }, signal: AbortSignal.timeout(COUNTS_TIMEOUT_MS), cache: 'no-store' });
      if (!response.ok) return {};
      const counts = await response.json() as Record<string, unknown>;
      return Object.fromEntries(ids.flatMap((id) => { const n = counts[roomFor(id, 2)]; return typeof n === 'number' ? [[id, n]] : []; }));
    } catch {
      return {};
    }
  }

  return {
    available: Boolean(url && secret),
    getSettings,

    async saveSettings(userId: number, input: unknown) {
      const settings = parseTogetherSettings(input);
      if (!settings) return { ok: false as const, status: 400, error: `Choose a name other riders will see. ${ALIAS_HINT}` };
      const user = await db.user.findUnique({ where: { id: userId }, select: { prefsJson: true, updatedAt: true } });
      if (!user) return { ok: false as const, status: 404, error: 'Account not found.' };
      // Keeps updatedAt: it guards the Profile form, which this doesn't touch.
      await db.user.update({ where: { id: userId }, data: { prefsJson: JSON.stringify({ ...readPrefs(user.prefsJson), rideTogether: settings }), updatedAt: user.updatedAt }, select: { id: true } });
      return { ok: true as const, settings };
    },

    /** How many ride each course now. Empty when the service can't be reached. Shared by everyone for a few seconds. */
    riding() {
      if (!url || !secret) return Promise.resolve({});
      if (!counted || now() - counted.at > COUNTS_MS) counted = { at: now(), riding: countRiding() };
      return counted.riding;
    },

    /** A pass into the course's room, or null when the rider hasn't turned riding together on. */
    async ticket(userId: number, course: { id: unknown; revision: unknown }) {
      if (!url || !secret || !isCourseId(course.id) || (course.revision !== undefined && course.revision !== 2)) return null;
      const settings = await getSettings(userId);
      if (!settings.enabled) return null;
      const selection = { id: course.id, revision: course.revision as 2 | undefined };
      const ticket: Ticket = {
        room: roomFor(selection.id, selection.revision),
        lapM: courseForRide(selection).lengthM,
        // The realtime service can tell one rider's devices apart, but not whose account it is.
        rider: createHmac('sha256', secret).update(`rider:${userId}`).digest('base64url').slice(0, 22),
        name: settings.alias,
        expiresAt: now() + TICKET_MS,
      };
      return { url: `${url}/ride`, ticket: await sign(secret, ticket) };
    },
  };
}

export const rideTogetherService = createRideTogetherService();
