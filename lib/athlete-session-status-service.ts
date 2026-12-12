export const SKIPPED_SESSION_STATUS = 'skipped';
/** Returned with 409 when a write's claim finds the session changed since it was read. */
export const SESSION_CHANGED_ERROR = 'This workout changed while you had it open. It may have been ridden or marked as done. Reload the page to see the latest version.';

export type SessionDisplayStatus = 'planned' | 'completed' | 'adjusted' | 'missed' | 'skipped';

export function getSessionDisplayStatus(session: {
  status: string;
  adjusted: boolean;
  activity?: unknown;
}): SessionDisplayStatus {
  if (session.activity) return 'completed';
  if (session.status === SKIPPED_SESSION_STATUS) return 'skipped';
  if (session.status === 'missed') return 'missed';
  if (session.adjusted) return 'adjusted';
  return 'planned';
}
