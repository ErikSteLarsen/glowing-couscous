import { normalizeSessionEditorDraft, serializeSessionEditorDraft, type SessionEditorDraft } from './session-editor.ts';
import type { RecoveryDraft } from './draft-recovery.ts';

export function parseWorkoutRecovery(payload: string) {
  try {
    const value = JSON.parse(payload);
    if (!value || !value.draft || typeof value.draft.title !== 'string' || typeof value.draft.sport !== 'string' || !Array.isArray(value.draft.blocks) || value.draft.blocks.length > (value.structureJson ? 4000 : 1000) || typeof value.requestKey !== 'string' || (value.requestKey !== '' && !/^[a-zA-Z0-9-]{16,80}$/.test(value.requestKey))) return null;
    const source = value.catalogSource;
    const catalogSource = typeof source?.slug === 'string' && typeof source.name === 'string' ? { slug: source.slug as string, name: source.name as string } : null;
    return { draft: normalizeSessionEditorDraft(value.draft), requestKey: value.requestKey, catalogSource, ...(typeof value.structureJson === 'string' ? { structureJson: value.structureJson } : {}) };
  } catch { return null; }
}

type SavedWorkout = { id: number; title: string; updatedAt?: string | Date; contentKey: string };

function savedRevision(workout: SavedWorkout) {
  return workout.updatedAt ? new Date(workout.updatedAt).toISOString() : '';
}

/** cyrb53: a 53-bit string hash, synchronous and the same on the server and in the browser. */
function hashText(text: string) {
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }
  first = Math.imul(first ^ (first >>> 16), 2246822507) ^ Math.imul(second ^ (second >>> 13), 3266489909);
  second = Math.imul(second ^ (second >>> 16), 2246822507) ^ Math.imul(first ^ (first >>> 13), 3266489909);
  return (4294967296 * (2097151 & second) + (first >>> 0)).toString(36);
}

/** Compact identity of what saving this draft would store, apart from its id. */
export function workoutContentKey(draft: SessionEditorDraft) {
  const content = JSON.stringify({ ...serializeSessionEditorDraft(draft), id: null, scheduledDate: null });
  return `${content.length}:${hashText(content)}`;
}

/** The name a person recognises a workout draft by: its own title, else the saved workout's. */
export function describeWorkoutDraft(record: Pick<RecoveryDraft, 'resource' | 'payload'>, workouts: SavedWorkout[]) {
  const recovered = parseWorkoutRecovery(record.payload);
  const original = record.resource === 'new' ? null : workouts.find((workout) => String(workout.id) === record.resource) ?? null;
  const name = recovered?.draft.title.trim() || original?.title.trim() || 'Untitled workout';
  const kind = record.resource === 'new' ? 'New workout' : original ? 'Unsaved changes' : 'Changes to a deleted workout';
  return { name, kind };
}

/** A draft of a saved workout is redundant when it was taken from the current version and changes nothing. */
export function isWorkoutDraftRedundant(record: Pick<RecoveryDraft, 'resource' | 'payload' | 'baseline'>, workouts: SavedWorkout[]) {
  if (record.resource === 'new') return false;
  const original = workouts.find((workout) => String(workout.id) === record.resource);
  const recovered = parseWorkoutRecovery(record.payload);
  if (!original || !recovered || record.baseline !== savedRevision(original)) return false;
  return !recovered.structureJson && workoutContentKey(recovered.draft) === original.contentKey;
}
