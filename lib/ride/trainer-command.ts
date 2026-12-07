import type { ErgCommand } from './ftms-control.ts';
import type { RideRecording } from './recorder.ts';
import { ergTargetChanged } from './ride-plan.ts';

type TrainerPosition = Pick<RideRecording, 'status' | 'biasPct' | 'ergEnabled'> & {
  commandStepIndex: number;
  targetWatts: number | null;
};

export type LastTrainerCommand = { stepIndex: number; watts: number | null; erg: boolean; biasPct: number };

/** One key per step within each ride segment, so a workout switch at the same watts still counts as a new step. */
export function trainerCommandStepIndex(segmentCount: number, stepIndex: number): number {
  return segmentCount * 10_000 + stepIndex;
}

/** A decision carries the desired trainer mode and the state to remember for the next update. */
export function decideTrainerCommand(
  { status, biasPct, ergEnabled, commandStepIndex, targetWatts }: TrainerPosition,
  previous: LastTrainerCommand | null,
): { command: ErgCommand | null; last: LastTrainerCommand | null } | null {
  if (status === 'ready') return { command: null, last: null };

  const erg = status === 'running' && ergEnabled && targetWatts !== null;
  const threshold = previous?.biasPct === biasPct ? 5 : 1;
  if (previous && previous.stepIndex === commandStepIndex && previous.erg === erg && (!erg || !ergTargetChanged(previous.watts, targetWatts, threshold))) return null;

  return {
    last: { stepIndex: commandStepIndex, watts: targetWatts, erg, biasPct },
    command: erg ? { mode: 'erg', watts: targetWatts } : { mode: 'free' },
  };
}
