/** Uses the workout’s UTC time of day, or midnight if it has no date. */
export function sameTimeOnDay(date: Date | null, day: string) {
  const timeOfDayMs = date ? date.getTime() - Date.parse(`${date.toISOString().slice(0, 10)}T00:00:00.000Z`) : 0;
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + timeOfDayMs);
}
