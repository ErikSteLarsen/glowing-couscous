type DayKey = string;

export function toDayKey(date: Date): DayKey {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toDayKeyAtOffset(date: Date, offsetMinutes: number): DayKey {
  const sourceLocalTime = new Date(date.getTime() + offsetMinutes * 60_000);
  const year = sourceLocalTime.getUTCFullYear();
  const month = String(sourceLocalTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(sourceLocalTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses a day key as a local calendar date at midnight. */
export function fromDayKey(day: DayKey): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

export function addDayKeys(day: DayKey, amount: number): DayKey {
  const date = fromDayKey(day);
  date.setDate(date.getDate() + amount);
  return toDayKey(date);
}

export function weekStartOf(day: DayKey): DayKey {
  const date = fromDayKey(day);
  const offset = (date.getDay() + 6) % 7;
  return addDayKeys(day, -offset);
}
