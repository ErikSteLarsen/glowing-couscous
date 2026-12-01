import {
  createSessionEditorDraftFromPersisted,
  hasBaselineActualDifference,
  serializeSessionEditorDraft,
  validateSessionEditorDraft,
  type SessionEditorDraft,
  type SessionEditorMode,
  type PersistedSessionRecord,
} from './session-editor.ts';

const MAX_NOTES_LENGTH = 2000;
const SNAPSHOT_VERSION = 1;

export function serializeSessionSnapshot(draft: SessionEditorDraft): string {
  return JSON.stringify({
    snapshotVersion: SNAPSHOT_VERSION,
    ...serializeSessionEditorDraft(draft),
  });
}

export function deserializeSessionSnapshot(mode: SessionEditorMode, input: string | null | undefined): SessionEditorDraft | null {
  if (!input) return null;

  try {
    const parsed: unknown = JSON.parse(input);
    if (!parsed || typeof parsed !== 'object') return null;
    return createSessionEditorDraftFromPersisted(mode, parsed);
  } catch {
    return null;
  }
}

export function createSessionSnapshotJson(input: PersistedSessionRecord): string {
  return serializeSessionSnapshot(createSessionEditorDraftFromPersisted('planned', input));
}

export function projectSessionSnapshotJson(
  baselineJson: string | null | undefined,
  actualJson: string | null | undefined,
) {
  const baseline = deserializeSessionSnapshot('planned', baselineJson);
  const actualCandidate = deserializeSessionSnapshot('actual', actualJson);
  return {
    baseline,
    actual: actualCandidate && (!baseline || hasBaselineActualDifference(baseline, actualCandidate)) ? actualCandidate : null,
  };
}

export function validateSessionSnapshotDraft(draft: SessionEditorDraft): string | null {
  const editorError = validateSessionEditorDraft(draft);
  if (editorError) return editorError;
  if (draft.athleteNotes.length > MAX_NOTES_LENGTH) {
    return 'Your note is too long.';
  }
  return null;
}
