import { isPlacementDate, validateTemplateDateRange, validateWeekRange } from './template-period.ts';

export const ROUTINE_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export type RoutineBlock = {
  kind: string; zone: number; durationSec: number; reps: number | null;
  targetType: string | null; targetMode?: string | null; targetReference?: string | null;
  targetLow: number | null; targetHigh: number | null;
  targetLowDecimal?: string | null; targetHighDecimal?: string | null;
  note: string | null; skipped?: boolean; sortOrder: number;
};
/**
 * One planned workout: a saved workout by id, or a public workout by slug.
 * Entries on the same weekday with the same `choiceGroup` are alternatives:
 * the athlete picks one of them each week when adding the plan to the Calendar.
 */
export type RoutineSelection = { weekday: number; choiceGroup?: number } & (
  | { workoutId: number; catalogWorkoutSlug?: undefined }
  | { workoutId?: undefined; catalogWorkoutSlug: string }
);
export type RoutineEntry = RoutineSelection & {
  title: string; sport: string;
  sourceCatalogWorkoutSlug?: string;
  summary: string | null; sportMetricsJson: string | null;
  blocks: RoutineBlock[];
};
export type TemplateRoutine = { version: 1; entries: RoutineEntry[] };

/** Plain checks rather than zod: client components import this module. */
export function isRoutineSelection(value: unknown): value is RoutineSelection {
  if (typeof value !== 'object' || value === null) return false;
  const { weekday, workoutId, catalogWorkoutSlug, choiceGroup } = value as Record<string, unknown>;
  if (!Number.isInteger(weekday) || (weekday as number) < 0 || (weekday as number) > 6) return false;
  if (choiceGroup !== undefined && (!Number.isInteger(choiceGroup) || (choiceGroup as number) < 0 || (choiceGroup as number) >= 70)) return false;
  return catalogWorkoutSlug === undefined
    ? Number.isSafeInteger(workoutId) && (workoutId as number) > 0
    : workoutId === undefined && typeof catalogWorkoutSlug === 'string' && catalogWorkoutSlug.length > 0 && catalogWorkoutSlug.length <= 160;
}

export function parseTemplateRoutine(json: string | null | undefined): TemplateRoutine | null {
  if (!json) return null;
  try {
    const value = JSON.parse(json) as TemplateRoutine;
    if (value.version !== 1 || !Array.isArray(value.entries) || !value.entries.length || value.entries.length > 70) return null;
    if (value.entries.some(entry => !isRoutineSelection(entry) ||
      (entry.sourceCatalogWorkoutSlug !== undefined && typeof entry.sourceCatalogWorkoutSlug !== 'string') || typeof entry.title !== 'string' ||
      typeof entry.sport !== 'string' || !Array.isArray(entry.blocks) || !entry.blocks.length ||
      entry.blocks.some(block => !Number.isFinite(block.durationSec) || block.durationSec <= 0 || !Number.isInteger(block.sortOrder)))) return null;
    return value;
  } catch { return null; }
}

/** A routine slot: one workout, or alternatives the athlete picks between each week. */
export type RoutineSlot<Entry = RoutineEntry> = { id: string; weekday: number; entries: Array<{ id: string; entry: Entry }> };

/** Slots in saved order; a choice sits where its first alternative was saved. */
export function routineSlots<Entry extends Pick<RoutineSelection, 'weekday' | 'choiceGroup'>>(entries: readonly Entry[]): RoutineSlot<Entry>[] {
  const slots: RoutineSlot<Entry>[] = [];
  const groups = new Map<string, RoutineSlot<Entry>>();
  entries.forEach((entry, index) => {
    const option = { id: `entry-${index}`, entry };
    const groupKey = entry.choiceGroup === undefined ? null : `${entry.weekday}:${entry.choiceGroup}`;
    const group = groupKey ? groups.get(groupKey) : undefined;
    if (group) { group.entries.push(option); return; }
    const slot = { id: option.id, weekday: entry.weekday, entries: [option] };
    slots.push(slot);
    if (groupKey) groups.set(groupKey, slot);
  });
  return slots;
}

/** Each slot's option for each week, by slot id: one id for every week, or one per week. */
export type WeeklyChoices = Readonly<Record<string, string | readonly string[]>>;

/** The option ids picked for one week (0-based); unlisted slots use their first option. */
export function choicesForWeek(choices: WeeklyChoices, week: number): Record<string, string> {
  return Object.fromEntries(Object.entries(choices).flatMap(([slotId, choice]) => {
    const option = typeof choice === 'string' ? choice : choice[week];
    return option === undefined ? [] : [[slotId, option]];
  }));
}

/** Null when every choice names an option of a slot that offers a choice, for each of `weeks`. */
export function validateWeeklyChoices(slots: ReadonlyArray<{ id: string; options: ReadonlyArray<{ id: string }> }>, choices: WeeklyChoices, weeks: number) {
  for (const [slotId, choice] of Object.entries(choices)) {
    const slot = slots.find(item => item.id === slotId);
    const picks = typeof choice === 'string' ? [choice] : choice;
    if (!slot || (typeof choice !== 'string' && picks.length !== weeks) || picks.some(pick => !slot.options.some(option => option.id === pick))) {
      return 'One of those workout options is unavailable. Choose another option.';
    }
  }
  return null;
}

function routineWeekday(date: string) {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
}

export function validateRoutineDates(dates: string[]) {
  if (!dates.length || dates.some(date => !isPlacementDate(date))) return 'Choose valid calendar dates.';
  // Whole weeks from a Monday, or (older clients) one calendar month.
  return dates.length % 7 === 0 && validateWeekRange(dates) === null ? null : validateTemplateDateRange(dates, dates.length === 7 ? 'week' : 'month');
}

/**
 * Date order, then saved within-day order; empty weekdays produce no sessions.
 * Choices pick one alternative per week, counted in sevens from the first date.
 */
export function expandTemplateRoutine(routine: TemplateRoutine, dates: string[], choices: WeeklyChoices = {}) {
  const slots = routineSlots(routine.entries);
  return dates.flatMap((date, index) => {
    const picked = choicesForWeek(choices, Math.floor(index / 7));
    return slots.filter(slot => slot.weekday === routineWeekday(date)).map(slot => ({
      date,
      entry: (slot.entries.find(option => option.id === picked[slot.id]) ?? slot.entries[0]).entry,
    }));
  });
}
