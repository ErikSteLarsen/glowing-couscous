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
const executionSchema = z.object({ segments: z.array(z.discriminatedUnion('kind', [
  z.object({ ...segmentShape, kind: z.literal('free') }),
  z.object({ ...segmentShape, kind: z.literal('workout'), sessionId: z.int().positive(), title: z.string().max(200), planSignature: z.string().max(64_000), prescribed: prescribedStepsSchema.optional() }),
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
 * left it for free riding and came back, so each workout has one label and one compliance score.
 */
export function summarizeRideStructure(execution: RideExecution | null, sessionId?: number | null) {
  if (!execution) return null;
  const workouts = execution.segments.filter((segment): segment is RiddenWorkoutSegment => segment.kind === 'workout');
  if (workouts.length === 0) return null;
  const bySession = new Map<number, RiddenWorkoutSegment[]>();
  for (const segment of workouts) bySession.set(segment.sessionId, [...(bySession.get(segment.sessionId) ?? []), segment]);
  const primaryId = bySession.has(sessionId ?? -1) ? sessionId
    : longestRiddenWorkout(workouts.map((segment) => ({ ...segment, durationSec: segment.endSec - segment.startSec })))?.sessionId;
  const parts = [...bySession.values()].map((visits) => ({
    startSec: visits[0].startSec,
    title: visits[0].title,
    durationSec: visits.reduce((total, segment) => total + segment.endSec - segment.startSec, 0),
    work: describeRideWork(visits.flatMap((segment) => segment.blocks)),
    compliancePct: workoutVisitsCompliance(visits),
  }));
  return {
    work: describeRideWork(bySession.get(primaryId ?? -1)?.flatMap((segment) => segment.blocks) ?? []),
    workouts: parts,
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

/** Time matched per prescribed effort, with missed and repeated seconds both reducing compliance. */
export function rideStructureCompliance(blocks: RiddenBlock[], prescribed: PrescribedSteps): number | null {
  if (prescribed.length === 0 || blocks.some(({ step }) => step === undefined)) return null;
  const ridden = new Map<string, { total: number; longest: number }>();
  for (const { step, startSec, endSec } of blocks) {
    if (!step) continue;
    const duration = endSec - startSec;
    const visits = ridden.get(step.id) ?? { total: 0, longest: 0 };
    ridden.set(step.id, { total: visits.total + duration, longest: Math.max(visits.longest, duration) });
  }
  let matchedSec = 0;
  let totalSec = 0;
  for (const step of prescribed) {
    const visits = ridden.get(step.id);
    const matched = Math.min(step.durationSec, visits?.longest ?? 0);
    matchedSec += matched;
    totalSec += step.durationSec + (visits?.total ?? 0) - matched;
  }
  return Math.round(100 * matchedSec / totalSec);
}

/** Score every visit to one workout against its prescription, or null when the plan changed between visits. */
function workoutVisitsCompliance(visits: RiddenWorkoutSegment[], plan?: RidePlan) {
  const signature = plan ? planSignature(plan) : visits[0]?.planSignature;
  const prescribed = plan ? prescribedRideSteps(plan) : visits[0]?.prescribed;
  if (!prescribed || visits.some((segment) => segment.planSignature !== signature)) return null;
  return rideStructureCompliance(visits.flatMap((segment) => segment.blocks), prescribed);
}

/** Score the workout this activity completes. Time in other workouts and free ride belongs only to the ride totals. */
export function completedWorkoutCompliance(execution: RideExecution, sessionId: number, plan?: RidePlan) {
  const visits = execution.segments.filter((segment): segment is RiddenWorkoutSegment => segment.kind === 'workout' && segment.sessionId === sessionId);
  return workoutVisitsCompliance(visits, plan);
}
