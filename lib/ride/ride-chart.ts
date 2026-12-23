import { wattZone } from '../power-zone.ts';
import { applyBias, type RidePlan, type RidePlanStep } from './ride-plan.ts';
import type { RideRecording } from './recorder.ts';

export type RideChartBucket = { x: number; width: number; power: number | null; target: number | null; heartRate: number | null };

type RideChartData = Pick<RideRecording, 'samples' | 'laps' | 'timerSec'>;

/** Current position on the plan timeline; skipped steps jump ahead, free riding extends past the end. */
export function planPositionSec(recording: Pick<RideRecording, 'stepIndex' | 'stepElapsedSec' | 'timerSec' | 'laps'>, plan: RidePlan): number {
  const step = plan.steps[recording.stepIndex];
  if (step) return step.startSec + recording.stepElapsedSec;
  const freeLap = recording.laps.at(-1);
  return plan.totalSec + (freeLap && freeLap.stepIndex >= plan.steps.length ? recording.timerSec - freeLap.startSec : 0);
}

/** Recorded power on the plan timeline while following a workout. */
export function powerBuckets(recording: RideChartData, plan: RidePlan, domainSec: number, maxBuckets = 300): RideChartBucket[] {
  const width = Math.max(1, Math.ceil(domainSec / maxBuckets));
  const sums = new Map<number, { power: number; powerCount: number; target: number; targetCount: number; hr: number; hrCount: number }>();
  for (const lap of recording.laps) {
    const step = plan.steps[lap.stepIndex];
    const base = step?.startSec ?? plan.totalSec;
    const end = lap.endSec ?? recording.timerSec;
    for (let t = lap.startSec; t < end && t < recording.samples.length; t += 1) {
      const sample = recording.samples[t];
      const bucket = Math.floor((base + t - lap.startSec) / width);
      const entry = sums.get(bucket) ?? { power: 0, powerCount: 0, target: 0, targetCount: 0, hr: 0, hrCount: 0 };
      if (sample.p !== null) { entry.power += sample.p; entry.powerCount += 1; }
      if (sample.tgt !== null) { entry.target += sample.tgt; entry.targetCount += 1; }
      if (sample.hr !== null && sample.hr > 0) { entry.hr += sample.hr; entry.hrCount += 1; }
      sums.set(bucket, entry);
    }
  }
  return [...sums.entries()].sort(([left], [right]) => left - right).map(([bucket, entry]) => ({
    x: bucket * width,
    width,
    power: entry.powerCount ? Math.round(entry.power / entry.powerCount) : null,
    target: entry.targetCount ? Math.round(entry.target / entry.targetCount) : null,
    heartRate: entry.hrCount ? Math.round(entry.hr / entry.hrCount) : null,
  }));
}

/** Watts to either side that still count as on target: 5%, or 10 W at low power. */
export const complianceTolerance = (target: number) => Math.max(10, target * 0.05);

export function complianceTone(power: number | null, target: number | null): 'on' | 'over' | 'under' | 'none' {
  if (power === null || target === null || target <= 0) return 'none';
  const tolerance = complianceTolerance(target);
  if (power > target + tolerance) return 'over';
  if (power < target - tolerance) return 'under';
  return 'on';
}

/** A ramp uses its midpoint. Without FTP or watt targets keep the authored zone. */
export function stepIntensityZone(step: Pick<RidePlanStep, 'startWatts' | 'endWatts' | 'zone'>, ftpWatts: number | null, biasPct = 0): number {
  if (step.startWatts === null || step.endWatts === null) return step.zone;
  return wattZone(applyBias((step.startWatts + step.endWatts) / 2, biasPct), ftpWatts) ?? step.zone;
}

/** Generous average glyph width of the chart's numerals, in em. */
const LABEL_CHAR_EM = 0.62;
const LABEL_PADDING_PX = 7;
const LABEL_LINE_EM = 1.25;
/** Space under and over a label inside its block. */
const LABEL_MARGIN_PX = 8;

/** A block's length as short as it reads: "45s", "5m", "2:30", "75m". */
export function shortDuration(totalSec: number): string {
  if (totalSec < 60) return `${totalSec}s`;
  const seconds = totalSec % 60;
  const minutes = Math.floor(totalSec / 60);
  return seconds ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${minutes}m`;
}

/**
 * The lines to write inside a block of the profile: its length and effort on one line
 * ("5m – 300 W"), else on two, else the effort alone, else the bare watts, else nothing. The effort
 * is a ramp ("150–250 W") or, without watts, the zone ("Z2"); a pause has only its length.
 */
export function blockLabelLines(
  step: Pick<RidePlanStep, 'kind' | 'zone' | 'durationSec' | 'startWatts' | 'endWatts' | 'controlMode'>,
  room: { widthPx: number; heightPx: number; fontPx: number },
  biasPct = 0,
): string[] {
  const duration = shortDuration(step.durationSec);
  let forms: string[][];
  if (step.controlMode === 'free') {
    forms = [[`${duration} – Free ride`], [duration, 'Free'], ['Free'], [duration]];
  } else if (step.startWatts !== null && step.endWatts !== null) {
    const start = applyBias(step.startWatts, biasPct);
    const end = applyBias(step.endWatts, biasPct);
    const watts = start === end ? `${start}` : `${start}–${end}`;
    forms = [[`${duration} – ${watts} W`], [duration, `${watts} W`], [`${watts} W`], [duration, watts], [watts]];
  } else if (step.kind === 'pause') {
    forms = [[duration]];
  } else {
    forms = [[`${duration} – Z${step.zone}`], [duration, `Z${step.zone}`], [`Z${step.zone}`]];
  }
  const fits = (lines: string[]) =>
    Math.max(...lines.map((line) => line.length)) * LABEL_CHAR_EM * room.fontPx + LABEL_PADDING_PX <= room.widthPx
    && lines.length * LABEL_LINE_EM * room.fontPx + LABEL_MARGIN_PX <= room.heightPx;
  return forms.find(fits) ?? [];
}

/**
 * The whole ride as a profile, one block per lap at the ERG target that was held (a ramp from its first to last
 * target); laps without a target draw low and faint. Used for free ride and rides with several segments, where no
 * single workout plan describes the timeline.
 */
export function rideTimelinePlan(recording: RideChartData, ftpWatts: number | null): RidePlan {
  const steps: RidePlanStep[] = [];
  recording.laps.forEach((lap, index) => {
    const end = Math.min(lap.endSec ?? recording.timerSec, recording.samples.length);
    if (end <= lap.startSec) return;
    const targets = recording.samples.slice(lap.startSec, end).map((sample) => sample.tgt).filter((value): value is number => value !== null);
    const startWatts = targets.length ? targets[0] : null;
    const endWatts = targets.length ? targets[targets.length - 1] : null;
    steps.push({ id: `lap-${index}`, kind: lap.step?.kind ?? 'work', zone: lap.step?.zone ?? 1, startSec: lap.startSec, durationSec: end - lap.startSec, lowWatts: startWatts, highWatts: endWatts, startWatts, endWatts });
  });
  return { steps, totalSec: recording.timerSec, ftpWatts };
}

/** Recorded power and heart rate on the ride's own clock, averaged into at most `maxBuckets` columns. */
export function rideTimelineBuckets(recording: Pick<RideRecording, 'samples'>, domainSec: number, maxBuckets = 300): RideChartBucket[] {
  const width = Math.max(1, Math.ceil(domainSec / maxBuckets));
  const buckets: RideChartBucket[] = [];
  for (let start = 0; start < recording.samples.length; start += width) {
    const slice = recording.samples.slice(start, start + width);
    const mean = (values: Array<number | null>, positiveOnly = false) => {
      const present = values.filter((value): value is number => value !== null && (!positiveOnly || value > 0));
      return present.length ? Math.round(present.reduce((sum, value) => sum + value, 0) / present.length) : null;
    };
    buckets.push({ x: start, width: slice.length, power: mean(slice.map((sample) => sample.p)), target: mean(slice.map((sample) => sample.tgt)), heartRate: mean(slice.map((sample) => sample.hr), true) });
  }
  return buckets;
}

/**
 * Efforts of about the same power. `durationSec` is set when they all last the same;
 * `centerSec` is the middle of a lone effort, else of the stretch they span.
 */
type SetEffort = { lowWatts: number; highWatts: number; durationSec: number | null; centerSec: number };

type IntervalSet = { durationSec: number; high: SetEffort; low: SetEffort | null };

function setEffort(steps: { watts: number; startSec: number; durationSec: number }[], setCenterSec: number): SetEffort {
  const watts = steps.map((step) => step.watts);
  const { startSec, durationSec } = steps[0];
  return {
    lowWatts: Math.min(...watts),
    highWatts: Math.max(...watts),
    durationSec: steps.every((step) => step.durationSec === durationSec) ? durationSec : null,
    centerSec: steps.length === 1 ? startSec + durationSec / 2 : setCenterSec,
  };
}

/**
 * Neighbouring steady blocks too narrow for a label of their own, as one set with its efforts
 * and its recoveries, so short intervals can be named together.
 */
export function intervalSets(steps: RidePlanStep[], hasOwnLabel: (index: number) => boolean): IntervalSet[] {
  const runs: RidePlanStep[][] = [];
  let run: RidePlanStep[] | null = null;
  steps.forEach((step, index) => {
    if (step.startWatts === null || step.startWatts !== step.endWatts || hasOwnLabel(index)) run = null;
    else if (run) run.push(step);
    else runs.push(run = [step]);
  });
  return runs.map((members) => {
    const efforts = members.map(({ startWatts, startSec, durationSec }) => ({ watts: Math.round(startWatts ?? 0), startSec, durationSec }));
    const durationSec = efforts.reduce((sum, effort) => sum + effort.durationSec, 0);
    const centerSec = efforts[0].startSec + durationSec / 2;
    const watts = efforts.map((effort) => effort.watts);
    const middle = (Math.min(...watts) + Math.max(...watts)) / 2;
    const recoveries = efforts.filter((effort) => effort.watts < middle);
    return {
      durationSec,
      high: setEffort(efforts.filter((effort) => effort.watts >= middle), centerSec),
      low: recoveries.length ? setEffort(recoveries, centerSec) : null,
    };
  });
}

/** One line for a set's efforts: "40s – 363 W", else "363 W", else the bare watts, else nothing. */
export function setEffortLabel({ lowWatts, highWatts, durationSec }: Omit<SetEffort, 'centerSec'>, room: { widthPx: number; fontPx: number }): string | null {
  const watts = lowWatts === highWatts ? `${highWatts}` : `${lowWatts}–${highWatts}`;
  const forms = [`${watts} W`, watts];
  if (durationSec !== null) forms.unshift(`${shortDuration(durationSec)} – ${watts} W`);
  return forms.find((form) => form.length * LABEL_CHAR_EM * room.fontPx + LABEL_PADDING_PX <= room.widthPx) ?? null;
}
