import type { RideWorkout, RideWorkoutChoice } from './ride-workout-service.ts';

export type RideWorkoutResult = { ok: true; workout: RideWorkout } | { ok: false; error: string };

async function readError(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === 'string' ? body.error : fallback;
}

/** A bike workout's ERG plan, loaded without leaving the ride. */
export async function fetchRideWorkout(sessionId: number, fetcher: typeof fetch = fetch): Promise<RideWorkoutResult> {
  try {
    const response = await fetcher(`/api/athlete/ride/workouts/${sessionId}`, { cache: 'no-store' });
    if (!response.ok) return { ok: false, error: await readError(response, 'Could not open this workout. Try again.') };
    const body = (await response.json()) as { workout?: RideWorkout };
    return body.workout ? { ok: true, workout: body.workout } : { ok: false, error: 'Could not open this workout. Try again.' };
  } catch {
    return { ok: false, error: 'Could not reach TempoBuilder.' };
  }
}

export async function fetchRideWorkoutChoices(fetcher: typeof fetch = fetch): Promise<{ ok: true; choices: RideWorkoutChoice[] } | { ok: false; error: string }> {
  try {
    const response = await fetcher('/api/athlete/ride/workouts', { cache: 'no-store' });
    if (!response.ok) return { ok: false, error: await readError(response, 'Could not load your workouts. Try again.') };
    const body = (await response.json()) as { choices?: RideWorkoutChoice[] };
    return { ok: true, choices: body.choices ?? [] };
  } catch {
    return { ok: false, error: 'Could not reach TempoBuilder.' };
  }
}

/** Opens a saved workout copy and loads its trainer targets. */
export async function openRideWorkoutChoice(id: number, fetcher: typeof fetch = fetch): Promise<RideWorkoutResult> {
  try {
    const response = await fetcher(`/api/athlete/workouts/${id}/start`, {
      method: 'POST',
    });
    if (!response.ok) return { ok: false, error: await readError(response, 'Could not open this workout. Try again.') };
    const body = (await response.json()) as { sessionId?: unknown };
    if (typeof body.sessionId !== 'number') return { ok: false, error: 'Could not open this workout. Try again.' };
    return fetchRideWorkout(body.sessionId, fetcher);
  } catch {
    return { ok: false, error: 'Could not reach TempoBuilder.' };
  }
}
