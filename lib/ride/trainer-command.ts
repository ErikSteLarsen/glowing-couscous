import type { ErgCommand } from './ftms-control.ts';
import type { RideRecording } from './recorder.ts';
import { ergTargetChanged } from './ride-plan.ts';

type TrainerPosition = Pick<RideRecording, 'status' | 'biasPct' | 'ergEnabled' | 'freeTrainerMode' | 'freeGradePct'> & {
  commandStepIndex: number;
  targetWatts: number | null;
  controlMode?: 'resistance' | 'free';
};

export type LastTrainerCommand = { stepIndex: number; command: ErgCommand; biasPct: number };

/** One key per step within each ride segment, so a workout switch at the same watts still counts as a new step. */
export function trainerCommandStepIndex(segmentCount: number, stepIndex: number): number {
  return segmentCount * 10_000 + stepIndex;
}

/** A decision carries the desired trainer mode and the state to remember for the next update. */
export function decideTrainerCommand(
  { status, biasPct, ergEnabled, freeTrainerMode, freeGradePct, commandStepIndex, targetWatts, controlMode }: TrainerPosition,
  previous: LastTrainerCommand | null,
): { command: ErgCommand | null; last: LastTrainerCommand | null } | null {
  if (status === 'ready') return { command: null, last: null };

  let command: ErgCommand = { mode: 'free' };
  if (status === 'running') {
    if (controlMode === 'resistance') command = { mode: 'resistance' };
    else if (controlMode === 'free') command = { mode: 'free' };
    else if (ergEnabled && targetWatts !== null) command = { mode: 'erg', watts: targetWatts };
    else if (!ergEnabled && freeTrainerMode === 'incline') command = { mode: 'slope', gradePercent: freeGradePct };
  }

  if (previous?.stepIndex === commandStepIndex) {
    const last = previous.command;
    if ((command.mode === 'free' || command.mode === 'resistance') && last.mode === command.mode) return null;
    if (command.mode === 'slope' && last.mode === 'slope' && command.gradePercent === last.gradePercent) return null;
    const threshold = previous.biasPct === biasPct ? 5 : 1;
    if (command.mode === 'erg' && last.mode === 'erg' && !ergTargetChanged(last.watts, command.watts, threshold)) return null;
  }

  return { command, last: { stepIndex: commandStepIndex, command, biasPct } };
}
