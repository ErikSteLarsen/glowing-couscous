'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight, Plus, Shuffle } from 'lucide-react';

import { filterChipClassName } from '@/components/library/CollectionFilters';
import { SportIcon } from '@/components/tempobuilder/SportBadge';
import {
  buttonFocusClassName,
  dangerTextClassName,
  formFieldClassName,
  formLabelClassName,
  formSelectClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '@/components/ui';
import { getCalendarHref, parseCalendarDay, type CalendarView } from '@/lib/calendar-navigation';
import {
  formatPlacementDate,
  getDateRangeLabel,
  getPlacementReturnHref,
  getPlanButtonLabel,
  getPlanDates,
  PLAN_WEEK_CHOICES,
  splitSourceKey,
} from '@/lib/calendar-placement';
import { formatDuration } from '@/lib/format-duration';
import { getSportLabel } from '@/lib/sport';
import { defaultSlotPattern, selectPlanWorkouts, weeklyChoices, type SlotPattern } from '@/lib/plan-catalog/selection';
import { choicesForWeek, ROUTINE_DAYS } from '@/lib/template-routine';
import { MAX_PLACEMENTS_PER_REQUEST } from '@/lib/template-period';
import { addDayKeys, weekStartOf } from '@/lib/training-load';
import { AddDialogFrame, usePlacementRequest } from '@/components/AddDialogFrame';
import type { AddablePlan } from '@/lib/placement-options';

type Step = 'plan' | 'dates' | 'review';
type ExistingSession = { id: number; day: string; title: string; sport: string; durationSec: number };
/** What is already on the Calendar for one range of days; `sessions` is null when it could not be read. */
type ExistingDays = { range: string; sessions: ExistingSession[] | null };
const STEP_LABELS: { id: Step; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'dates', label: 'Dates' },
  { id: 'review', label: 'Review' },
];

function weekOf(plan: AddablePlan, choices: Record<string, string>) {
  const workouts = selectPlanWorkouts(plan.slots, choices);
  const sports = new Map<string, number>();
  for (const { option } of workouts) sports.set(option.sport, (sports.get(option.sport) ?? 0) + 1);
  return { workouts, durationSec: workouts.reduce((sum, { option }) => sum + option.durationSec, 0), sports: [...sports] };
}

/**
 * Add training plan: choose a plan, choose its start week and how many weeks,
 * review every dated workout, then add them all in one step.
 */
export function AddPlanDialog({
  view,
  day,
  today,
  plans,
  initialKey,
  initialStart,
  initialMessage,
  returnHref,
}: {
  view: CalendarView;
  day: string;
  today: string;
  plans: AddablePlan[];
  initialKey: string | null;
  /** Monday the plan starts on by default. */
  initialStart: string;
  initialMessage: string;
  /** Where Cancel goes when the dialog was opened from another page; Calendar otherwise. */
  returnHref: string | null;
}) {
  const router = useRouter();
  const ids = useId();
  const initial = plans.find((plan) => plan.key === initialKey) ?? null;
  const [step, setStep] = useState<Step>(initial ? 'dates' : 'plan');
  const [selectedKey, setSelectedKey] = useState<string | null>(initial?.key ?? null);
  const [start, setStart] = useState(initialStart);
  const [weeks, setWeeks] = useState(initial?.defaultWeeks ?? 1);
  // Each choice slot rotates or repeats one option; the review can change single weeks.
  const [patterns, setPatterns] = useState<Record<string, SlotPattern>>({});
  const [overrides, setOverrides] = useState<Record<string, Record<number, string>>>({});
  const { send, isPending, error, setError } = usePlacementRequest();
  const [existing, setExisting] = useState<ExistingDays | null>(null);

  const plan = plans.find((entry) => entry.key === selectedKey) ?? null;
  // Replace, so Back after closing does not reopen the dialog.
  const close = () => router.replace(returnHref ?? getCalendarHref(view, day), { scroll: false });
  const stepTrail = STEP_LABELS.map(({ id, label }) => {
    const order = STEP_LABELS.findIndex((entry) => entry.id === id) - STEP_LABELS.findIndex((entry) => entry.id === step);
    return { label, state: order < 0 ? 'done' as const : order === 0 ? 'current' as const : 'next' as const };
  });

  // The review shows what each day already holds beside what the plan adds.
  const reviewStart = step === 'review' && plan && parseCalendarDay(start) ? weekStartOf(start) : null;
  const reviewRange = reviewStart ? `${reviewStart}:${addDayKeys(reviewStart, weeks * 7 - 1)}` : '';
  useEffect(() => {
    if (!reviewRange) return;
    const [first, last] = reviewRange.split(':');
    const controller = new AbortController();
    fetch(`/api/athlete/planner/days?start=${first}&end=${last}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { sessions?: ExistingSession[] } | null) => setExisting({ range: reviewRange, sessions: payload?.sessions ?? null }))
      .catch(() => {
        if (!controller.signal.aborted) setExisting({ range: reviewRange, sessions: null });
      });
    return () => controller.abort();
  }, [reviewRange]);

  if (!plan || step === 'plan') {
    const mine = plans.filter((entry) => entry.origin === 'mine');
    const builtIn = plans.filter((entry) => entry.origin === 'built-in');
    const choose = (entry: AddablePlan) => {
      if (entry.key !== selectedKey) { setPatterns({}); setOverrides({}); setWeeks(entry.defaultWeeks); }
      setSelectedKey(entry.key);
      setStep('dates');
      setError('');
    };
    return (
      <AddDialogFrame
        title="Add training plan"
        description="A plan is a week of workouts. Add it for one week or repeat it for several."
        steps={stepTrail}
        busy={false}
        onClose={close}
        footer={<button type="button" onClick={close} className={`${secondaryButtonClassName} max-md:min-h-11`}>Cancel</button>}
      >
        <div className="flex flex-col gap-6">
          {initialMessage ? <p className="text-[13px] text-[var(--status-warning)]">{initialMessage}</p> : null}
          <PlanList title="My training plans" plans={mine} selectedKey={selectedKey} onChoose={choose} empty={(
            <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-3 text-[13px] text-[var(--text-secondary)]">
              No plans of your own yet. <Link href="/athlete/templates" className={`rounded-sm text-[var(--brand)] underline underline-offset-4 ${buttonFocusClassName}`}>Build one in Training plans</Link>, or start with a built-in week below.
            </p>
          )} />
          <PlanList title="Built-in plans" plans={builtIn} selectedKey={selectedKey} onChoose={choose} />
        </div>
      </AddDialogFrame>
    );
  }

  const choices = weeklyChoices(plan.slots, weeks, patterns, overrides);
  const weekPlans = Array.from({ length: weeks }, (_, index) => weekOf(plan, choicesForWeek(choices, index)));
  const week = weekPlans[0];
  const totalDurationSec = weekPlans.reduce((sum, entry) => sum + entry.durationSec, 0);
  const monday = parseCalendarDay(start) ? weekStartOf(start) : null;
  const dates = monday ? getPlanDates(monday, weeks) : [];
  const placements = dates.length
    ? weekPlans.flatMap((entry, index) => entry.workouts.map(({ slotId, weekday, option }) => ({ slotId, date: dates[index * 7 + weekday], title: option.title, sport: option.sport, durationSec: option.durationSec })))
    : [];
  const thisWeek = weekStartOf(today);
  const nextWeek = addDayKeys(thisWeek, 7);
  const alternatives = plan.slots.filter((slot) => slot.options.length > 1);
  const tooMany = placements.length > MAX_PLACEMENTS_PER_REQUEST;
  const range = dates.length ? `${dates[0]}:${dates[dates.length - 1]}` : '';
  const existingSessions = existing?.range === range ? existing.sessions : undefined;

  function add() {
    if (!plan || !dates.length || !placements.length) return;
    const [kind, id] = splitSourceKey(plan.key);
    const body = kind === 'built-in-plan'
      ? { sourceKind: 'built-in-plan', sourceId: id, version: plan.version, choices, dates }
      : { sourceKind: 'template', sourceId: Number(id), choices, dates };
    send('/api/athlete/planner/placements', body, (sessionIds) => router.push(getPlacementReturnHref(view, dates, sessionIds.length || placements.length), { scroll: false }));
  }

  const planHeader = (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--field-selected-border)] bg-[var(--brand-tint)] px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[var(--text)] [overflow-wrap:anywhere]">{plan.name}</p>
        <p className="data text-[13px] text-[var(--text-secondary)]">{week.workouts.length} workouts a week · {formatDuration(week.durationSec)} a week</p>
      </div>
      <button type="button" disabled={isPending} onClick={() => setStep('plan')} className={`${secondaryButtonClassName} max-md:min-h-11`}>Change</button>
    </div>
  );

  if (step === 'dates') {
    return (
      <AddDialogFrame
        title="Add training plan"
        steps={stepTrail}
        busy={false}
        onClose={close}
        footer={<>
          <button type="button" onClick={() => setStep('plan')} className={`${secondaryButtonClassName} max-md:min-h-11`}>Back</button>
          <button type="button" disabled={!dates.length || tooMany} onClick={() => setStep('review')} className={`${primaryButtonClassName} max-md:min-h-11`}>
            Review {placements.length} workouts<ChevronRight aria-hidden="true" size={16} />
          </button>
        </>}
      >
        <div className="flex flex-col gap-6">
          {planHeader}

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-sm font-medium text-[var(--text)]">When should it start?</legend>
            <div className="flex flex-wrap gap-2">
              {[{ label: 'This week', value: thisWeek }, { label: 'Next week', value: nextWeek }].map((option) => (
                <button key={option.label} type="button" aria-pressed={monday === option.value} onClick={() => setStart(option.value)} className={filterChipClassName(monday === option.value)}>
                  {option.label}<span className="data text-[12px] text-[var(--text-muted)]">{formatPlacementDate(option.value)}</span>
                </button>
              ))}
            </div>
            <label className="block max-w-xs">
              <span className={formLabelClassName}>Or start in another week (pick any day in it)</span>
              <input type="date" required value={start} onChange={(event) => setStart(event.target.value)} className={`${formFieldClassName} data max-md:min-h-11`} />
            </label>
            {monday ? <p className="data text-[13px] text-[var(--text-secondary)]">Starts Monday {formatPlacementDate(monday).replace(/^Mon /, '')}</p> : <p className="text-[13px] text-[var(--text-muted)]">Choose a day to continue.</p>}
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-sm font-medium text-[var(--text)]">For how many weeks?</legend>
            <div className="flex flex-wrap gap-2">
              {PLAN_WEEK_CHOICES.map((count) => (
                <button key={count} type="button" aria-pressed={weeks === count} onClick={() => setWeeks(count)} className={filterChipClassName(weeks === count)}>
                  {count === 1 ? '1 week' : `${count} weeks`}
                </button>
              ))}
            </div>
            {dates.length ? <p className="data text-[13px] text-[var(--text-secondary)]">{getDateRangeLabel(dates)} · {alternatives.length ? 'the week repeats, with your weekly choices' : 'the same week repeats each week'}</p> : null}
            {tooMany ? <p className="text-[13px] text-[var(--status-warning)]">That is {placements.length} workouts. Choose fewer weeks to add at most {MAX_PLACEMENTS_PER_REQUEST} at once.</p> : null}
          </fieldset>

          {alternatives.length ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-medium text-[var(--text)]">Weekly choices</legend>
              <p className="text-[13px] text-[var(--text-secondary)]">
                {alternatives.length === 1 ? 'One day offers' : `${alternatives.length} days offer`} a choice of workouts. Rotate between them or keep one. You can change any single week in the review.
              </p>
              <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] p-4">
                {alternatives.map((slot) => {
                  const pattern = patterns[slot.id] ?? defaultSlotPattern(slot);
                  return (
                    <label key={slot.id} className="block">
                      <span className={formLabelClassName}>{ROUTINE_DAYS[slot.weekday]}: {slot.label} <span className="font-normal text-[var(--text-muted)]">({slot.options.length} options)</span></span>
                      <select
                        className={`${formSelectClassName} max-md:min-h-11`}
                        value={pattern === 'rotate' ? 'rotate' : pattern.always}
                        onChange={(event) => {
                          const value = event.target.value;
                          setPatterns({ ...patterns, [slot.id]: value === 'rotate' ? 'rotate' : { always: value } });
                          setOverrides({ ...overrides, [slot.id]: {} });
                        }}
                      >
                        <option value="rotate">Rotate through all {slot.options.length}, one per week</option>
                        {slot.options.map((option) => (
                          <option key={option.id} value={option.id}>
                            Every week: {option.title}{option.durationSec ? ` (${formatDuration(option.durationSec)})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
        </div>
      </AddDialogFrame>
    );
  }

  return (
    <AddDialogFrame
      title="Add training plan"
      steps={stepTrail}
      busy={isPending}
      onClose={close}
      footer={<>
        <button type="button" disabled={isPending} onClick={() => setStep('dates')} className={`${secondaryButtonClassName} max-md:min-h-11`}>Back</button>
        <button type="button" disabled={isPending || !placements.length || tooMany} onClick={add} className={`${primaryButtonClassName} max-md:min-h-11`}>
          {isPending ? 'Adding…' : getPlanButtonLabel(placements.length)}
        </button>
      </>}
    >
      <div className="flex flex-col gap-5">
        <div className="space-y-1">
          <h3 className="text-base font-medium text-[var(--text)]">{plan.name}</h3>
          <p className="data text-[13px] text-[var(--text-secondary)]">
            {getDateRangeLabel(dates)} · {weeks === 1 ? '1 week' : `${weeks} weeks`} · {placements.length} workouts · {formatDuration(totalDurationSec)} in total
          </p>
          {alternatives.length ? <p className="text-[13px] text-[var(--text-muted)]">Days marked <Shuffle aria-label="choice" size={12} className="inline align-[-1px]" /> offer a choice. Pick the workout for each week.</p> : null}
        </div>

        {existingSessions === undefined ? <p role="status" className="text-[13px] text-[var(--text-muted)]">Checking what is already on your Calendar…</p> : null}
        {existingSessions === null ? <p role="status" className="text-[13px] text-[var(--status-warning)]">Couldn’t check what is already on your Calendar. Days may hold more than shown here.</p> : null}

        <ol className="flex flex-col gap-3" aria-label="Workouts to add">
          {Array.from({ length: weeks }, (_, index) => {
            const weekDates = dates.slice(index * 7, index * 7 + 7);
            const weekPlacements = placements.filter((entry) => weekDates.includes(entry.date));
            const weekExisting = existingSessions?.filter((entry) => weekDates.includes(entry.day)) ?? [];
            return (
              <li key={weekDates[0]}>
                <details className="group rounded-xl border border-[var(--border)]" open={index === 0 || undefined}>
                  <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-2 text-sm hover:bg-[var(--raised)] [&::-webkit-details-marker]:hidden ${buttonFocusClassName}`}>
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-medium text-[var(--text)]">Week {index + 1}</span>
                      <span className="data text-[13px] text-[var(--text-muted)]">{getDateRangeLabel(weekDates)} · {weekPlacements.length} new{weekExisting.length ? ` · ${weekExisting.length} already planned` : ''}</span>
                    </span>
                    <ChevronDown aria-hidden="true" size={16} className="shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                    {weekDates.map((date, weekday) => {
                      const onDay = weekPlacements.filter((entry) => entry.date === date);
                      const daySlots = plan.slots.filter((slot) => slot.weekday === weekday);
                      const already = weekExisting.filter((entry) => entry.day === date);
                      const lines = daySlots.flatMap((slot) => {
                        if (slot.options.length > 1) {
                          const picked = slot.options.find((option) => option.id === choices[slot.id][index]) ?? slot.options[0];
                          return [(
                            <ReviewLine
                              key={slot.id}
                              centerIcon
                              icon={<Shuffle aria-hidden="true" size={14} className="text-[var(--brand)]" />}
                              badge={picked.durationSec ? NEW_BADGE : null}
                              duration={picked.durationSec ? formatDuration(picked.durationSec) : null}
                            >
                              <label className="block">
                                <span className="sr-only">Week {index + 1}, {ROUTINE_DAYS[weekday]}: {slot.label}</span>
                                <select
                                  value={picked.id}
                                  disabled={isPending}
                                  onChange={(event) => setOverrides({ ...overrides, [slot.id]: { ...overrides[slot.id], [index]: event.target.value } })}
                                  className="w-full min-w-0 truncate rounded-md border border-[var(--field-border)] bg-[var(--field-surface)] py-1 pl-2 pr-7 text-[13px] text-[var(--text)] control-hover:border-[var(--field-border-hover)] focus:border-[var(--field-focus)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]/40 max-md:min-h-11"
                                >
                                  {slot.options.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
                                </select>
                              </label>
                            </ReviewLine>
                          )];
                        }
                        const entry = onDay.find((placement) => placement.slotId === slot.id);
                        return entry ? [(
                          <ReviewLine key={slot.id} icon={<SportIcon sport={entry.sport} size={14} />} badge={NEW_BADGE} duration={formatDuration(entry.durationSec)}>
                            <span className="sr-only">New, {getSportLabel(entry.sport)}: </span>
                            <span className="text-[var(--text)]">{entry.title}</span>
                          </ReviewLine>
                        )] : [];
                      });
                      return (
                        <li key={date} className="px-4 py-3 text-[13px] sm:grid sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-3 sm:py-2">
                          <span className="data mb-2 block font-medium text-[var(--text-secondary)] sm:mb-0 sm:font-normal sm:text-[var(--text-muted)]">{formatPlacementDate(date)}</span>
                          <span className="flex min-w-0 flex-col gap-2 sm:gap-1">
                            {lines}
                            {already.map((entry) => (
                              <ReviewLine
                                key={`existing-${entry.id}`}
                                muted
                                icon={<SportIcon sport={entry.sport} size={14} />}
                                badge={<span aria-hidden="true" className="rounded-full border border-[var(--border)] px-1.5 text-[11px] leading-4">Planned</span>}
                                duration={formatDuration(entry.durationSec)}
                              >
                                <span className="sr-only">Already planned, {getSportLabel(entry.sport)}: </span>
                                {entry.title}
                              </ReviewLine>
                            ))}
                            {!lines.length && !already.length ? <span className="text-[var(--text-muted)]">{emptyDayLabel(existingSessions)}</span> : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              </li>
            );
          })}
        </ol>

        <p id={`${ids}-note`} className="text-[13px] text-[var(--text-muted)]">
          Workouts already on your Calendar stay. Each added workout is its own copy you can move, change or remove later.
        </p>
        <div role="alert" className="empty:hidden">{error ? <p className={dangerTextClassName}>{error}</p> : null}</div>
      </div>
    </AddDialogFrame>
  );
}

const NEW_BADGE = <span aria-hidden="true" className="inline-flex items-center gap-0.5 rounded-full bg-[var(--brand-tint)] px-1.5 text-[11px] leading-4 text-[var(--text)]"><Plus size={10} strokeWidth={2.4} />New</span>;

/**
 * One workout in the review: title, then badge and duration on the same row.
 * On phones a title too long for the row wraps, and the badge and duration move
 * underneath; wider screens keep one line.
 */
function ReviewLine({ icon, badge, duration, muted = false, centerIcon = false, children }: {
  icon: ReactNode;
  badge: ReactNode;
  /** Null for a rest choice, which needs no badge or duration. */
  duration: string | null;
  muted?: boolean;
  /** Center the icon on a one-line control such as the choice dropdown. */
  centerIcon?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={`flex min-w-0 gap-2 ${centerIcon ? 'items-center' : 'items-start'} ${muted ? 'text-[var(--text-secondary)]' : ''}`}>
      <span className={`shrink-0 ${centerIcon ? '' : 'mt-0.5'} ${muted ? '' : 'text-[var(--text-secondary)]'}`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 sm:flex-nowrap">
        <span className="min-w-0 flex-[1_1_9rem] leading-5 [overflow-wrap:anywhere] sm:truncate">{children}</span>
        {duration ? (
          <span className="ml-auto flex shrink-0 items-center gap-2 text-[12px]">
            {badge}
            <span className="data text-[var(--text-muted)]">{duration}</span>
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** A day with nothing new: Rest once we know nothing is planned there either. */
function emptyDayLabel(existing: ExistingSession[] | null | undefined): string {
  if (existing === undefined) return '…';
  if (existing === null) return 'Nothing new';
  return 'Rest';
}

function PlanList({ title, plans, selectedKey, onChoose, empty }: {
  title: string;
  plans: AddablePlan[];
  selectedKey: string | null;
  onChoose: (plan: AddablePlan) => void;
  empty?: ReactNode;
}) {
  const ids = useId();
  if (!plans.length && !empty) return null;
  return (
    <section aria-labelledby={ids} className="flex flex-col gap-2">
      <h3 id={ids} className="text-[13px] font-medium text-[var(--text-secondary)]">{title}</h3>
      {plans.length ? (
        <ul className="flex flex-col divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
          {plans.map((plan) => {
            const week = weekOf(plan, {});
            return (
              <li key={plan.key}>
                <button
                  type="button"
                  aria-current={plan.key === selectedKey || undefined}
                  onClick={() => onChoose(plan)}
                  className={`group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--raised)] ${buttonFocusClassName} focus-visible:ring-inset focus-visible:ring-offset-0`}
                >
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block text-sm font-medium text-[var(--text)] [overflow-wrap:anywhere]">{plan.name}</span>
                    {plan.summary ? <span className="block text-[13px] text-[var(--text-secondary)]">{plan.summary}</span> : null}
                    <span className="data flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-muted)]">
                      <span>{week.workouts.length} workouts a week</span>
                      <span>{formatDuration(week.durationSec)} a week</span>
                      {week.sports.map(([sport, count]) => (
                        <span key={sport} className="inline-flex items-center gap-1">
                          <SportIcon sport={sport} size={13} />{count}<span className="sr-only"> {getSportLabel(sport)}</span>
                        </span>
                      ))}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" size={16} className="shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text)]" />
                </button>
                <WeekStrip workouts={week.workouts} />
              </li>
            );
          })}
        </ul>
      ) : empty}
    </section>
  );
}

/** Monday to Sunday at a glance: each day's sports, or a dot for rest. */
function WeekStrip({ workouts }: { workouts: Array<{ weekday: number; option: { sport: string; title: string } }> }) {
  return (
    <ol aria-label="Week preview" className="grid grid-cols-7 gap-1 px-4 pb-3">
      {ROUTINE_DAYS.map((name, weekday) => {
        const onDay = workouts.filter((entry) => entry.weekday === weekday);
        return (
          <li key={name} className="flex min-w-0 flex-col items-center gap-1 rounded-md bg-[var(--raised)] px-1 py-1.5 text-[11px] text-[var(--text-muted)]">
            <span aria-hidden="true">{name.slice(0, 3)}</span>
            <span className="sr-only">{name}: {onDay.length ? onDay.map((entry) => entry.option.title).join(', ') : 'rest'}</span>
            <span aria-hidden="true" className="flex min-h-4 flex-wrap justify-center gap-0.5 text-[var(--text-secondary)]">
              {onDay.length ? onDay.map((entry, index) => <SportIcon key={index} sport={entry.option.sport} size={13} />) : <span>–</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
