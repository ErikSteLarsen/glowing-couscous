'use client';

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Bike, Check, Gauge, MonitorPlay, Play } from 'lucide-react';
import { buttonFocusClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { RIDE_DEVICE_LABEL, RIDE_DEVICE_ROLES, RideDeviceControls } from './RideDevices';
import { RouteProfile } from './RouteProfile';
import { RouteScene } from './RouteScene';
import { JoinChoice } from './together/JoinChoice';
import type { Riding, RiderRef } from './together/use-ride-together';
import { busiestFirst } from '@/lib/ride/busiest-first';
import { COURSES, lapClimbM, type CourseId } from '@/lib/ride/virtual-course';
import type { FreeTrainerMode } from '@/lib/ride/recorder';
import type { EntertainmentMode } from './entertainment/types';

type RideScreen = 'off' | EntertainmentMode;

const screens = [
  { id: 'course', label: 'Route', Icon: Bike },
  { id: 'off', label: 'Data', Icon: Gauge },
  { id: 'youtube', label: 'YouTube', Icon: MonitorPlay },
] as const;
const headings = ['Connect your devices', 'Choose your screen', 'Choose your route'];

function choice(selected: boolean) {
  const tone = selected
    ? 'border-[var(--brand)] bg-[var(--brand-tint)] shadow-[inset_0_0_0_1px_var(--brand)]'
    : 'border-[var(--border-strong)] text-[var(--text-secondary)] control-hover:bg-[var(--raised)]';
  return `flex min-w-0 items-center gap-3 rounded-lg border px-3 text-sm font-medium ${tone} ${buttonFocusClassName}`;
}

const routeGround: Partial<Record<CourseId, string>> = { lakeside: '#96714b', riverside: '#6f9a56', world: '#946d60' };
const townGround = '#6d7f5c';

/** How many riders are online on a route, with a green dot when somebody is. Its line is kept empty while the number isn't known. */
function OnlineCount({ count }: { count: number | undefined }) {
  return (
    <span className={`data mt-1 flex items-center gap-1.5 text-xs ${count ? 'font-medium text-white' : 'font-normal text-[#d8e1ea]'} ${count === undefined ? 'invisible' : ''}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${count ? 'bg-[#3ddc84] shadow-[0_0_0_3px_rgb(61_220_132/0.25)]' : 'bg-[#8b98a5]'}`} />
      {count ?? 0} online
    </span>
  );
}

/** The ride setup: devices, screen and route, one step at a time. */
export function RideSetupPicker({
  controls, onStart, waitingForPower, onStartAnyway, onCancelStart,
  courseId, onCourse, screen, onScreen, allowVideo, trainer, riding, online = false, join = null, onJoin, together,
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
  /** Who rides each route now, when known. */
  riding?: Riding;
  /** The rider is Online, so can choose someone to join. */
  online?: boolean;
  join?: RiderRef | null;
  onJoin?: (rider: RiderRef | null) => void;
  /** The Online or Offline choice. */
  together?: ReactNode;
}) {
  const [step, setStep] = useState(0);
  // Set on entering the route step, so counts that arrive later don't move tiles under the rider.
  const [routes, setRoutes] = useState(() => Object.values(COURSES));
  const steps = ['Devices', trainer ? 'Settings' : 'Screen', 'Route'];

  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (step !== previousStep.current) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  const chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The list of routes scrolls, and opens where the chosen one is.
    const list = chosen.current?.parentElement;
    if (step === 2 && list && chosen.current) list.scrollTop = chosen.current.offsetTop - list.offsetTop - (list.clientHeight - chosen.current.offsetHeight) / 2;
  }, [step]);

  const next = useRef<HTMLButtonElement>(null);
  const { devices } = controls;
  const paired = RIDE_DEVICE_ROLES.filter(role => devices[role].status === 'connected');
  const summaries = [
    paired.length ? devices[paired[0]].name || RIDE_DEVICE_LABEL[paired[0]] : 'No devices',
    [screens.find(item => item.id === screen)?.label, trainer?.choices.find(item => item.id === trainer.mode)?.label].filter(Boolean).join(', '),
  ];

  function goTo(index: number) {
    onCancelStart();
    if (index === 2) setRoutes(busiestFirst(Object.values(COURSES), riding));
    setStep(index);
  }

  function mainAction() {
    if (step < 2) goTo(step + 1);
    else if (!waitingForPower) onStart();
  }

  function mainActionLabel(): ReactNode {
    if (step < 2) return <>Next<ArrowRight aria-hidden="true" size={16} /></>;
    if (waitingForPower) return <span>Waiting<span className="max-sm:hidden"> for power</span>…</span>;
    if (!paired.length) return 'Start without devices';
    return <><Play aria-hidden="true" size={16} />{trainer ? 'Start free ride' : 'Start ride'}</>;
  }

  useEffect(() => {
    // A browser refusal can remove the focused Connect button.
    if (devices.blocker && document.activeElement === document.body) next.current?.focus();
  }, [devices.blocker]);

  return (
    <section aria-labelledby="setup-heading" className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-[var(--text)] sm:p-5">
      <ol aria-label="Ride setup" className="grid grid-cols-3 gap-2">
        {steps.map((label, index) => {
          const done = index < step;
          const content = (
            <>
              <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium">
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
                <button type="button" onClick={() => goTo(index)} className={`h-12 w-full pt-2 pb-1 align-top text-left text-[var(--text-secondary)] hover:underline sm:flex sm:h-9 sm:items-center sm:gap-2 max-md:sm:h-11 ${buttonFocusClassName}`}>{content}</button>
              ) : <div className="h-12 pt-2 pb-1 sm:flex sm:h-9 sm:items-center max-md:sm:h-11">{content}</div>}
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
        <h2 ref={heading} tabIndex={-1} id="setup-heading" className="text-lg font-medium tracking-tight outline-none">{headings[step]}</h2>
        {step === 1 && <p className="text-[13px] text-[var(--text-muted)]">You can switch any time during the ride.</p>}
      </div>
      <div className={`flow-root ${step === 1 && !trainer ? '' : 'min-h-48 sm:min-h-46'}`}>
        {step === 0 && <RideDeviceControls {...controls} tiles />}
        {step === 1 && (
          <>
            <div role="group" aria-label="Screen" className={`mt-3 grid gap-2 ${allowVideo ? 'sm:grid-cols-3' : 'grid-cols-2'}`}>
              {screens.filter(item => allowVideo || item.id !== 'youtube').map(({ id, label, Icon }) => (
                <button key={id} type="button" aria-pressed={screen === id} className={`min-h-12 ${choice(screen === id)}`} onClick={() => onScreen(id)}>
                  <Icon aria-hidden="true" size={18} strokeWidth={1.6} />{label}
                  {screen === id && <Check aria-hidden="true" size={16} className="ml-auto" />}
                </button>
              ))}
            </div>
            {trainer && (
              <section aria-labelledby="setup-trainer" className="mt-4 border-t border-[var(--border)] pt-3">
                <h3 id="setup-trainer" className="text-lg font-medium tracking-tight">Choose your trainer mode</h3>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div role="group" aria-label="Trainer mode" className="flex flex-wrap gap-2">
                    {trainer.choices.map(({ id, label }) => (
                      <button key={id} type="button" aria-pressed={id === trainer.mode}
                        className={`${choice(id === trainer.mode)} min-h-11`} onClick={() => trainer.onChoose(id)}>
                        {id === 'erg' ? 'ERG at a set power' : label}
                      </button>
                    ))}
                  </div>
                  {trainer.stepper ?? <p className="text-[13px] text-[var(--text-muted)]">Set your effort with your gears.</p>}
                </div>
              </section>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <div role="group" aria-label="Route" className="mt-3 grid min-h-36 auto-rows-fr gap-2 sm:-mx-1 sm:max-h-43 sm:auto-rows-[minmax(4.25rem,auto)] sm:grid-cols-2 sm:overflow-y-auto sm:p-1">
              {routes.map(course => {
                const selected = course.id === courseId;
                return (
                  <button key={course.id} type="button" aria-pressed={selected} title={course.description} ref={selected ? chosen : undefined}
                    className={`group relative isolate flex min-h-12 items-center overflow-hidden rounded-lg border px-4 py-2 text-left text-sm font-medium text-white ${selected ? 'border-[var(--brand)] shadow-[inset_0_0_0_1px_var(--brand)]' : 'border-[var(--border-strong)]'} ${buttonFocusClassName}`}
                    onClick={() => onCourse(course.id)}>
                    <span className={`absolute inset-0 -z-10 ${selected ? '' : 'opacity-80 control-hover:group-hover:opacity-100'}`}>
                      <RouteScene courseId={course.id} className="absolute inset-0 size-full" />
                      <RouteProfile courseId={course.id} ground={routeGround[course.id] ?? townGround} className="absolute inset-x-0 bottom-0 h-1/2 w-full" />
                    </span>
                    <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-[#0b0f16] from-10% via-[#0b0f16]/70 via-35% to-transparent to-60%" />
                    <span className="grid">
                      {course.name}
                      <span className="data text-xs font-normal text-[#d8e1ea]">{Math.round(course.lengthM / 100) / 10} km, {Math.round(lapClimbM(course))} m climb</span>
                      <OnlineCount count={riding?.[course.id]?.count} />
                    </span>
                    {selected && <span className="ml-auto grid size-6 place-items-center rounded-full bg-[#0b0f16]/80"><Check aria-hidden="true" size={15} /></span>}
                  </button>
                );
              })}
            </div>
            {COURSES[courseId].credit && <p className="mt-2 text-xs text-[var(--text-muted)]">{COURSES[courseId].credit}</p>}
            {together}
            {online && onJoin && <JoinChoice key={courseId} riders={riding?.[courseId]?.riders ?? []} join={join} onJoin={onJoin} />}
            <RideDeviceControls {...controls} issuesOnly />
          </>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {step > 0 && (
          <button type="button" className={`${secondaryButtonClassName} mr-auto min-h-11 !px-2.5`} onClick={() => goTo(step - 1)}>
            <ArrowLeft aria-hidden="true" size={16} className="max-[375px]:hidden" />Back
          </button>
        )}
        <p role="status" className="text-sm text-[var(--text-secondary)] empty:hidden max-sm:order-first max-sm:basis-full sm:min-w-0 sm:flex-1 sm:px-2">
          {waitingForPower ? 'Start pedalling. The ride begins when your trainer sends power.' : null}
        </p>
        {waitingForPower && <button type="button" className={`${secondaryButtonClassName} min-h-11`} onClick={onStartAnyway}>Start anyway</button>}
        <button ref={next} type="button" className={`${primaryButtonClassName} min-h-11 min-w-28 aria-disabled:cursor-default aria-disabled:opacity-60 max-sm:aria-disabled:min-w-0 max-[375px]:!px-2`}
          aria-disabled={waitingForPower || undefined} onClick={mainAction}>
          {mainActionLabel()}
        </button>
      </div>
    </section>
  );
}
