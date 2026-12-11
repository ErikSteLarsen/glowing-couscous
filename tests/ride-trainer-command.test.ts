import test from 'node:test';
import assert from 'node:assert/strict';
import type { ErgCommand } from '../lib/ride/ftms-control.ts';
import { decideTrainerCommand, trainerCommandStepIndex, type LastTrainerCommand } from '../lib/ride/trainer-command.ts';

type RidePosition = Partial<Omit<Parameters<typeof decideTrainerCommand>[0], 'commandStepIndex'>> & {
  segmentCount?: number;
  stepIndex?: number;
};

function outgoingCommands(positions: RidePosition[]) {
  let previous: LastTrainerCommand | null = null;
  const commands: Array<ErgCommand | null> = [];
  for (const { status = 'running', biasPct = 0, ergEnabled = true, freeTrainerMode = 'free', freeGradePct = 0, targetWatts = 100, segmentCount = 1, stepIndex = 0 } of positions) {
    const commandStepIndex = trainerCommandStepIndex(segmentCount, stepIndex);
    const decision = decideTrainerCommand({ status, biasPct, ergEnabled, freeTrainerMode, freeGradePct, targetWatts, commandStepIndex }, previous);
    if (decision) {
      commands.push(decision.command);
      previous = decision.last;
    }
  }
  return commands;
}

test('an ERG ramp sends every 5 W from the last sent target', () => {
  assert.deepEqual(outgoingCommands([150, 154, 155, 159, 160].map((targetWatts) => ({ targetWatts }))), [
    { mode: 'erg', watts: 150 }, { mode: 'erg', watts: 155 }, { mode: 'erg', watts: 160 },
  ]);
});

test('changing bias sends a 1 W change, then restores the 5 W threshold', () => {
  assert.deepEqual(outgoingCommands([
    {},
    { biasPct: 1 },
    { biasPct: 1, targetWatts: 101 },
    { biasPct: 1, targetWatts: 105 },
    { biasPct: 1, targetWatts: 106 },
  ]), [{ mode: 'erg', watts: 100 }, { mode: 'erg', watts: 101 }, { mode: 'erg', watts: 106 }]);
});

test('pausing releases ERG, resuming restores it, and returning to setup clears the command', () => {
  assert.deepEqual(outgoingCommands([
    {},
    { status: 'paused' },
    { status: 'paused', targetWatts: 104 },
    {},
    { status: 'ready' },
    {},
  ]), [{ mode: 'erg', watts: 100 }, { mode: 'free' }, { mode: 'erg', watts: 100 }, null, { mode: 'erg', watts: 100 }]);
});

test('switching workouts or blocks sends the target even when watts are unchanged', () => {
  assert.deepEqual(outgoingCommands([
    {},
    {},
    { segmentCount: 2 },
    { segmentCount: 2 },
    { segmentCount: 2, stepIndex: 1 },
  ]), [{ mode: 'erg', watts: 100 }, { mode: 'erg', watts: 100 }, { mode: 'erg', watts: 100 }]);
});

test('free riding releases ERG once and ignores watt changes until ERG returns', () => {
  assert.deepEqual(outgoingCommands([
    { targetWatts: null },
    { targetWatts: null },
    { ergEnabled: false, targetWatts: 180 },
    { ergEnabled: false, targetWatts: 220 },
    { targetWatts: 220 },
  ]), [{ mode: 'free' }, { mode: 'erg', watts: 220 }]);
});

test('Incline sends only changes in grade or step and resumes at the retained grade', () => {
  const incline = { ergEnabled: false, freeTrainerMode: 'incline' } as const;
  assert.deepEqual(outgoingCommands([
    { ...incline, freeGradePct: 0 },
    { ...incline, freeGradePct: 0, targetWatts: 200 },
    { ...incline, freeGradePct: -0.5 },
    { ...incline, freeGradePct: -0.5, stepIndex: 1 },
    { ...incline, freeGradePct: -0.5, stepIndex: 1, status: 'paused' },
    { ...incline, freeGradePct: 3, stepIndex: 1, status: 'paused' },
    { ...incline, freeGradePct: 3, stepIndex: 1 },
    { ...incline, freeGradePct: 3, stepIndex: 1, status: 'finished' },
  ]), [
    { mode: 'slope', gradePercent: 0 },
    { mode: 'slope', gradePercent: -0.5 },
    { mode: 'slope', gradePercent: -0.5 },
    { mode: 'free' },
    { mode: 'slope', gradePercent: 3 },
    { mode: 'free' },
  ]);
});

test('workout ERG overrides Incline, and turning ERG off restores it', () => {
  assert.deepEqual(outgoingCommands([
    { freeTrainerMode: 'incline', freeGradePct: 3 },
    { freeTrainerMode: 'incline', freeGradePct: 3, ergEnabled: false },
    { freeTrainerMode: 'incline', freeGradePct: 3.5, ergEnabled: false },
    { freeTrainerMode: 'incline', freeGradePct: 3.5 },
  ]), [
    { mode: 'erg', watts: 100 },
    { mode: 'slope', gradePercent: 3 },
    { mode: 'slope', gradePercent: 3.5 },
    { mode: 'erg', watts: 100 },
  ]);
});
