type SessionMoveResult = { ok: true } | { ok: false; error: string };

/**
 * Asks the planner to move a planned workout to another day. A refusal resolves with the server's
 * reason. A request that never gets through rejects, and each caller words that itself.
 */
export async function requestSessionMove(sessionId: number, date: string): Promise<SessionMoveResult> {
  const response = await fetch(`/api/athlete/planner/sessions/${sessionId}/schedule`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date }),
  });
  if (response.ok) return { ok: true };

  const payload: unknown = await response.json().catch(() => null);
  const error = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
    ? payload.error
    : 'Could not move this workout.';
  return { ok: false, error };
}
