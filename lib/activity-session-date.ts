import { endOfWeek, format, parseISO, startOfWeek } from 'date-fns';
import type { Prisma } from '@prisma/client';

export type WeekPlanDatabase = { plan: { upsert(args: Prisma.PlanUpsertArgs): Promise<{ id: number }> } };

export async function findOrCreatePlan(db: WeekPlanDatabase, athleteId: number, dateInput: string) {
  const date = parseISO(dateInput);
  const startDate = startOfWeek(date, { weekStartsOn: 1 });
  return upsertWeekPlan(db, athleteId, startDate, endOfWeek(date, { weekStartsOn: 1 }), `Week of ${format(startDate, 'd MMM yyyy')}`);
}

/**
 * The athlete's one plan row for a week. The unique (athlete, start, end) index makes this a
 * single INSERT ... ON CONFLICT, so concurrent saves share a row instead of racing to create
 * two, and a conflict never aborts the caller's transaction.
 */
function upsertWeekPlan(db: WeekPlanDatabase, athleteId: number, startDate: Date, endDate: Date, name: string) {
  return db.plan.upsert({
    where: { athleteId_startDate_endDate: { athleteId, startDate, endDate } },
    create: { athleteId, name, startDate, endDate },
    // A no-op write: an empty update makes Prisma fall back to a racy read-then-insert.
    update: { athleteId },
  });
}

