'use client';

import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Bike, Check, Gauge, MonitorPlay, Play } from 'lucide-react';
import { buttonFocusClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { RIDE_DEVICE_LABEL, RIDE_DEVICE_ROLES, RideDeviceControls } from './RideDevices';
import { COURSES, courseProfile, lapClimbM, type CourseId } from '@/lib/ride/virtual-course';
import type { FreeTrainerMode } from '@/lib/ride/recorder';
import type { EntertainmentMode } from './entertainment/types';

type RideScreen = 'off' | EntertainmentMode;

const screens = [
  { id: 'course', label: 'Route', Icon: Bike },
  { id: 'off', label: 'Data', Icon: Gauge },
  { id: 'youtube', label: 'YouTube', Icon: MonitorPlay },
] as const;
const steps = ['Devices', 'Screen', 'Route'];
const headings = ['Connect your devices', 'Choose your screen', 'Choose your route'];

function choice(selected: boolean) {
  const tone = selected
    ? 'border-[var(--brand)] bg-[var(--brand-tint)] shadow-[inset_0_0_0_1px_var(--brand)]'
    : 'border-[var(--border-strong)] text-[var(--text-secondary)] control-hover:bg-[var(--raised)]';
  return `flex min-w-0 items-center gap-3 rounded-lg border px-3 text-sm font-medium ${tone} ${buttonFocusClassName}`;
}

function Sparkline({ courseId, selected }: { courseId: CourseId; selected: boolean }) {
  const path = useMemo(() => {
    const course = COURSES[courseId];
    // One shared scale, so the flat route looks flat next to the hilly one.
    const min = Math.min(...Object.values(COURSES).map((entry) => entry.minElevationM));
    const max = Math.max(...Object.values(COURSES).map((entry) => entry.maxElevationM));
    return courseProfile(40, course).map((point, index) => `${index ? 'L' : 'M'}${(index * 200) / 39} ${(36 - ((point.elevationM - min) / (max - min)) * 32).toFixed(1)}`).join(' ');
  }, [courseId]);
  return (
    <svg aria-hidden="true" viewBox="0 0 200 40" preserveAspectRatio="none" className="h-10 w-1/3 shrink-0">
      <path d={path} fill="none" stroke={selected ? 'var(--brand)' : 'var(--text-muted)'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function RideSetupPicker({
  controls, onStart, waitingForPower, onStartAnyway, onCancelStart,
  courseId, onCourse, screen, onScreen, allowVideo, trainer,
}: {
  controls: ComponentProps<typeof RideDeviceControls>;
  onStart: () => void;
  waitingForPower: boolean;
  onStartAnyway: () => void;
  onCancelStart: () => void;
  courseId: CourseId;
  onCourse: (id: CourseId) => void;
  screen: RideScreen;
  onScreen: (screen: RideScreen) => void;
  allowVideo: boolean;
  trainer: {
    mode: FreeTrainerMode;
    choices: { id: FreeTrainerMode; label: string }[];
    onChoose: (mode: FreeTrainerMode) => void;
    stepper: ReactNode;
  } | null;
}) {
  const [step, setStep] = useState(0);

  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (step !== previousStep.current) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  const next = useRef<HTMLButtonElement>(null);
  const { devices } = controls;
  const paired = RIDE_DEVICE_ROLES.filter(role => devices[role].status === 'connected');
  const summaries = [
    paired.length ? devices[paired[0]].name || RIDE_DEVICE_LABEL[paired[0]] : 'No devices',
    screens.find(item => item.id === screen)?.label,
  ];

  function goTo(index: number) {
    onCancelStart();
    setStep(index);
  }

  function mainAction() {
    if (step < 2) goTo(step + 1);
    else if (!waitingForPower) onStart();
  }

  function mainActionLabel(): ReactNode {
    if (step < 2) return <>Next<ArrowRight aria-hidden="true" size={16} /></>;
    if (waitingForPower) return 'Waiting for power…';
    if (!paired.length) return 'Start without devices';
    return <><Play aria-hidden="true" size={16} />{trainer ? 'Start free ride' : 'Start ride'}</>;
  }

  useEffect(() => {
    // A browser refusal can remove the focused Connect button.
    if (devices.blocker && document.activeElement === document.body) next.current?.focus();
  }, [devices.blocker]);

  return (
    <section aria-labelledby="setup-heading" className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-[var(--text)] sm:p-6">
      <ol aria-label="Ride setup" className="grid grid-cols-3 gap-2">
        {steps.map((label, index) => {
          const done = index < step;
          const content = (
            <>
              <span className="flex items-center gap-1.5 text-[13px] font-medium">
                {done ? <Check aria-hidden="true" size={14} /> : <span>{index + 1}</span>}
                {label}
              </span>
              {done && <span className="block truncate text-xs text-[var(--text-muted)]">{summaries[index]}</span>}
            </>
          );
          return (
            <li key={label} aria-current={step === index ? 'step' : undefined}
              className={`min-w-0 border-t-2 ${step === index ? 'border-[var(--brand)]' : 'border-[var(--border)] text-[var(--text-muted)]'}`}>
              {done ? (
                <button type="button" onClick={() => goTo(index)} className={`h-12 w-full pt-2 pb-1 align-top text-left text-[var(--text-secondary)] hover:underline ${buttonFocusClassName}`}>{content}</button>
              ) : <div className="h-12 pt-2">{content}</div>}
            </li>
          );
        })}
      </ol>
      <h2 ref={heading} tabIndex={-1} id="setup-heading" className="mt-3 text-xl font-medium tracking-tight outline-none">{headings[step]}</h2>
      <div className={trainer ? 'flow-root min-h-76 max-[374px]:min-h-90 [&_li]:py-4' : 'flow-root min-h-56'}>
        {step === 0 && <RideDeviceControls {...controls} />}
        {step === 1 && (
          <div role="group" aria-label="Screen" className="mt-4 grid gap-2">
            {screens.filter(item => allowVideo || item.id !== 'youtube').map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-pressed={screen === id} className={`${choice(screen === id)} ${trainer ? 'h-20' : 'h-14'}`} onClick={() => onScreen(id)}>
                <Icon aria-hidden="true" size={20} strokeWidth={1.6} />{label}
                {screen === id && <Check aria-hidden="true" size={17} className="ml-auto" />}
              </button>
            ))}
          </div>
        )}
        {step === 2 && (
          <>
            <div role="group" aria-label="Route" className="mt-4 grid gap-2">
              {Object.values(COURSES).map(course => (
                <button key={course.id} type="button" aria-pressed={course.id === courseId} title={course.description}
                  className={`${choice(course.id === courseId)} min-h-19 justify-between text-left`} onClick={() => onCourse(course.id)}>
                  <span className="grid">
                    {course.name}
                    <span className="data text-xs font-normal text-[var(--text-secondary)]">{course.lengthM / 1000} km, {Math.round(lapClimbM(course))} m climb</span>
                  </span>
                  <Sparkline courseId={course.id} selected={course.id === courseId} />
                </button>
              ))}
            </div>
            {trainer && (
              <fieldset className="mt-4">
                <legend className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">Trainer</legend>
                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label="Trainer mode" className="flex flex-wrap gap-2">
                    {trainer.choices.map(({ id, label }) => (
                      <button key={id} type="button" aria-pressed={id === trainer.mode}
                        className={`${choice(id === trainer.mode)} min-h-11 !px-2 !text-[13px]`} onClick={() => trainer.onChoose(id)}>
                        {id === 'erg' ? 'ERG at a set power' : label}
                      </button>
                    ))}
                  </div>
                  {trainer.stepper}
                </div>
                <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
                  {trainer.mode === 'erg' ? 'The trainer holds your chosen power.'
                    : trainer.mode === 'incline' ? 'Set the slope and shift gears to change your effort.'
                      : 'Set your effort with gears and cadence on a flat road.'}
                </p>
              </fieldset>
            )}
            <RideDeviceControls {...controls} issuesOnly />
            <p role="status" className="mt-4 text-sm empty:hidden">
              {waitingForPower ? 'Start pedalling. The ride begins when your trainer sends power.' : null}
            </p>
          </>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        {step > 0 && (
          <button type="button" className={`${secondaryButtonClassName} mr-auto min-h-11 !px-2.5`} onClick={() => goTo(step - 1)}>
            <ArrowLeft aria-hidden="true" size={16} className="max-[375px]:hidden" />Back
          </button>
        )}
        {waitingForPower && <button type="button" className={`${secondaryButtonClassName} min-h-11`} onClick={onStartAnyway}>Start anyway</button>}
        <button ref={next} type="button" className={`${primaryButtonClassName} min-h-11 min-w-28 max-[375px]:!px-2`}
          aria-disabled={waitingForPower || undefined} onClick={mainAction}>
          {mainActionLabel()}
        </button>
      </div>
    </section>
  );
}
