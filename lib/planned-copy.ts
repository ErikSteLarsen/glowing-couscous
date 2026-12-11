import type { Prisma } from '@prisma/client';

/**
 * How far from the ride day a planned workout still counts as "the one you meant": a workout planned up to a week
 * ahead, or missed up to a week ago, is ridden as that planned session instead of as a new copy.
 */
const PLANNED_COPY_WINDOW_DAYS = 7;

/** Sources of workouts the athlete planned themselves, from My workouts, a template or the public library. */
const SELF_PLANNED_SOURCES = ['athlete', 'athlete-template', 'athlete-library-copy'];

type DayKey = string;

function dayMs(day: DayKey) {
  return Date.parse(`${day}T00:00:00.000Z`);
}

function shiftDay(day: DayKey, days: number): DayKey {
  return new Date(dayMs(day) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `day` to `other`: 1 is tomorrow, -1 yesterday. */
function daysBetween(day: DayKey, other: DayKey): number {
  return Math.round((dayMs(other) - dayMs(day)) / 86_400_000);
}

/** Planned dates are stored at UTC midnight (plus a time of day) of the athlete's day. */
export function plannedWindow(day: DayKey, windowDays = PLANNED_COPY_WINDOW_DAYS): { gte: Date; lt: Date } {
  return { gte: new Date(dayMs(shiftDay(day, -windowDays))), lt: new Date(dayMs(shiftDay(day, windowDays + 1))) };
}

/**
 * Order of preference around `day`: that day first, then the coming days nearest first, then missed days most
 * recent first. Lower is preferred.
 */
function plannedDayRank(day: DayKey, plannedDay: DayKey): number {
  const offset = daysBetween(day, plannedDay);
  return offset >= 0 ? offset * 2 : -offset * 2 + 1 + PLANNED_COPY_WINDOW_DAYS * 2;
}

export function sortByPlannedDay<T>(day: DayKey, items: T[], dayOf: (item: T) => DayKey): T[] {
  return [...items].sort((left, right) => plannedDayRank(day, dayOf(left)) - plannedDayRank(day, dayOf(right)));
}

/** "today", "tomorrow", "yesterday", or a short weekday and date such as "Sat 13 Dec". */
function relativeDayLabel(day: DayKey, plannedDay: DayKey): string {
  const offset = daysBetween(day, plannedDay);
  if (offset === 0) return 'today';
  if (offset === 1) return 'tomorrow';
  if (offset === -1) return 'yesterday';
  return new Date(dayMs(plannedDay)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "Planned tomorrow", "Planned Sat 13 Dec", or "Missed yesterday" for a past day still not done. */
export function plannedDayLabel(day: DayKey, plannedDay: DayKey): string {
  return `${daysBetween(day, plannedDay) < 0 ? 'Missed' : 'Planned'} ${relativeDayLabel(day, plannedDay)}`;
}

/** `plannedDayLabel` inside a sentence: "planned tomorrow", "missed yesterday". */
export function plannedDayPhrase(day: DayKey, plannedDay: DayKey): string {
  const label = plannedDayLabel(day, plannedDay);
  return label.charAt(0).toLowerCase() + label.slice(1);
}

export type WorkoutIdentity = { sport: string; title: string; catalogWorkoutSlug?: string | null };

/** A planned, not yet done session of the same workout the athlete planned themselves, within the window around `day`. */
export function plannedCopyWhere(athleteId: number, workout: WorkoutIdentity, day: DayKey, windowDays = PLANNED_COPY_WINDOW_DAYS): Prisma.SessionWhereInput {
  return {
    athleteId,
    sport: workout.sport,
    // A renamed copy of the same public workout still counts as planned.
    OR: workout.catalogWorkoutSlug ? [{ title: workout.title }, { catalogWorkoutSlug: workout.catalogWorkoutSlug }] : [{ title: workout.title }],
    source: { in: SELF_PLANNED_SOURCES },
    status: 'planned',
    date: plannedWindow(day, windowDays),
    activity: { is: null },
    rideWorkoutLink: { is: null },
  };
}

/** The same test as `plannedCopyWhere`, for sessions already loaded. */
export function isPlannedCopyOf(workout: WorkoutIdentity, session: WorkoutIdentity & { source: string }): boolean {
  return session.sport === workout.sport && SELF_PLANNED_SOURCES.includes(session.source)
    && (session.title === workout.title || (Boolean(workout.catalogWorkoutSlug) && session.catalogWorkoutSlug === workout.catalogWorkoutSlug));
}

/** The preferred planned copy around `day`, by `plannedDayRank`. */
export function nearestPlanned<T extends { id: number; date: Date | null }>(day: DayKey, sessions: T[]): T | null {
  const dated = sessions.filter((session): session is T & { date: Date } => session.date !== null);
  return sortByPlannedDay(day, dated, (session) => session.date.toISOString().slice(0, 10))[0] ?? null;
}
