/** An independent ride copy, undated until its result is saved. */
export const STARTED_WORKOUT_SOURCE = 'athlete-started';

export function isStartedWorkout(session: { source?: string | null }): boolean {
  return session.source === STARTED_WORKOUT_SOURCE;
}

/** Started, with nothing saved yet. */
export function isUnsavedStartedWorkout(session: { source?: string | null; date: Date | null }): boolean {
  return isStartedWorkout(session) && session.date === null;
}
