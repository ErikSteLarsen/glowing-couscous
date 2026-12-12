import { type Prisma } from '@prisma/client';
import { isFreeRideRecording } from './activity-review.ts';
import { APP_RECORDED_ACTIVITY_WHERE, isAppRecordedActivity } from './activity-source.ts';
import { readRideExecution } from './ride/ride-execution.ts';
import { RIDE_SPORT } from './sport.ts';
import { STARTED_WORKOUT_SOURCE } from './started-workout.ts';

export const workoutRideActivitySelect = {
  completedAt: true,
  durationSec: true,
  recordedWith: true,
  externalSource: true,
  importedSessionStatus: true,
  rideExecutionJson: true,
} satisfies Prisma.ActivitySelect;

type WorkoutRideActivity = Prisma.ActivityGetPayload<{ select: typeof workoutRideActivitySelect }>;

export function isWorkoutRide(activity: WorkoutRideActivity, sessionSource: string) {
  if (!isAppRecordedActivity(activity)) return false;
  const execution = readRideExecution(activity.rideExecutionJson, activity.durationSec);
  // Before recordedWith, the recorder could be identified by its execution data.
  const recordedWith = activity.recordedWith ?? 'ride';
  const unmatched = activity.importedSessionStatus === null && sessionSource !== STARTED_WORKOUT_SOURCE;
  return !isFreeRideRecording({ recordedWith }, execution, unmatched);
}

export function workoutRideSessionWhere(userId: number) {
  return {
    athleteId: userId,
    sport: RIDE_SPORT,
    blocks: { some: { skipped: false, durationSec: { gt: 0 } } },
    activity: { athleteId: userId, ...APP_RECORDED_ACTIVITY_WHERE },
  } satisfies Prisma.SessionWhereInput;
}
