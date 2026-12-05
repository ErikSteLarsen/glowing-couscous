export type PlanWorkoutOption = {
  id: string;
  title: string;
  sport: string;
  durationSec: number;
};

export type PlanSlot<Option extends PlanWorkoutOption = PlanWorkoutOption> = {
  id: string;
  weekday: number;
  label: string;
  options: readonly [Option, ...Option[]];
};

export type BuiltInPlanPreview = {
  slug: string;
  version: number;
  name: string;
  summary: string;
  volumeLabel: string;
  volumeNote?: string;
  slots: PlanSlot[];
};

export function selectPlanWorkouts<Option extends PlanWorkoutOption>(
  slots: readonly PlanSlot<Option>[],
  choices: Readonly<Record<string, string>>,
) {
  return slots.flatMap((slot) => {
    const option = slot.options.find((item) => item.id === choices[slot.id]) ?? slot.options[0];
    return option.durationSec ? [{ slotId: slot.id, weekday: slot.weekday, option }] : [];
  });
}

/** How a choice slot fills the weeks: rotate through its options, or one option every week. */
export type SlotPattern = 'rotate' | { always: string };

/** Rotation spreads alternatives across weeks; a slot that offers rest keeps its suggestion. */
export function defaultSlotPattern(slot: PlanSlot): SlotPattern {
  return slot.options.every((option) => option.durationSec > 0) ? 'rotate' : { always: slot.options[0].id };
}

/**
 * One option id per week for every slot that offers a choice. A week's own pick
 * (`overrides[slotId][week]`) wins over the slot's pattern.
 */
export function weeklyChoices(
  slots: readonly PlanSlot[],
  weeks: number,
  patterns: Readonly<Record<string, SlotPattern>>,
  overrides: Readonly<Record<string, Readonly<Record<number, string>>>>,
): Record<string, string[]> {
  return Object.fromEntries(slots.filter((slot) => slot.options.length > 1).map((slot) => {
    const pattern = patterns[slot.id] ?? defaultSlotPattern(slot);
    return [slot.id, Array.from({ length: weeks }, (_, week) => overrides[slot.id]?.[week]
      ?? (pattern === 'rotate' ? slot.options[week % slot.options.length].id : pattern.always))];
  }));
}
