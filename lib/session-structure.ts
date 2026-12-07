import { formatDurationExact } from './format-duration.ts';

export type StructureBlock = {
  id: number;
  kind: string;
  zone: number;
  durationSec: number;
  reps: number | null;
  targetLabel: string | null;
  targetBasis?: string | null;
  note: string | null;
  skipped: boolean;
};

export type SessionStructureGroup = {
  blocks: StructureBlock[];
  pattern: StructureBlock[];
  repeats: number;
  recoveryCount: number;
};

function equivalent(a: StructureBlock, b: StructureBlock) {
  return a.kind === b.kind && a.zone === b.zone && a.durationSec === b.durationSec
    && (a.reps ?? 1) === (b.reps ?? 1) && a.targetLabel === b.targetLabel
    && (a.targetBasis ?? '') === (b.targetBasis ?? '')
    && (a.note ?? '') === (b.note ?? '') && a.skipped === b.skipped;
}

function recovery(block: StructureBlock) {
  return block.kind === 'pause' || block.kind === 'recovery';
}

/** Whether the blocks hold an effort, a recovery, and the same effort again. */
function hasIntervalRun(blocks: StructureBlock[]) {
  return blocks.some((block, index) => block.kind === 'work' && blocks[index + 1] && recovery(blocks[index + 1])
    && blocks[index + 2] && equivalent(block, blocks[index + 2]));
}

// Only identical, consecutive instructions are folded; every original block
// remains available to inspect. Never infer missing warm-ups or recoveries.
export function groupSessionStructure(blocks: StructureBlock[]): SessionStructureGroup[] {
  const groups: SessionStructureGroup[] = [];
  for (let start = 0; start < blocks.length;) {
    const first = blocks[start];
    const pause = blocks[start + 1];
    let end = start + 1;
    let repeats = 1;
    let recoveryCount = 0;
    if (first.kind === 'work' && pause && recovery(pause) && !first.skipped && !pause.skipped) {
      while (end + 1 < blocks.length && equivalent(pause, blocks[end]) && equivalent(first, blocks[end + 1])) {
        end += 2;
        repeats += 1;
        recoveryCount += 1;
      }
      if (repeats > 1 && end < blocks.length && equivalent(pause, blocks[end])) {
        end += 1;
        recoveryCount += 1;
      }
    }
    if (repeats > 1) {
      groups.push({ blocks: blocks.slice(start, end), pattern: [first, pause], repeats, recoveryCount });
    } else {
      // Fold repeated multi-step sets too, keeping their full pattern visible.
      let bestWidth = 1;
      let bestCount = 1;
      for (let width = 1; width <= Math.floor((blocks.length - start) / 2); width += 1) {
        const pattern = blocks.slice(start, start + width);
        // A recovery in front of a run of intervals belongs between the sets around it, not to a set.
        if ((recovery(pattern[0]) && hasIntervalRun(pattern)) || pattern.some((block) => block.skipped || block.kind === 'warmup' || block.kind === 'cooldown')) continue;
        let count = 1;
        while (start + (count + 1) * width <= blocks.length
          && pattern.every((block, offset) => equivalent(block, blocks[start + count * width + offset]))) count += 1;
        if (count > 1 && width * (count - 1) > bestWidth * (bestCount - 1)) {
          bestWidth = width;
          bestCount = count;
        }
      }
      end = start + bestWidth * bestCount;
      groups.push({ blocks: blocks.slice(start, end), pattern: blocks.slice(start, start + bestWidth), repeats: bestCount, recoveryCount: 0 });
    }
    start = end;
  }
  return groups;
}

export type SessionStructureUnit = { type: 'group'; group: SessionStructureGroup } | { type: 'sets'; sets: SessionStructureGroup[]; between: StructureBlock[] };

function sameGroup(a: SessionStructureGroup, b: SessionStructureGroup) {
  return a.blocks.length === b.blocks.length && a.blocks.every((block, index) => equivalent(block, b.blocks[index]));
}

/** The final set may leave out the recovery after its last effort. */
function sameGroupButLastRecovery(a: SessionStructureGroup, b: SessionStructureGroup) {
  const last = a.blocks.at(-1);
  return a.repeats > 1 && b.repeats === a.repeats && !!last && recovery(last)
    && b.blocks.length === a.blocks.length - 1 && b.blocks.every((block, index) => equivalent(block, a.blocks[index]));
}

function singleRecovery(group: SessionStructureGroup | undefined) {
  return group && group.blocks.length === 1 && recovery(group.blocks[0]) && !group.blocks[0].skipped && (group.blocks[0].reps ?? 1) === 1 ? group.blocks[0] : null;
}

/** A set of efforts: a repeated work/recovery group, or one work block stored with reps. */
function isEffortSet(group: SessionStructureGroup) {
  if (group.blocks.some((block) => block.skipped)) return false;
  if (group.repeats > 1) return group.pattern.some((block) => block.kind === 'work');
  return group.blocks.length === 1 && group.blocks[0].kind === 'work' && (group.blocks[0].reps ?? 1) > 1;
}

export function singleBlockGroup(block: StructureBlock): SessionStructureGroup {
  return { blocks: [block], pattern: [block], repeats: 1, recoveryCount: 0 };
}

/** "3 × (10 × 1m work, 3m recovery)" stored as reps on one block: each stored block is a set of its own. */
function isStoredRepSets(group: SessionStructureGroup) {
  const [effort, rest] = group.pattern;
  return group.repeats > 1 && group.pattern.length === 2 && effort.kind === 'work' && (effort.reps ?? 1) > 1
    && recovery(rest) && (rest.reps ?? 1) === 1;
}

/**
 * The second level of structure: consecutive identical sets of efforts with the same recovery
 * between them become one unit, so "3 × 10 × 1m" is not read as a 10 × 1m set followed by a
 * longer set that starts with the recovery. Recoveries between sets never name the unit.
 */
export function nestSessionStructure(groups: SessionStructureGroup[]): SessionStructureUnit[] {
  const flat = groups.flatMap((group) => isStoredRepSets(group) ? group.blocks.map(singleBlockGroup) : [group]);
  const units: SessionStructureUnit[] = [];
  for (let index = 0; index < flat.length;) {
    const first = flat[index];
    const pause = singleRecovery(flat[index + 1]);
    let end = index + 1;
    const sets = [first];
    const between: StructureBlock[] = [];
    if (isEffortSet(first) && pause) {
      while (end + 1 < flat.length) {
        const gap = singleRecovery(flat[end]);
        const next = flat[end + 1];
        if (!gap || !equivalent(pause, gap)) break;
        const last = !sameGroup(first, next);
        if (last && !sameGroupButLastRecovery(first, next)) break;
        between.push(gap);
        sets.push(next);
        end += 2;
        if (last) break;
      }
    }
    units.push(sets.length > 1 ? { type: 'sets', sets, between } : { type: 'group', group: first });
    index = end;
  }
  return units;
}

/** "10 × 1m": a set named by its efforts, never by the recoveries between them. Stored reps are kept: "2 × 10 × 1m". */
export function effortSetLabel(group: Pick<SessionStructureGroup, 'pattern' | 'repeats'>) {
  const efforts = group.pattern.filter((block) => !recovery(block));
  const named = efforts.length ? efforts : group.pattern;
  const inner = named.length === 1
    ? `${named[0].reps && named[0].reps > 1 ? `${named[0].reps} × ` : ''}${formatDurationExact(named[0].durationSec)}`
    : formatDurationExact(named.reduce((sum, block) => sum + block.durationSec * (block.reps ?? 1), 0));
  return group.repeats > 1 ? `${group.repeats} × ${inner}` : inner;
}

export function structureBlockLabel(block: StructureBlock) {
  const kind = block.kind === 'warmup' ? 'Warm-up' : block.kind === 'cooldown' ? 'Cool-down'
    : block.kind === 'pause' ? 'Pause' : block.kind === 'recovery' ? 'Recovery' : `Zone ${block.zone}`;
  const duration = formatDurationExact(block.durationSec);
  return `${block.reps && block.reps > 1 ? `${block.reps} × ` : ''}${duration} ${kind.toLowerCase()}${block.skipped ? ' (skipped)' : ''}`;
}

export function describeStructureGroup(group: SessionStructureGroup) {
  if (group.recoveryCount) {
    return `${group.repeats} × ${structureBlockLabel(group.pattern[0])}, ${structureBlockLabel(group.pattern[1])} ${group.recoveryCount === group.repeats ? 'after each effort' : 'between efforts'}`;
  }
  const pattern = group.pattern.map(structureBlockLabel).join(' + ');
  return group.repeats > 1 ? `${group.repeats} × (${pattern})` : pattern;
}

/** "3 × 10 × 1m zone 5, 15s recovery between, 3m recovery between sets". */
export function describeStructureSets(sets: SessionStructureGroup[], between: StructureBlock[]) {
  const inner = sets[0].repeats > 1 ? describeStructureGroup(sets[0]) : structureBlockLabel(sets[0].blocks[0]);
  return `${sets.length} × ${inner}${between.length ? `, ${structureBlockLabel(between[0])} between sets` : ''}`;
}
