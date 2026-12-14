'use client';

import { useMemo } from 'react';
import { Bike, Gauge, MonitorPlay } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';
import { COURSES, courseProfile, lapClimbM, type CourseId } from '@/lib/ride/virtual-course';
import type { EntertainmentMode } from './entertainment/types';

export type RideScreen = 'off' | EntertainmentMode;

const cardClassName = `inline-flex h-10 items-center gap-2 rounded-md border px-2.5 text-[13px] transition-colors ${buttonFocusClassName}`;
const on = 'border-[var(--brand)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--brand)]';
const off = 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--raised)] hover:text-[var(--text)]';

function StepLabel({ number, children, id }: { number: number; children: string; id: string }) {
  return (
    <p id={id} className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
      <span aria-hidden="true" className="inline-grid size-4 place-items-center rounded-full border border-[var(--border-strong)] text-[10px] tracking-normal text-[var(--text)]">{number}</span>
      {children}
    </p>
  );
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
    <svg aria-hidden="true" viewBox="0 0 200 40" preserveAspectRatio="none" className="h-4 w-11 shrink-0">
      <path d={path} fill="none" stroke={selected ? 'var(--brand)' : 'var(--text-muted)'} strokeWidth="3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The ride setup's two choices: which route the ride is ridden on, and what the screen shows. */
export function RideSetupPicker({ courseId, onCourse, screen, onScreen, allowVideo }: {
  courseId: CourseId;
  onCourse: (id: CourseId) => void;
  screen: RideScreen;
  onScreen: (screen: RideScreen) => void;
  /** Phones show the data screen or the route only. */
  allowVideo: boolean;
}) {
  const screens: Array<{ id: RideScreen; label: string; Icon: typeof Bike }> = [
    { id: 'off', label: 'Data', Icon: Gauge },
    { id: 'course', label: 'Route', Icon: Bike },
  ];
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-4">
      <div>
        <StepLabel number={1} id="ride-setup-route">Route</StepLabel>
        <div role="group" aria-labelledby="ride-setup-route" className="flex flex-wrap gap-2">
          {Object.values(COURSES).map((course) => {
            const selected = course.id === courseId;
            return (
              <button key={course.id} type="button" aria-pressed={selected} title={course.description} className={`${cardClassName} ${selected ? on : off}`} onClick={() => onCourse(course.id)}>
                <Sparkline courseId={course.id} selected={selected} />
                <span className="grid text-left leading-tight">
                  <span className="text-[var(--text)]">{course.name}</span>
                  <span className="data inline-flex flex-wrap gap-x-2 text-[11px] text-[var(--text-muted)]"><span>{course.lengthM / 1000}&nbsp;km</span><span>{Math.round(lapClimbM(course))}&nbsp;m</span></span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <StepLabel number={2} id="ride-setup-screen">Screen</StepLabel>
        <div role="group" aria-labelledby="ride-setup-screen" className="flex flex-wrap gap-2">
          {screens.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={screen === id} className={`${cardClassName} ${screen === id ? on : off}`} onClick={() => onScreen(id)}>
              <Icon aria-hidden="true" size={16} strokeWidth={1.8} />{label}
            </button>
          ))}
          {allowVideo ? (
            <button type="button" aria-pressed={screen === 'youtube'} aria-label="YouTube" title="YouTube" className={`${cardClassName} w-10 justify-center !px-0 ${screen === 'youtube' ? on : off}`} onClick={() => onScreen('youtube')}>
              <MonitorPlay aria-hidden="true" size={16} strokeWidth={1.8} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
