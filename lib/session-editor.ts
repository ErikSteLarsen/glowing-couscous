import { deriveSessionMetrics } from './session-math.ts';
import { isRideSport, RIDE_SPORT } from './sport.ts';
import type { TempoBlock, TempoBlockKind, TempoZone } from './tempo-blocks.ts';
import { readWorkoutTargetShape, serializeDecimal, validateWorkoutTarget, type WorkoutTarget } from './workout-targets.ts';

/** The old builder allowed up to 50 repeats of one step; keep those workouts saveable. */
export const MAX_STEP_REPS = 50;

export type SessionEditorMode = 'create' | 'planned' | 'actual';
export type SessionEditorTarget = WorkoutTarget;
export type SessionEditorSportMetrics = {
  ftp: number | null;
  thresholdHr: number | null;
};

export type WorkoutBlockOptions = {
  cadenceRpm?: number | null;
  controlMode?: 'resistance' | 'free' | null;
  rampDirection?: 'up' | 'down' | null;
};

export type SessionEditorBlock = WorkoutBlockOptions & {
  clientId: string;
  id: number | null;
  kind: TempoBlockKind;
  zone: TempoZone;
  durationSec: number;
  reps: number | null;
  target: SessionEditorTarget | null;
  note: string;
  skipped: boolean;
};

export type SessionEditorDraft = {
  mode: SessionEditorMode;
  id: number | null;
  athleteId: number | null;
  scheduledDate: string | null;
  timeLabel: string | null;
  sport: string;
  title: string;
  summary: string;
  athleteNotes: string;
  rpe: number | null;
  sportMetrics: SessionEditorSportMetrics;
  status: string;
  source: string;
  adjusted: boolean;
  blocks: SessionEditorBlock[];
};

export type PersistedSessionBlock = {
  id?: number | null;
  clientId?: string | null;
  kind?: string | null;
  zone?: number | string | null;
  durationSec?: number | string | null;
  reps?: number | string | null;
  target?: Partial<SessionEditorTarget> | null;
  targetType?: string | null;
  targetMode?: string | null;
  targetReference?: string | null;
  targetLow?: number | string | null;
  targetHigh?: number | string | null;
  targetLowDecimal?: string | null;
  targetHighDecimal?: string | null;
  note?: string | null;
  skipped?: boolean | null;
  sortOrder?: number | null;
  cadenceRpm?: number | null;
  controlMode?: string | null;
  rampDirection?: string | null;
};

export type PersistedSessionRecord = {
  id?: number | null;
  athleteId?: number | null;
  date?: string | Date | null;
  scheduledDate?: string | Date | null;
  timeLabel?: string | null;
  sport?: string | null;
  title?: string | null;
  summary?: string | null;
  athleteNotes?: string | null;
  rpe?: number | null;
  sportMetrics?: Partial<SessionEditorSportMetrics> | null;
  sportMetricsJson?: string | null;
  status?: string | null;
  source?: string | null;
  adjusted?: boolean | null;
  blocks?: PersistedSessionBlock[] | null;
};

export type SessionEditorFieldPatch = Partial<
  Pick<SessionEditorDraft, 'sport' | 'title' | 'summary' | 'athleteNotes' | 'rpe' | 'sportMetrics'>
>;

export type SessionEditorSchedulePatch = Partial<
  Pick<SessionEditorDraft, 'scheduledDate' | 'timeLabel'>
>;

export type SessionEditorBlockPatch = Partial<Omit<SessionEditorBlock, 'clientId' | 'id'>>;
export type SessionEditorBlockReference = number | string;

let nextClientId = 0;

export function createEmptySessionEditorDraft(
  options: Partial<SessionEditorDraft> = {},
): SessionEditorDraft {
  return normalizeSessionEditorDraft({
    mode: options.mode ?? 'create',
    id: options.id ?? null,
    athleteId: options.athleteId ?? null,
    scheduledDate: options.scheduledDate ?? null,
    timeLabel: options.timeLabel ?? null,
    sport: options.sport ?? RIDE_SPORT,
    title: options.title ?? '',
    summary: options.summary ?? '',
    athleteNotes: options.athleteNotes ?? '',
    rpe: options.rpe ?? null,
    sportMetrics: options.sportMetrics ?? emptySportMetrics(),
    status: options.status ?? 'planned',
    source: options.source ?? 'athlete',
    adjusted: options.adjusted ?? false,
    blocks: options.blocks ?? [],
  });
}

export function createSessionEditorDraftFromPersisted(
  mode: SessionEditorMode,
  input: PersistedSessionRecord,
): SessionEditorDraft {
  const blocks = Array.isArray(input.blocks)
    ? input.blocks
        .map((block, index) => ({ block, index }))
        .sort((left, right) => (left.block.sortOrder ?? left.index) - (right.block.sortOrder ?? right.index))
        .map(({ block }) => ({
          ...block,
          clientId:
            block.clientId ?? (input.id !== null && input.id !== undefined && block.id !== null && block.id !== undefined
              ? `session-${input.id}-block-${block.id}`
              : undefined),
        }))
    : [];

  return normalizeSessionEditorDraft({
    mode,
    id: input.id,
    athleteId: input.athleteId,
    scheduledDate: input.scheduledDate ?? input.date,
    timeLabel: input.timeLabel,
    sport: input.sport,
    title: input.title,
    summary: input.summary,
    athleteNotes: input.athleteNotes,
    rpe: input.rpe,
    sportMetrics: input.sportMetrics ?? parseSportMetricsJson(input.sportMetricsJson),
    status: input.status,
    source: input.source,
    adjusted: input.adjusted,
    blocks,
  });
}

export function normalizeSessionEditorDraft(input: unknown): SessionEditorDraft {
  const value = asRecord(input);
  const blocks = Array.isArray(value.blocks) ? value.blocks : [];

  return {
    mode: normalizeMode(value.mode),
    id: toNullableInteger(value.id),
    athleteId: toNullableInteger(value.athleteId),
    scheduledDate: normalizeDateValue(value.scheduledDate),
    timeLabel: normalizeNullableText(value.timeLabel),
    // Every workout is a ride; a sport sent by an older client is ignored.
    sport: RIDE_SPORT,
    title: normalizeText(value.title),
    summary: normalizeText(value.summary),
    athleteNotes: normalizeText(value.athleteNotes),
    rpe: normalizeRpe(value.rpe),
    sportMetrics: normalizeSportMetrics(value.sportMetrics),
    status: typeof value.status === 'string' && value.status ? value.status : 'planned',
    source: typeof value.source === 'string' && value.source ? value.source : 'athlete',
    adjusted: value.adjusted === true,
    blocks: blocks.map((block, index) => normalizeSessionEditorBlock(block, index)),
  };
}

export function createSessionEditorBlock(input: Partial<SessionEditorBlock> = {}): SessionEditorBlock {
  return normalizeSessionEditorBlock(input, 0, createClientId());
}

export function addSessionEditorBlock(
  draft: SessionEditorDraft,
  input: Partial<SessionEditorBlock> = {},
): SessionEditorDraft {
  return {
    ...draft,
    blocks: [...draft.blocks, createSessionEditorBlock(input)],
  };
}

export function updateSessionEditorBlock(
  draft: SessionEditorDraft,
  reference: SessionEditorBlockReference,
  patch: SessionEditorBlockPatch,
): SessionEditorDraft {
  const index = findBlockIndex(draft, reference);
  if (index < 0) return draft;

  return {
    ...draft,
    blocks: draft.blocks.map((block, blockIndex) =>
      blockIndex === index
        ? normalizeSessionEditorBlock({ ...block, ...patch }, blockIndex, block.clientId)
        : block,
    ),
  };
}

export function removeSessionEditorBlock(
  draft: SessionEditorDraft,
  reference: SessionEditorBlockReference,
): SessionEditorDraft {
  const index = findBlockIndex(draft, reference);
  if (index < 0) return draft;

  return {
    ...draft,
    blocks: draft.blocks.filter((_, blockIndex) => blockIndex !== index),
  };
}

export function moveSessionEditorBlock(
  draft: SessionEditorDraft,
  fromIndex: number,
  toIndex: number,
): SessionEditorDraft {
  if (!Number.isInteger(fromIndex) || !draft.blocks[fromIndex]) return draft;

  const blocks = draft.blocks.slice();
  const [moved] = blocks.splice(fromIndex, 1);
  const destination = Math.max(0, Math.min(toIndex, blocks.length));
  blocks.splice(destination, 0, moved);
  return { ...draft, blocks };
}

export function updateSessionEditorFields(
  draft: SessionEditorDraft,
  patch: SessionEditorFieldPatch,
): SessionEditorDraft {
  return normalizeSessionEditorDraft({
    ...draft,
    ...patch,
    mode: draft.mode,
    id: draft.id,
    athleteId: draft.athleteId,
    scheduledDate: draft.scheduledDate,
    timeLabel: draft.timeLabel,
    status: draft.status,
    source: draft.source,
    adjusted: draft.adjusted,
    blocks: draft.blocks,
  });
}

export function updateSessionEditorSchedule(
  draft: SessionEditorDraft,
  patch: SessionEditorSchedulePatch,
): SessionEditorDraft {
  return normalizeSessionEditorDraft({
    ...draft,
    ...patch,
    mode: draft.mode,
    id: draft.id,
    athleteId: draft.athleteId,
    status: draft.status,
    source: draft.source,
    adjusted: draft.adjusted,
    blocks: draft.blocks,
  });
}

function sessionEditorDraftToTempoBlocks(draft: SessionEditorDraft): TempoBlock[] {
  return draft.blocks
    .filter((block) => !block.skipped)
    .map((block) => ({
      kind: block.kind,
      zone: block.zone,
      durationSec: block.durationSec,
      reps: block.reps,
      target: block.target,
      ...workoutBlockOptions(block),
    }));
}

export function deriveSessionEditorMetrics(draft: SessionEditorDraft, ftpWatts?: number | null) {
  return deriveSessionMetrics(sessionEditorDraftToTempoBlocks(draft), draft.sport, {
    ftpWatts,
    loadBasis: draft.mode === 'actual' ? 'zones' : 'planned',
  });
}

export function validateSessionEditorDraft(draft: SessionEditorDraft): string | null {
  if (!draft.title.trim()) return 'Add a name.';
  if (!isRideSport(draft.sport)) return 'Only rides can be saved.';
  if (draft.scheduledDate !== null && !isCalendarDate(draft.scheduledDate)) {
    return 'Choose a valid date.';
  }
  if (draft.blocks.length === 0) return 'Add at least one block.';
  if (!draft.blocks.some((block) => block.kind !== 'pause' && !block.skipped)) return 'Add at least one training block before saving. Pauses don’t count.';

  for (const block of draft.blocks) {
    if (!Number.isInteger(block.durationSec) || block.durationSec <= 0) {
      return 'Every block needs a duration.';
    }
    if (block.reps !== null && (!Number.isInteger(block.reps) || block.reps <= 0)) {
      return 'Repeats must be a whole number of 1 or more.';
    }
    if (block.reps !== null && block.reps > MAX_STEP_REPS) {
      return `Repeats must be a whole number from 1 to ${MAX_STEP_REPS}.`;
    }
    if (block.kind === 'pause' && (block.target !== null || block.reps !== null)) {
      return 'Pauses can’t have a target or repeats.';
    }
    if (block.target !== null) {
      const targetError = validateWorkoutTarget(block.target, draft.sport);
      if (targetError) return targetError;
    }
  }

  if (draft.rpe !== null && (!Number.isInteger(draft.rpe) || draft.rpe < 1 || draft.rpe > 10)) {
    return 'RPE must be a whole number from 1 to 10.';
  }

  return null;
}

export function serializeSessionEditorDraft(draft: SessionEditorDraft) {
  return {
    id: draft.id,
    athleteId: draft.athleteId,
    scheduledDate: draft.scheduledDate,
    timeLabel: normalizeNullableText(draft.timeLabel),
    sport: draft.sport,
    title: draft.title.trim(),
    summary: draft.summary.trim() || null,
    athleteNotes: draft.athleteNotes.trim() || null,
    rpe: draft.rpe,
    sportMetrics: draft.sportMetrics,
    status: draft.status,
    source: draft.source,
    adjusted: draft.adjusted,
    blocks: draft.blocks.map((block, sortOrder) => ({
      id: block.id,
      kind: block.kind,
      zone: block.zone,
      durationSec: block.durationSec,
       reps: block.reps,
       targetType: block.target?.metric ?? null,
       targetMode: block.target?.mode ?? 'absolute',
       targetReference: block.target?.reference ?? null,
       targetLow: block.target?.low ?? null,
       targetHigh: block.target?.high ?? null,
       targetLowDecimal: block.target ? serializeDecimal(block.target.low) : null,
       targetHighDecimal: block.target ? serializeDecimal(block.target.high) : null,
      ...workoutBlockOptions(block),
      note: block.note.trim() || null,
      skipped: block.skipped,
      sortOrder,
    })),
  };
}

export function createSessionEditorBlockData(blocks: ReadonlyArray<Omit<ReturnType<typeof serializeSessionEditorDraft>['blocks'][number], 'id'>>) {
  return blocks.map((block) => ({
    kind: block.kind,
    zone: block.zone,
    durationSec: block.durationSec,
    reps: block.reps,
    targetType: block.targetType,
    targetMode: block.targetMode,
    targetReference: block.targetReference,
    targetLow: block.targetLow === null ? null : Math.round(block.targetLow),
    targetHigh: block.targetHigh === null ? null : Math.round(block.targetHigh),
    targetLowDecimal: block.targetLowDecimal,
    targetHighDecimal: block.targetHighDecimal,
    ...workoutBlockOptions(block),
    note: block.note,
    skipped: block.skipped,
    sortOrder: block.sortOrder,
  }));
}

export function hasBaselineActualDifference(
  baseline: SessionEditorDraft,
  actual: SessionEditorDraft,
): boolean {
  return JSON.stringify(sessionDifferenceIdentity(baseline)) !== JSON.stringify(sessionDifferenceIdentity(actual));
}

function sessionDifferenceIdentity(draft: SessionEditorDraft) {
  return {
    sport: draft.sport,
    title: draft.title.trim(),
    summary: normalizeNullableText(draft.summary),
    athleteNotes: normalizeNullableText(draft.athleteNotes),
    rpe: draft.rpe,
    sportMetrics: draft.sportMetrics,
    schedule: {
      scheduledDate: draft.scheduledDate,
      timeLabel: normalizeNullableText(draft.timeLabel),
    },
    blocks: draft.blocks.map((block) => ({
      kind: block.kind,
      zone: block.zone,
      durationSec: block.durationSec,
      reps: block.reps,
      target: block.target,
      note: block.note.trim(),
      skipped: block.skipped,
    })),
  };
}

// Omit unset fields so existing request hashes and pending browser drafts stay compatible.
export function workoutBlockOptions(value: { cadenceRpm?: unknown; controlMode?: unknown; rampDirection?: unknown }): WorkoutBlockOptions {
  const { cadenceRpm, controlMode, rampDirection } = value;
  return {
    ...(typeof cadenceRpm === 'number' && Number.isInteger(cadenceRpm) && cadenceRpm >= 40 && cadenceRpm <= 140 ? { cadenceRpm } : {}),
    ...(controlMode === 'resistance' || controlMode === 'free' ? { controlMode } : {}),
    ...(rampDirection === 'up' || rampDirection === 'down' ? { rampDirection } : {}),
  };
}

function normalizeSessionEditorBlock(input: unknown, index: number, fallbackClientId?: string): SessionEditorBlock {
  const value = asRecord(input);
  const rawTarget = value.target;
  const target = rawTarget === null ? null : normalizeTarget(value);

  return {
    clientId:
      typeof value.clientId === 'string' && value.clientId
        ? value.clientId
        : fallbackClientId ?? createClientId(),
    id: toNullableInteger(value.id),
    kind: normalizeKind(value.kind),
    zone: normalizeZone(value.zone),
    durationSec: normalizePositiveInteger(value.durationSec, 900),
    reps: normalizePositiveIntegerOrNull(value.reps),
    target,
    ...workoutBlockOptions(value),
    note: normalizeText(value.note),
    skipped: value.skipped === true,
  };
}

function normalizeTarget(value: Record<string, unknown>): SessionEditorTarget | null {
  const raw = asRecord(value.target);
  // Keep rule-breaking values (an inverted range, say) so the editor shows them; validateSessionEditorDraft blocks every save.
  return readWorkoutTargetShape({
    metric: raw.metric ?? raw.type ?? value.targetType,
    mode: raw.mode ?? value.targetMode ?? 'absolute',
    reference: raw.reference ?? value.targetReference ?? null,
    low: raw.low ?? value.targetLowDecimal ?? value.targetLow,
    high: raw.high ?? value.targetHighDecimal ?? value.targetHigh,
  });
}

function parseSportMetricsJson(json: string | null | undefined): SessionEditorSportMetrics {
  if (!json) return emptySportMetrics();
  try {
    const parsed: unknown = JSON.parse(json);
    return normalizeSportMetrics(parsed);
  } catch {
    return emptySportMetrics();
  }
}

function normalizeSportMetrics(input: unknown): SessionEditorSportMetrics {
  const value = asRecord(input);
  return {
    ftp: toNullableNumber(value.ftp),
    thresholdHr: toNullableNumber(value.thresholdHr),
  };
}

function emptySportMetrics(): SessionEditorSportMetrics {
  return { ftp: null, thresholdHr: null };
}

function findBlockIndex(draft: SessionEditorDraft, reference: SessionEditorBlockReference) {
  return typeof reference === 'number' ? reference : draft.blocks.findIndex((block) => block.clientId === reference);
}

function normalizeMode(input: unknown): SessionEditorMode {
  return input === 'create' || input === 'planned' || input === 'actual' ? input : 'create';
}

function normalizeKind(input: unknown): TempoBlockKind {
  return input === 'warmup' || input === 'work' || input === 'recovery' || input === 'cooldown' || input === 'pause' ? input : 'work';
}

function normalizeZone(input: unknown): TempoZone {
  const zone = Number(input);
  return Number.isFinite(zone) && zone >= 1 && zone <= 5 ? (Math.round(zone) as TempoZone) : 2;
}

function normalizeRpe(input: unknown) {
  const rpe = toNullableInteger(input);
  return rpe !== null && rpe >= 1 && rpe <= 10 ? rpe : null;
}

function normalizePositiveInteger(input: unknown, fallback: number) {
  const value = Number(input);
  return Number.isFinite(value) && value > 0 ? Math.round(value) : fallback;
}

function normalizePositiveIntegerOrNull(input: unknown) {
  const value = toNullableInteger(input);
  return value !== null && value > 0 ? value : null;
}

function toNullableInteger(input: unknown) {
  if (input === null || input === undefined || input === '') return null;
  const value = Number(input);
  return Number.isFinite(value) ? Math.round(value) : null;
}

function toNullableNumber(input: unknown) {
  if (input === null || input === undefined || input === '') return null;
  const value = Number(input);
  return Number.isFinite(value) ? value : null;
}

function normalizeDateValue(input: unknown): string | null {
  if (input === null || input === undefined || input === '') return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input.toISOString().slice(0, 10);
  if (typeof input !== 'string') return null;
  return input.trim() || null;
}

function normalizeText(input: unknown) {
  return typeof input === 'string' ? input : '';
}

function normalizeNullableText(input: unknown) {
  const text = normalizeText(input).trim();
  return text || null;
}

function asRecord(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
}

// The counter restarts on every page load while drafts restored from browser storage keep
// their ids, so a per-load prefix keeps new ids from colliding with restored ones.
const clientIdPrefix = Math.random().toString(36).slice(2, 8);

function createClientId() {
  nextClientId += 1;
  return `session-block-${clientIdPrefix}-${nextClientId}`;
}

function isCalendarDate(input: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3])
  );
}
