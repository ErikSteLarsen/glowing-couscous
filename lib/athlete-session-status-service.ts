/** Returned with 409 when a write's claim finds the session changed since it was read. */
export const SESSION_CHANGED_ERROR = 'This workout changed while you had it open. It may have been ridden or marked as done. Reload the page to see the latest version.';

export type SessionDisplayStatus = 'planned' | 'completed' | 'adjusted';

export function getSessionDisplayStatus(session: {
  status: string;
  adjusted: boolean;
  activity?: unknown;
}): SessionDisplayStatus {
  if (session.activity) return 'completed';
  if (session.adjusted) return 'adjusted';
  return 'planned';
}
