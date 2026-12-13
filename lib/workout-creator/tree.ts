import { z } from 'zod';
import { intensityFactorFromNpPct, normalizedPowerPct, powerStepTss, powerTargetEndpoints, rampPowerMean } from '../planned-power-load.ts';
import {
  createEmptySessionEditorDraft, createSessionEditorBlockData, MAX_STEP_REPS,
  serializeSessionEditorDraft,
  type SessionEditorBlock, type SessionEditorDraft,
} from '../session-editor.ts';
import { groupSessionStructure } from '../session-structure.ts';
import type { TempoZone } from '../tempo-blocks.ts';

export const MAX_GROUP_DEPTH = 3;
export const MAX_WORKOUT_BLOCKS = 4000;
const duration = z.number().int().min(1).max(86400);
const power = z.number().min(0).max(10000);
const blockTarget = z.object({
  metric: z.enum(['power', 'hr', 'rpe']),
  mode: z.enum(['relative', 'absolute']),
  reference: z.enum(['ftp', 'threshold-hr', 'max-hr']).nullable(),
  low: power,
  high: power,
});

const prescription = z.object({
  kind: z.enum(['warmup', 'work', 'recovery', 'cooldown', 'pause']),
  zone: z.custom<TempoZone>((value) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5),
  reps: z.number().int().min(1).max(MAX_STEP_REPS).nullable(),
  target: blockTarget.nullable(),
  rampDirection: z.enum(['up', 'down']).optional(),
  skipped: z.boolean(),
});

const step = z.object({
  kind: z.literal('step'),
  type: z.enum(['steady', 'ramp', 'free', 'rest']),
  duration,
  start: power,
  end: power,
  phase: z.enum(['warmup', 'cooldown']).optional(),
  cadence: z.number().int().min(40).max(140).optional(),
  cue: z.string().max(10000).optional(),
  mode: z.enum(['resistance', 'free']).optional(),
  legacy: prescription.optional(),
});
const recovery = z.object({
  duration,
  power,
  afterLast: z.boolean(),
  legacy: step.optional(),
});

export type CreatorStep = z.infer<typeof step>;
export type CreatorRecovery = z.infer<typeof recovery>;
export type CreatorGroup = {
  kind: 'repeat';
  reps: number;
  items: CreatorNode[];
  recovery?: CreatorRecovery;
};
export type CreatorNode = CreatorStep | CreatorGroup;
export type CreatorDraft = { title: string; summary: string; items: CreatorNode[]; auto?: boolean };

function nodeSchema(depth: number): z.ZodType<CreatorNode> {
  if (depth === MAX_GROUP_DEPTH) return step;
  return z.union([step, z.object({
    kind: z.literal('repeat'),
    reps: z.number().int().min(1).max(30),
    items: z.array(nodeSchema(depth + 1)).max(MAX_WORKOUT_BLOCKS),
    recovery: recovery.optional(),
  })]);
}

const tree = z.object({
  version: z.literal(1),
  items: z.array(nodeSchema(0)).max(MAX_WORKOUT_BLOCKS),
  auto: z.boolean().optional(),
});

export function createStep(type: CreatorStep['type'], duration: number, start: number, end = start, phase?: CreatorStep['phase']): CreatorStep {
  return { kind: 'step', type, duration, start, end, ...(phase ? { phase } : {}) };
}

export function repeat(reps: number, items: CreatorNode[], recovery?: CreatorRecovery): CreatorGroup {
  return { kind: 'repeat', reps, items, ...(recovery ? { recovery } : {}) };
}

export function easyBetween(duration: number, power = 50, afterLast = false): CreatorRecovery {
  return { duration, power, afterLast };
}

export function powerZone(pct: number): TempoZone {
  return pct < 65 ? 1 : pct < 75 ? 2 : pct < 90 ? 3 : pct < 105 ? 4 : 5;
}

function blockForStep(step: CreatorStep, index: number): SessionEditorBlock {
  const ramp = step.type === 'ramp';
  const end = ramp ? step.end : step.start;
  const free = step.type === 'free';
  const base: Omit<SessionEditorBlock, 'id' | 'clientId' | 'note' | 'durationSec'> = step.legacy ?? {
    kind: step.phase ?? (step.type === 'rest' ? 'recovery' : 'work'),
    zone: powerZone((step.start + end) / 2),
    reps: null,
    target: free ? null : {
      metric: 'power', mode: 'relative', reference: 'ftp',
      low: Math.min(step.start, end), high: Math.max(step.start, end),
    },
    skipped: false,
    ...(ramp ? { rampDirection: end < step.start ? 'down' : 'up' } : {}),
  };
  return {
    ...base,
    clientId: `creator-${index}`,
    id: null,
    durationSec: step.duration,
    note: step.cue ?? '',
    ...(step.cadence ? { cadenceRpm: step.cadence } : {}),
    ...(step.mode || (free && !step.legacy) ? { controlMode: step.mode ?? 'free' } : {}),
  };
}

export function recoveryStep(recovery: CreatorRecovery): CreatorStep {
  return {
    ...(recovery.legacy ?? createStep('rest', recovery.duration, recovery.power)),
    duration: recovery.duration,
    start: recovery.power,
    end: recovery.power,
  };
}

/** Expands only the tree. A legacy row can still hold its original stored reps. */
export function flattenCreatorTree(items: CreatorNode[]): SessionEditorBlock[] {
  const blocks: SessionEditorBlock[] = [];
  function append(step: CreatorStep) {
    if (blocks.length >= MAX_WORKOUT_BLOCKS) throw new RangeError('This workout has too many blocks.');
    blocks.push(blockForStep(step, blocks.length));
  }
  function visit(nodes: CreatorNode[]) {
    for (const node of nodes) {
      if (node.kind === 'step') {
        append(node);
        continue;
      }
      for (let index = 0; index < node.reps; index++) {
        visit(node.items);
        if (node.recovery && (node.recovery.afterLast || index < node.reps - 1)) append(recoveryStep(node.recovery));
      }
    }
  }
  visit(items);
  return blocks;
}

export function serializeCreatorTree(draft: CreatorDraft) {
  return JSON.stringify({ version: 1, items: draft.items, ...(draft.auto ? { auto: true } : {}) });
}

export function parseCreatorTree(json: unknown) {
  if (typeof json !== 'string' || json.length > 2_000_000) return null;
  try {
    const parsed = tree.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function creatorSessionDraft(draft: CreatorDraft): SessionEditorDraft {
  return createEmptySessionEditorDraft({
    title: creatorName(draft).trim(),
    summary: draft.summary,
    blocks: flattenCreatorTree(draft.items),
  });
}

function stepFromBlock(block: SessionEditorBlock, ftp: number): CreatorStep {
  const scale = block.target?.mode === 'absolute' ? 100 / ftp : 1;
  const endpoints = block.target?.metric === 'power'
    ? powerTargetEndpoints(block.kind, block.target.low * scale, block.target.high * scale, block.rampDirection)
    : null;
  const phase = block.kind === 'warmup' || block.kind === 'cooldown' ? block.kind : undefined;
  const type = block.controlMode === 'free' ? 'free' : block.rampDirection || (endpoints && endpoints.start !== endpoints.end)
    ? 'ramp' : block.kind === 'recovery' || block.kind === 'pause' ? 'rest' : endpoints || block.target ? 'steady' : 'free';
  const { kind, zone, reps, target, skipped, rampDirection } = block;
  return {
    ...createStep(type, block.durationSec, Math.round(endpoints?.start ?? 60), Math.round(endpoints?.end ?? 60), phase),
    ...(block.cadenceRpm ? { cadence: block.cadenceRpm } : {}),
    ...(block.note ? { cue: block.note } : {}),
    ...(block.controlMode ? { mode: block.controlMode } : {}),
    legacy: { kind, zone, reps, target, skipped, ...(rampDirection ? { rampDirection } : {}) },
  };
}

export function deriveCreatorTree(blocks: SessionEditorBlock[], ftp = 250): CreatorNode[] {
  const steps = blocks.map((block) => stepFromBlock(block, ftp));
  const groups = groupSessionStructure(blocks.map((block, id) => ({
    id, kind: block.kind, zone: block.zone, durationSec: block.durationSec, reps: block.reps,
    note: block.note, skipped: block.skipped, targetLabel: JSON.stringify(block.target),
    targetBasis: JSON.stringify([block.rampDirection, block.controlMode, block.cadenceRpm]),
  })));
  return groups.flatMap<CreatorNode>(({ blocks, pattern, repeats, recoveryCount }) => {
    if (repeats === 1 || repeats > 30) return blocks.map(({ id }) => steps[id]);
    const rest = recoveryCount ? steps[pattern[1].id] : null;
    const inner = (rest ? pattern.slice(0, 1) : pattern).map(({ id }) => steps[id]);
    return [repeat(repeats, inner, rest ? {
      duration: rest.duration, power: rest.start, afterLast: recoveryCount === repeats, legacy: rest,
    } : undefined)];
  });
}

/** Compare everything written to a Block except database identity. */
export function creatorBlocksMatch(left: SessionEditorBlock[], right: SessionEditorBlock[]) {
  const canonical = (blocks: SessionEditorBlock[]) => createSessionEditorBlockData(serializeSessionEditorDraft(
    createEmptySessionEditorDraft({ blocks }),
  ).blocks);
  return left.length === right.length && JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}

export function openCreatorDraft(draft: SessionEditorDraft, structureJson: unknown, ftp = 250): CreatorDraft {
  const parsed = parseCreatorTree(structureJson);
  if (parsed) {
    try {
      if (creatorBlocksMatch(flattenCreatorTree(parsed.items), draft.blocks)) {
        return { title: draft.title, summary: draft.summary, items: parsed.items, auto: parsed.auto };
      }
    } catch {
      // The executable blocks are authoritative if the tree cannot be expanded.
    }
  }
  return { title: draft.title, summary: draft.summary, items: deriveCreatorTree(draft.blocks, ftp) };
}

export type CreatorSegment = { path: number[]; startSec: number; step: CreatorStep; recovery?: boolean };
export type CreatorBracket = { path: number[]; start: number; end: number; reps: number };

export function creatorProfile(items: CreatorNode[]) {
  let duration = 0;
  const segments: CreatorSegment[] = [];
  const brackets: CreatorBracket[] = [];

  function append(path: number[], step: CreatorStep, recovery = false) {
    if (segments.length >= MAX_WORKOUT_BLOCKS || step.legacy?.skipped) return;
    segments.push({ path, startSec: duration, step, recovery });
    duration += step.duration;
  }
  function visit(nodes: CreatorNode[], parent: number[]) {
    nodes.forEach((node, index) => {
      const path = [...parent, index];
      if (node.kind === 'step') {
        for (let rep = 0; rep < Math.min(node.legacy?.reps ?? 1, MAX_WORKOUT_BLOCKS); rep++) append(path, node);
        return;
      }
      const start = duration;
      for (let rep = 0; rep < node.reps && segments.length < MAX_WORKOUT_BLOCKS; rep++) {
        visit(node.items, path);
        if (node.recovery && (node.recovery.afterLast || rep < node.reps - 1)) append(path, recoveryStep(node.recovery), true);
      }
      if (duration > start) brackets.push({ path, start, end: duration, reps: node.reps });
    });
  }
  visit(items, []);
  return { duration, segments, brackets };
}

export function creatorMetrics(profile: ReturnType<typeof creatorProfile>) {
  let timed = 0;
  let fourthPower = 0;
  let load = 0;
  const zones = [0, 0, 0, 0, 0];
  for (const { step } of profile.segments) {
    if (step.type === 'free' || step.legacy?.kind === 'pause') continue;
    const start = step.start;
    const end = step.type === 'ramp' ? step.end : start;
    timed += step.duration;
    fourthPower += step.duration * rampPowerMean(start / 100, end / 100, 4);
    // The same integral the server saves as the workout's TSS.
    load += powerStepTss(step.duration, start / 100, end / 100);
    const low = Math.min(start, end);
    const high = Math.max(start, end);
    if (low === high) {
      zones[powerZone(start) - 1] += step.duration;
    } else {
      const bounds = [0, 65, 75, 90, 105, Infinity];
      zones.forEach((_, index) => {
        const overlap = Math.min(high, bounds[index + 1]) - Math.max(low, bounds[index]);
        zones[index] += Math.max(0, overlap) * step.duration / (high - low);
      });
    }
  }
  const intensity = timed ? intensityFactorFromNpPct(normalizedPowerPct(fourthPower / timed)) : 0;
  return { intensity, tss: Math.round(load), zones, free: profile.duration - timed };
}

export function formatLength(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function formatWorkoutTime(seconds: number): string {
  if (seconds < 3600) return formatLength(seconds);
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}m`;
}

export function effortName(pct: number): string {
  if (pct < 56) return 'Easy';
  if (pct < 76) return 'Endurance';
  if (pct < 88) return 'Tempo';
  if (pct < 95) return 'Sweet spot';
  if (pct < 106) return 'Threshold';
  return pct < 121 ? 'VO2' : 'Anaerobic';
}

export function stepName(step: CreatorStep) {
  if (step.type === 'free') return 'Free ride';
  if (step.type === 'rest') return 'Easy';
  if (step.type === 'ramp') {
    if (step.phase) return step.phase === 'warmup' ? 'Warm-up' : 'Cool-down';
    return step.start < step.end ? 'Ramp up' : 'Ramp down';
  }
  return effortName(step.start);
}

export function workSteps(items: CreatorNode[]): CreatorStep[] {
  return items.flatMap((node) => node.kind === 'repeat' ? workSteps(node.items)
    : (node.type === 'steady' || node.type === 'ramp') && !node.legacy?.skipped ? [node] : []);
}

export function repeatSummary(group: CreatorGroup): string {
  const only = group.items.length === 1 ? group.items[0] : null;
  if (only?.kind === 'repeat') return `${group.reps}×${repeatSummary(only)}`;
  const effort = workSteps(group.items)[0];
  return effort ? `${group.reps}×${formatLength(effort.duration)}` : `${group.reps}×`;
}

export function rankedGroups(items: CreatorNode[]) {
  return items.flatMap((node, index) => {
    if (node.kind !== 'repeat') return [];
    const score = creatorProfile([node]).segments.reduce((sum, { step }) => sum + (step.type === 'free' || step.type === 'rest' ? 0
      : step.duration * ((step.start + step.end) / 200) ** 4), 0);
    return [{ node, index, score }];
  }).sort((a, b) => b.score - a.score);
}

function automaticName(items: CreatorNode[]) {
  if (!items.length) return 'New workout';
  const groups = rankedGroups(items).slice(0, 2);
  if (groups.length) {
    const efforts = workSteps(groups[0].node.items);
    const strongest = Math.max(50, ...efforts.map((step) => step.start));
    return `${effortName(strongest)} ${groups.sort((a, b) => a.index - b.index).map(({ node }) => repeatSummary(node)).join(' + ')}`;
  }
  const longest = workSteps(items).filter((step) => step.type === 'steady').sort((a, b) => b.duration - a.duration)[0];
  return `${longest ? effortName(longest.start) : 'Ride'} ${Math.round(creatorProfile(items).duration / 60)} min`;
}

export function creatorName(draft: CreatorDraft) {
  return draft.auto || !draft.title ? automaticName(draft.items) : draft.title;
}
