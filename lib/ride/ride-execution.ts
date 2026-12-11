import { z } from 'zod';
import { MAX_ACTIVITY_IMPORT_DURATION_SEC } from '../activity-import-limits.ts';
import { formatDurationExact } from '../format-duration.ts';
import { effortSetLabel, groupSessionStructure, nestSessionStructure, structureBlockLabel, type StructureBlock } from '../session-structure.ts';
import { getTempoZoneMeta } from '../tempo-blocks.ts';
import { planSignature, type RidePlan } from './ride-plan.ts';

const second = z.int().min(0).max(MAX_ACTIVITY_IMPORT_DURATION_SEC);
const watts = z.number().nonnegative().nullable();

// Bounds well above any real ride, so a faulty or hostile client cannot store unbounded text or lists.
const MAX_ID_LENGTH = 200;
const MAX_BLOCKS = 20_000;

export const riddenStepSchema = z.object({
  id: z.string().min(1).max(MAX_ID_LENGTH),
  kind: z.enum(['work', 'warmup', 'recovery', 'cooldown', 'pause']),
  zone: z.int().min(1).max(5),
  plannedDurationSec: z.int().positive(),
  startWatts: watts,
  endWatts: watts,
});

const blockSchema = z.object({ startSec: second, endSec: second, step: riddenStepSchema.nullable().optional() });
const segmentShape = { startSec: second, endSec: second, blocks: z.array(blockSchema).min(1).max(MAX_BLOCKS) };
export const prescribedStepsSchema = z.array(z.object({ id: z.string().min(1).max(MAX_ID_LENGTH), durationSec: z.int().positive() })).max(MAX_BLOCKS);
const signatureStepsSchema = z.array(z.tuple([z.string().min(1).max(MAX_ID_LENGTH), z.int().nonnegative()])).max(MAX_BLOCKS);
const executionSchema = z.object({ segments: z.array(z.discriminatedUnion('kind', [
  z.object({ ...segmentShape, kind: z.literal('free') }),
  z.object({ ...segmentShape, kind: z.literal('workout'), sessionId: z.int().positive(), title: z.string().max(200), planSignature: z.string().max(64_000), prescribed: prescribedStepsSchema.optional(), plannedSteps: z.array(riddenStepSchema).max(MAX_BLOCKS).optional(), counted: z.boolean().optional() }),
])).min(1).max(1_000) });

export type RiddenStep = z.infer<typeof riddenStepSchema>;
export type RideExecution = z.infer<typeof executionSchema>;
export type RiddenSegment = RideExecution['segments'][number];
type RiddenWorkoutSegment = Extract<RiddenSegment, { kind: 'workout' }>;
export type RiddenBlock = z.infer<typeof blockSchema>;
type PrescribedSteps = z.infer<typeof prescribedStepsSchema>;

export function longestRiddenWorkout(segments: ReadonlyArray<{ kind: 'free'; durationSec: number } | { kind: 'workout'; sessionId: number; title: string; durationSec: number }>) {
  const totals = new Map<number, { sessionId: number; title: string; durationSec: number }>();
  for (const segment of segments) {
    if (segment.kind !== 'workout' || segment.durationSec <= 0) continue;
    const { sessionId, title, durationSec } = segment;
    const existing = totals.get(sessionId);
    if (existing) existing.durationSec += durationSec;
    else totals.set(sessionId, { sessionId, title, durationSec });
  }
  let longest: { sessionId: number; title: string; durationSec: number } | undefined;
  for (const entry of totals.values()) {
    if (!longest || entry.durationSec > longest.durationSec) longest = entry;
  }
  return longest ? { sessionId: longest.sessionId, title: longest.title } : null;
}

export function prescribedRideSteps(plan: RidePlan): PrescribedSteps {
  const timed = plan.steps.filter((step) => step.durationSec > 0);
  const work = timed.filter((step) => step.kind === 'work');
  return (work.length ? work : timed).map(({ id, durationSec }) => ({ id, durationSec }));
}

/** Segments partition the ride timer, and block visits partition each segment. */
export function parseRideExecution(input: unknown, durationSec: number): RideExecution | null {
  const parsed = executionSchema.safeParse(input);
  if (!parsed.success) return null;
  if (parsed.data.segments.reduce((count, segment) => count + segment.blocks.length, 0) > MAX_BLOCKS) return null;
  if (parsed.data.segments.reduce((count, segment) => count + segment.blocks.length + (segment.kind === 'workout' ? segment.plannedSteps?.length ?? 0 : 0), 0) > MAX_BLOCKS * 2) return null;
  let end = 0;
  for (const segment of parsed.data.segments) {
    if (segment.startSec !== end || segment.endSec <= end || segment.endSec > durationSec) return null;
    for (const block of segment.blocks) {
      if (block.startSec !== end || block.endSec <= end || block.endSec > segment.endSec) return null;
      if (block.step && (segment.kind === 'free' || block.endSec - block.startSec > block.step.plannedDurationSec)) return null;
      end = block.endSec;
    }
    if (end !== segment.endSec) return null;
  }
  return end === durationSec ? parsed.data : null;
}

export function readRideExecution(json: string | null | undefined, durationSec: number | undefined) {
  if (!json || durationSec === undefined) return null;
  try {
    return parseRideExecution(JSON.parse(json), durationSec);
  } catch {
    return null;
  }
}

export function riddenBlockLabel({ step, startSec, endSec }: RiddenBlock) {
  return step
    ? structureBlockLabel({ ...step, id: startSec, durationSec: endSec - startSec, reps: null, targetLabel: null, note: null, skipped: false })
    : `${formatDurationExact(endSec - startSec)} ${step === null ? 'free ride' : 'lap'}`;
}

/**
 * The ridden structure for display, or null when nothing was ridden from a workout: a pure free ride
 * keeps its measured intensity bar. Visits to one workout are summarized together even when the rider
 * left it for free riding and came back, with the same facts the saved review shows.
 */
export function summarizeRideStructure(execution: RideExecution | null) {
  if (!execution) return null;
  const workouts = rideWorkoutResults(execution);
  if (workouts.length === 0) return null;
  return {
    workouts,
    freeRideSec: freeRideSeconds(execution),
    segments: execution.segments.flatMap((segment) => segment.blocks).map((block) => ({
      key: `ridden-${block.startSec}`,
      zone: block.step?.zone ?? null,
      durationSec: block.endSec - block.startSec,
      kind: block.step?.kind,
      label: riddenBlockLabel(block),
      color: block.step ? getTempoZoneMeta(block.step.zone).solid : 'var(--text-muted)',
    })),
  };
}

/** Compact labels for the work ridden. The full sequence retains every recovery and truncated visit. */
export function describeRideWork(blocks: RiddenBlock[]): string | null {
  const work = blocks.some(({ step }) => step?.kind === 'work');
  if (!work) return null;
  const labels: Array<{ text: string; step?: StructureBlock; count?: number }> = [];
  const relevant = blocks.flatMap(({ step, startSec, endSec }) => step && (step.kind === 'work' || step.kind === 'recovery' || step.kind === 'pause') ? [{
    ...step,
    id: startSec,
    durationSec: endSec - startSec,
    reps: null,
    targetLabel: step.startWatts === null ? null : `${step.startWatts}–${step.endWatts}`,
    note: null,
    skipped: false,
  }] : []);
  // Bound the grouping work on long activity lists. The execution log still holds the remaining visits.
  const limit = 500;
  const groups = nestSessionStructure(groupSessionStructure(relevant.slice(0, limit)));
  for (const unit of groups) {
    if (unit.type === 'sets') {
      labels.push({ text: `${unit.sets.length} × ${effortSetLabel(unit.sets[0])}` });
      continue;
    }
    const { group } = unit;
    const efforts = group.pattern.filter((step) => step.kind === 'work');
    if (efforts.length === 0) continue;
    const [step] = efforts;
    if (efforts.length !== 1) {
      labels.push({ text: effortSetLabel(group) });
      continue;
    }
    const previous = labels.at(-1);
    if (previous?.step?.durationSec === step.durationSec && previous.step.zone === step.zone && previous.step.targetLabel === step.targetLabel) {
      previous.count = (previous.count ?? 1) + group.repeats;
      previous.text = effortSetLabel({ pattern: [step], repeats: previous.count });
    } else {
      labels.push({ text: effortSetLabel(group), step, count: group.repeats });
    }
  }
  if (labels.length === 0) return null;
  const shown = labels.slice(0, 3).map(({ text }) => text);
  if (labels.length > shown.length || relevant.length > limit) shown.push('…');
  return shown.join(' · ');
}

/** A workout may be visited more than once. The map retains the order it was first ridden. */
export function rideWorkoutVisits(execution: RideExecution) {
  const workouts = new Map<number, RiddenWorkoutSegment[]>();
  for (const segment of execution.segments) {
    if (segment.kind !== 'workout') continue;
    const visits = workouts.get(segment.sessionId);
    if (visits) visits.push(segment);
    else workouts.set(segment.sessionId, [segment]);
  }
  return workouts;
}

export function ridePlanSnapshot(plan: RidePlan): RiddenStep[] {
  return plan.steps.filter(({ durationSec }) => durationSec > 0).map((step) => ({
    id: step.id, kind: step.kind, zone: step.zone, plannedDurationSec: step.durationSec,
    startWatts: step.startWatts, endWatts: step.endWatts,
  }));
}

function timedStepsInSignature(signature: string | undefined): PrescribedSteps | null {
  if (!signature) return null;
  try {
    const parsed = signatureStepsSchema.safeParse(JSON.parse(signature));
    return parsed.success ? parsed.data.filter(([, durationSec]) => durationSec > 0).map(([id, durationSec]) => ({ id, durationSec })) : null;
  } catch {
    return null;
  }
}

export function workoutCompletion(visits: RiddenWorkoutSegment[], plan?: RidePlan) {
  const signature = plan ? planSignature(plan) : visits.find((visit) => visit.plannedSteps)?.planSignature ?? visits[0]?.planSignature;
  const matching = visits.filter((visit) => visit.planSignature === signature);
  const steps = plan ? ridePlanSnapshot(plan) : matching.find((visit) => visit.plannedSteps)?.plannedSteps;
  const prescription = steps?.map((step) => ({ id: step.id, durationSec: step.plannedDurationSec }))
    ?? timedStepsInSignature(signature) ?? matching[0]?.prescribed;
  const ridden = new Map<string, number>();
  let riddenSec = 0;
  for (const visit of visits) riddenSec += visit.endSec - visit.startSec;
  for (const { blocks } of matching) {
    for (const { step, startSec, endSec } of blocks) {
      if (step) ridden.set(step.id, (ridden.get(step.id) ?? 0) + endSec - startSec);
    }
  }
  let plannedSec = 0;
  let creditedSec = 0;
  for (const step of prescription ?? []) {
    plannedSec += step.durationSec;
    creditedSec += Math.min(ridden.get(step.id) ?? 0, step.durationSec);
  }
  return {
    riddenSec, plannedSec, creditedSec,
    completionPct: plannedSec > 0 ? Math.floor(100 * creditedSec / plannedSec) : null,
    qualifies: plannedSec > 0 && creditedSec * 2 >= plannedSec,
  };
}

export function freeRideSeconds(execution: RideExecution) {
  return execution.segments.reduce((sum, segment) => sum + (segment.kind === 'free' ? segment.endSec - segment.startSec : 0), 0);
}

export function rideWorkoutResults(execution: RideExecution) {
  return [...rideWorkoutVisits(execution).values()].map((visits) => {
    const { qualifies, ...result } = workoutCompletion(visits);
    const { sessionId, title, counted } = visits[0];
    return { ...result, sessionId, title, counted: counted ?? qualifies };
  });
}

export const MAX_RECORDED_RIDE_TITLE = 120;

export function recordedRideTitle(titles: string[]) {
  const shortened = (title: string, limit: number) => title.length > limit ? `${title.slice(0, limit - 1).trimEnd()}…` : title;
  if (titles.length === 0) return 'Free ride';
  if (titles.length === 1) return shortened(titles[0], MAX_RECORDED_RIDE_TITLE);
  const suffix = titles.length === 2 ? '' : ` + ${titles.length - 1} more workouts`;
  if (suffix) return shortened(titles[0], MAX_RECORDED_RIDE_TITLE - suffix.length) + suffix;
  const [first, second] = titles;
  const room = MAX_RECORDED_RIDE_TITLE - 3;
  const firstLimit = Math.max(Math.floor(room / 2), room - second.length);
  const firstTitle = shortened(first, firstLimit);
  return `${firstTitle} + ${shortened(second, room - firstTitle.length)}`;
}
