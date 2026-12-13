import { createStep, easyBetween, formatLength, repeat, type CreatorGroup } from './tree.ts';

export type FieldKind = 'duration' | 'optionalDuration' | 'power' | 'reps' | 'cadence';
export type FieldResult = { value: number; note?: string } | { error: string };

function readDuration(raw: string) {
  const text = raw.toLowerCase().replace(/\s+/g, '');
  const clock = /^(\d+):([0-5]?\d)$/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const amount = /^(\d+(?:\.\d+)?)(h|s|sec|secs|second|seconds|m|min|mins|minute|minutes)?$/.exec(text);
  if (!amount) return null;
  const unit = amount[2]?.[0];
  return Math.round(Number(amount[1]) * (unit === 's' ? 1 : unit === 'h' ? 3600 : 60));
}

function clamp(value: number, min: number, max: number, format: (value: number) => string): FieldResult {
  if (value < min) return { value: min, note: `Lowest is ${format(min)}, so it is set to ${format(min)}.` };
  if (value > max) return { value: max, note: `Highest is ${format(max)}, so it is set to ${format(max)}.` };
  return { value };
}

export function fieldText(kind: FieldKind, value: number): string {
  if (kind === 'power') return `${value}%`;
  if (kind === 'reps') return `${value}×`;
  if (kind === 'cadence') return value ? `${value} rpm` : 'Any';
  return value ? formatLength(value) : 'None';
}

export function checkField(kind: FieldKind, raw: string, ftp: number): FieldResult {
  const text = raw.trim();
  const bounds = (value: number, min: number, max: number) => clamp(value, min, max, (amount) => fieldText(kind, amount));
  switch (kind) {
    case 'duration':
    case 'optionalDuration': {
      if (kind === 'optionalDuration' && /^(none|0|-)?$/i.test(text)) return { value: 0 };
      const seconds = readDuration(text);
      return seconds === null ? { error: 'Use minutes, seconds or 1:30' } : bounds(seconds, 5, 21600);
    }
    case 'power': {
      const match = /^(\d+(?:\.\d+)?)\s*(%|w|watts?)?$/i.exec(text);
      if (!match) return { error: 'Use % of FTP or watts, like 120% or 300 W' };
      const amount = Number(match[1]);
      return bounds(Math.round(match[2]?.toLowerCase().startsWith('w') ? amount / ftp * 100 : amount), 20, 200);
    }
    case 'reps': {
      const match = /^(\d+)\s*[x×]?$/i.exec(text);
      return match ? bounds(Number(match[1]), 1, 30) : { error: 'Use a whole number from 1 to 30' };
    }
    case 'cadence': {
      if (/^(any|-)?$/i.test(text)) return { value: 0 };
      const match = /^(\d+)\s*(rpm)?$/i.exec(text);
      return match ? bounds(Number(match[1]), 40, 140) : { error: 'Use 40–140 rpm, or leave it empty for any' };
    }
  }
}

export function bumpField(kind: FieldKind, value: number, direction: number) {
  if (kind === 'power') return Math.max(20, Math.min(200, value + direction * 5));
  if (kind === 'reps') return Math.max(1, Math.min(30, value + direction));
  if (kind === 'cadence') return value ? Math.max(0, Math.min(140, value + direction * 5 < 40 ? 0 : value + direction * 5)) : 90;
  if (kind === 'optionalDuration' && !value && direction > 0) return 15;
  const min = kind === 'optionalDuration' && value <= 5 ? 0 : 5;
  const edge = direction < 0 ? value - 1 : value;
  const step = edge <= 15 ? 5 : edge < 120 ? 15 : 60;
  return Math.max(min, Math.min(21600, value + direction * step));
}

export const setFields = {
  reps: 'reps', workLength: 'duration', workPower: 'power', restLength: 'optionalDuration',
  restPower: 'power', sets: 'reps', betweenLength: 'optionalDuration', betweenPower: 'power',
} as const satisfies Record<string, FieldKind>;

export type IntervalField = keyof typeof setFields;
export type IntervalSet = Record<IntervalField, number> & { last: boolean; nested: boolean };
export type IntervalErrors = Partial<Record<IntervalField, string>>;

export const defaultSet: IntervalSet = {
  reps: 6, workLength: 120, workPower: 105, restLength: 120, restPower: 50,
  last: false, nested: false, sets: 2, betweenLength: 300, betweenPower: 55,
};

export function buildIntervalSet(set: IntervalSet): CreatorGroup {
  const inner = repeat(set.reps, [createStep('steady', set.workLength, set.workPower)],
    set.restLength ? easyBetween(set.restLength, set.restPower, set.last) : undefined);
  return set.nested ? repeat(set.sets, [inner],
    set.betweenLength ? easyBetween(set.betweenLength, set.betweenPower) : undefined) : inner;
}

export function validateIntervalSet(set: IntervalSet, drafts: Partial<Record<IntervalField, string>>, errors: IntervalErrors, ftp: number) {
  const values = { ...set };
  const issues = { ...errors };
  const notes: IntervalErrors = {};
  const fields = Object.keys(setFields) as IntervalField[];
  for (const field of fields) {
    const raw = drafts[field];
    if (raw === undefined) continue;
    const result = checkField(setFields[field], raw, ftp);
    if ('error' in result) issues[field] = result.error;
    else {
      values[field] = result.value;
      if (result.note) notes[field] = result.note;
      delete issues[field];
    }
  }
  return { values, issues, notes, first: fields.find((field) => issues[field]), clamped: fields.find((field) => notes[field]) };
}
