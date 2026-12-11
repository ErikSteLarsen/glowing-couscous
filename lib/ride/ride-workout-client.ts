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

export async function fetchRideWorkoutChoices(day: string, fetcher: typeof fetch = fetch): Promise<{ ok: true; choices: RideWorkoutChoice[] } | { ok: false; error: string }> {
  try {
    const response = await fetcher(`/api/athlete/ride/workouts?day=${encodeURIComponent(day)}`, { cache: 'no-store' });
    if (!response.ok) return { ok: false, error: await readError(response, 'Could not load your workouts. Try again.') };
    const body = (await response.json()) as { choices?: RideWorkoutChoice[] };
    return { ok: true, choices: body.choices ?? [] };
  } catch {
    return { ok: false, error: 'Could not reach TempoBuilder.' };
  }
}

/**
 * Resolves a choice to the session to ride: a planned workout is ridden as it is. A saved workout opens its copy
 * planned within a week of `day` when there is one, otherwise a started workout (kept out of the Calendar until a
 * ride is saved to it); then its plan is loaded.
 */
export async function openRideWorkoutChoice(choice: Pick<RideWorkoutChoice, 'source' | 'id'>, day: string, fetcher: typeof fetch = fetch): Promise<RideWorkoutResult> {
  if (choice.source === 'planned') return fetchRideWorkout(choice.id, fetcher);
  try {
    const response = await fetcher(`/api/athlete/workouts/${choice.id}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: day, nearby: true }),
    });
    if (!response.ok) return { ok: false, error: await readError(response, 'Could not open this workout. Try again.') };
    const body = (await response.json()) as { sessionId?: unknown };
    if (typeof body.sessionId !== 'number') return { ok: false, error: 'Could not open this workout. Try again.' };
    // A planned copy loads with its `plannedDay`, so the ride screen can say which day it counts for.
    return fetchRideWorkout(body.sessionId, fetcher);
  } catch {
    return { ok: false, error: 'Could not reach TempoBuilder.' };
  }
}
