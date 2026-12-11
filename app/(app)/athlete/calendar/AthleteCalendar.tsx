'use client';

import { useEffect, useMemo, useRef, useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { CalendarPlus, CalendarRange, Check, ChevronLeft, ChevronRight, Ellipsis, Flag, MoveRight, Plus, Trash2, Upload } from 'lucide-react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import { ComplianceMark, complianceColors } from '@/components/tempobuilder/ComplianceMark';
import { SessionBlockBar } from '@/components/tempobuilder/SessionBlockBar';
import { SessionDeleteAction } from '@/components/SessionDeleteAction';
import { SessionRescheduleAction } from '@/components/SessionRescheduleAction';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  OverflowMenuTrigger,
} from '@/components/tempobuilder/Menu';
import { MetricPair } from '@/components/tempobuilder/MetricPair';
import { SessionRowText } from '@/components/tempobuilder/SessionRowText';
import {
  noticeBoxClassNames,
  Surface,
  sectionHeadingClassName,
  buttonFocusClassName,
  compactSecondaryButtonClassName,
  ghostButtonClassName,
  iconButtonClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  TopBar,
} from '@/components/ui';
import { withBackOrigin } from '@/lib/app-navigation';
import {
  CALENDAR_TOTALS_COOKIE,
  formatCalendarPlace,
  getCalendarHref,
  getCalendarPeriodLabel,
  getCalendarShortcut,
  parseCalendarDay,
  stepCalendarPeriod,
  type CalendarView,
} from '@/lib/calendar-navigation';
import { formatDuration } from '@/lib/format-duration';
import { formatTss } from '@/lib/session-load';
import { formatDistance } from '@/lib/format-distance';
import { requestSessionMove } from '@/lib/session-move-request';
import { getSportLabel } from '@/lib/sport';
import { complianceLabels, fromDayKey, type ComplianceState, type WeekSummary } from '@/lib/training-load';
import { WorkoutPreview } from '@/components/WorkoutPreview';

export type CalendarSession = {
  id: number;
  title: string;
  sport: string;
  timeLabel: string | null;
  durationSec: number;
  distanceMeters: number | null;
  tss: number | null;
  compliance: ComplianceState;
  canReschedule: boolean;
  canDelete: boolean;
  segments: Array<{ key: string; zone: number | null; durationSec: number; label: string; color: string }>;
  rideWork: string | null;
  /** Workouts moved in from another day and free riding around them: "+ VO2 4×4 from Sat". */
  rideCardDetail?: string | null;
  recordedZone?: number | null;
};

export type CalendarDay = {
  isoDate: string;
  label: string;
  dateLabel: string;
  isToday: boolean;
  isCurrentMonth: boolean;
  sessions: CalendarSession[];
  events: Array<{ id: number; title: string; sport: string; targetFinishSec: number | null; resultFinishSec: number | null }>;
};

export type CalendarWeek = { weekStart: string; days: CalendarDay[]; summary: WeekSummary | null };

type Feedback = { tone: 'status' | 'alert'; text: string; undo?: { token: string; title: string } } | null;

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DONE_STATES = new Set<ComplianceState>(['complete', 'partial', 'off', 'unplanned', 'duration-only']);

const formatDay = (day: string) => format(fromDayKey(day), 'EEE\u00A0d\u00A0MMM');
const dayDropId = (day: string) => `day:${day}`;
const sessionDragId = (sessionId: number) => `session:${sessionId}`;

/** The accent edge and, for finished work, a faint wash in the compliance color. */
function complianceStyle(state: ComplianceState, recordedZone?: number | null): CSSProperties {
  const color = recordedZone == null ? complianceColors[state] : `var(--color-zone-${recordedZone})`;
  return {
    boxShadow: `inset 3px 0 0 ${color}`,
    background: recordedZone != null || DONE_STATES.has(state) ? `color-mix(in srgb, ${color} 9%, var(--surface))` : undefined,
  };
}

/** Prefer the day under the pointer; keyboard drags have no pointer, so fall back to overlap. */
const detectDayCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length > 0 ? hits : rectIntersection(args);
};

const ARROW_DIRECTIONS: Record<string, [number, number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

/** Arrow keys jump the dragged session to the nearest day in that direction. */
const dayKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  const direction = ARROW_DIRECTIONS[event.code];
  const current = context.collisionRect;
  if (!direction || !current) return undefined;
  event.preventDefault();

  const centerX = current.left + current.width / 2;
  const centerY = current.top + current.height / 2;
  let best: { left: number; top: number; width: number; score: number } | null = null;
  for (const container of context.droppableContainers.getEnabled()) {
    const rect = context.droppableRects.get(container.id);
    if (!rect) continue;
    const dx = rect.left + rect.width / 2 - centerX;
    const dy = rect.top + Math.min(rect.height / 2, 40) - centerY;
    const along = dx * direction[0] + dy * direction[1];
    if (along <= 4) continue;
    const across = Math.abs(dx * direction[1]) + Math.abs(dy * direction[0]);
    const score = along + across * 3;
    if (!best || score < best.score) best = { left: rect.left, top: rect.top, width: rect.width, score };
  }
  if (!best) return undefined;
  return { x: best.left + (best.width - current.width) / 2, y: best.top + 8 };
};

export function AthleteCalendar({
  view,
  day,
  today,
  weeks,
  initialShowTotals,
  placedCount = null,
  movedSessionId = null,
  shortcutsEnabled = true,
}: {
  view: CalendarView;
  day: string;
  today: string;
  weeks: CalendarWeek[];
  initialShowTotals: boolean;
  /** Sessions just added by the placement flow, confirmed once on arrival. */
  placedCount?: number | null;
  /** A workout just moved here from another week by Move to…, confirmed once on arrival. */
  movedSessionId?: number | null;
  /** Off while an add dialog is open, so arrow keys and T never navigate away from it. */
  shortcutsEnabled?: boolean;
}) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const saving = useRef(false);
  const [pendingIds, setPendingIds] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<Feedback>(() => {
    if (placedCount) return { tone: 'status', text: `Added ${placedCount} workout${placedCount === 1 ? '' : 's'} to your Calendar.` };
    const moved = movedSessionId === null ? null : findSession(weeks, movedSessionId);
    return moved ? { tone: 'status', text: `Moved ${moved.session.title} to ${formatDay(moved.day)}.` } : null;
  });
  const [activeId, setActiveId] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ session: CalendarSession; day: CalendarDay; trigger: HTMLButtonElement } | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(() =>
    weeks.some((week) => week.days.some((entry) => entry.isoDate === day && entry.isCurrentMonth)) ? day : null,
  );
  // Switching view keeps the day you picked in Month, not the day the page opened on.
  const focusDay = selectedDay ?? day;
  const dragging = useRef(false);
  const [showTotals, setShowTotals] = useState(initialShowTotals);

  function changeShowTotals(next: boolean) {
    setShowTotals(next);
    document.cookie = `${CALENDAR_TOTALS_COOKIE}=${next ? 'show' : 'hide'}; path=/; max-age=31536000; samesite=lax`;
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      // Enter previews the workout; Space picks it up.
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
      coordinateGetter: dayKeyboardCoordinates,
    }),
  );

  const { sessionsById, dayOfSession } = useMemo(() => {
    const byId = new Map<number, CalendarSession>();
    const serverDay = new Map<number, string>();
    for (const week of weeks) {
      for (const entry of week.days) {
        for (const session of entry.sessions) {
          byId.set(session.id, session);
          serverDay.set(session.id, entry.isoDate);
        }
      }
    }
    return { sessionsById: byId, dayOfSession: serverDay };
  }, [weeks]);

  const allDays = useMemo(() => weeks.flatMap((week) => week.days), [weeks]);
  const busyIds = isRefreshing || pendingIds.length > 0 ? [...sessionsById.keys()] : [];

  // Drop the one-time `placed=` and `moved=` flags from the address so a reload doesn't repeat the confirmation.
  useEffect(() => {
    if (!placedCount && movedSessionId === null) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('placed');
    url.searchParams.delete('moved');
    window.history.replaceState(window.history.state, '', url);
  }, [placedCount, movedSessionId]);

  useEffect(() => {
    if (!shortcutsEnabled) return;
    function onKeyDown(event: KeyboardEvent) {
      if (dragging.current || preview) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const shortcut = getCalendarShortcut({
        key: event.key,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        defaultPrevented: event.defaultPrevented,
        targetTagName: target?.tagName ?? null,
        targetIsEditable: target?.isContentEditable ?? false,
      });
      if (!shortcut) return;
      event.preventDefault();
      if (shortcut.type === 'step') router.push(getCalendarHref(view, stepCalendarPeriod(view, day, shortcut.direction)));
      if (shortcut.type === 'today') router.push(getCalendarHref(view, today));
      if (shortcut.type === 'view' && shortcut.view !== view) router.push(getCalendarHref(shortcut.view, focusDay));
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router, view, day, focusDay, today, shortcutsEnabled, preview]);

  async function moveSession(sessionId: number, toDay: string) {
    const session = sessionsById.get(sessionId);
    const fromDay = dayOfSession.get(sessionId);
    if (!session?.canReschedule || !fromDay || fromDay === toDay || saving.current || isRefreshing || !parseCalendarDay(toDay)) return;

    saving.current = true;
    setPendingIds((current) => [...current, sessionId]);
    setFeedback({ tone: 'status', text: `Moving ${session.title} to ${formatDay(toDay)}…` });

    try {
      const result = await requestSessionMove(sessionId, toDay);
      if (!result.ok) throw new Error(result.error);
      setFeedback({ tone: 'status', text: `Moved ${session.title} to ${formatDay(toDay)}.` });
      if (allDays.some((entry) => entry.isoDate === toDay)) setSelectedDay(toDay);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Could not move this workout.';
      setFeedback({ tone: 'alert', text: `Could not move ${session.title}. ${reason} Reloading your Calendar.` });
    } finally {
      saving.current = false;
      startTransition(() => router.refresh());
      setPendingIds((current) => current.filter((id) => id !== sessionId));
    }
  }

  const titleFor = (id: unknown) => sessionsById.get(Number(String(id).replace('session:', '')))?.title ?? 'Workout';
  const dayFor = (id: unknown) => formatDay(String(id).replace('day:', ''));
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleFor(active.id)}. Use the arrow keys to choose a day, then press space to drop it or escape to cancel.`,
    onDragOver: ({ active, over }) => (over ? `${titleFor(active.id)} is over ${dayFor(over.id)}.` : `${titleFor(active.id)} is not over a day.`),
    onDragEnd: ({ active, over }) => (over ? `${titleFor(active.id)} dropped on ${dayFor(over.id)}.` : `${titleFor(active.id)} was not moved.`),
    onDragCancel: ({ active }) => `Moving ${titleFor(active.id)} was cancelled.`,
  };

  function handleDragStart(event: DragStartEvent) {
    dragging.current = true;
    setActiveId(Number(event.active.data.current?.sessionId));
  }

  function handleDragEnd(event: DragEndEvent) {
    dragging.current = false;
    setActiveId(null);
    const sessionId = Number(event.active.data.current?.sessionId);
    const toDay = event.over?.data.current?.day;
    if (typeof toDay === 'string') void moveSession(sessionId, toDay);
  }

  const activeSession = activeId === null ? null : sessionsById.get(activeId) ?? null;
  const selected = selectedDay ? allDays.find((entry) => entry.isoDate === selectedDay) ?? null : null;
  const periodNoun = view === 'week' ? 'week' : 'month';
  function handleSessionDeleted(title: string, undoToken: string | null) {
    setFeedback({ tone: 'status', text: `${title} removed from your Calendar.`, undo: undoToken ? { token: undoToken, title } : undefined });
    startTransition(() => router.refresh());
  }

  const [undoing, setUndoing] = useState(false);
  async function undoRemoval(undo: { token: string; title: string }) {
    setUndoing(true);
    try {
      const response = await fetch('/api/athlete/planner/sessions/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ undoToken: undo.token }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const reason = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : 'Could not restore it.';
        setFeedback({ tone: 'alert', text: `Could not put ${undo.title} back. ${reason}` });
        return;
      }
      setFeedback({ tone: 'status', text: `${undo.title} is back on your Calendar.` });
      startTransition(() => router.refresh());
    } catch {
      setFeedback({ tone: 'alert', text: `Could not put ${undo.title} back. Check your connection and try again.`, undo });
    } finally {
      setUndoing(false);
    }
  }

  /** After Move to…: stay when the day is on screen, otherwise open the week (or month) it moved to. */
  function handleMoved(session: CalendarSession, toDay: string) {
    if (allDays.some((entry) => entry.isoDate === toDay && (view === 'week' || entry.isCurrentMonth))) {
      setFeedback({ tone: 'status', text: `Moved ${session.title} to ${formatDay(toDay)}.` });
      if (view === 'month') setSelectedDay(toDay);
      startTransition(() => router.refresh());
      return;
    }
    router.push(`${getCalendarHref(view, toDay)}&moved=${session.id}`);
  }

  const addHref = (entry: string) => getCalendarHref(view, entry, { place: 'workout' });
  // Back from the workout returns to this view; in Month it reopens the day.
  const sessionHref = (sessionId: number, entry: CalendarDay) =>
    withBackOrigin(`/athlete/session/${sessionId}`, 'calendar', formatCalendarPlace({ view, day: view === 'month' && !entry.isCurrentMonth ? day : entry.isoDate }));
  const onPreview: MoveProps['onPreview'] = (session, entry, trigger) => setPreview({ session, day: entry, trigger });
  const shared = { pendingIds: busyIds, onMove: moveSession, onMoved: handleMoved, onSessionDeleted: handleSessionDeleted, addHref, onPreview, today };

  return (
    <div className="flex flex-col gap-6">
      <TopBar
        eyebrow={getCalendarPeriodLabel(view, day)}
        title="Calendar"
        actions={
          <>
            <nav aria-label={`${view === 'week' ? 'Week' : 'Month'} navigation`} className="flex items-center gap-2">
              <Link href={getCalendarHref(view, stepCalendarPeriod(view, day, -1))} aria-label={`Previous ${periodNoun}`} aria-keyshortcuts="ArrowLeft" className={iconButtonClassName}>
                <ChevronLeft aria-hidden="true" size={18} strokeWidth={1.8} />
              </Link>
              <Link href={getCalendarHref(view, today)} aria-keyshortcuts="T" className={`${secondaryButtonClassName} max-md:min-h-11`}>
                Today
              </Link>
              <Link href={getCalendarHref(view, stepCalendarPeriod(view, day, 1))} aria-label={`Next ${periodNoun}`} aria-keyshortcuts="ArrowRight" className={iconButtonClassName}>
                <ChevronRight aria-hidden="true" size={18} strokeWidth={1.8} />
              </Link>
            </nav>
            <div className="flex items-center gap-2">
              <Link href={addHref(selectedDay ?? day)} scroll={false} className={`${primaryButtonClassName} max-md:min-h-11 max-sm:px-3`}>
                <Plus aria-hidden="true" size={16} strokeWidth={2} />
                Add workout
              </Link>
              <Link href={getCalendarHref(view, selectedDay ?? day, { place: 'template' })} scroll={false} aria-label="Add training plan" className={`${secondaryButtonClassName} max-md:min-h-11 max-sm:px-3`}>
                <CalendarRange aria-hidden="true" size={16} strokeWidth={1.8} />
                <span aria-hidden="true" className="max-sm:hidden">Add training plan</span>
                <span aria-hidden="true" className="sm:hidden">Add plan</span>
              </Link>
              <CalendarMoreMenu view={view} day={focusDay} showTotals={showTotals} onShowTotalsChange={changeShowTotals} />
            </div>
          </>
        }
      />

      <p className="sr-only">
        Shortcuts: left and right arrows change the {periodNoun}, T jumps to today, W and M switch view. Focus a planned workout and press space to move it.
      </p>

      <div role="status" className="empty:hidden">
        {feedback?.tone === 'status' ? <FeedbackNotice feedback={feedback} tone="info" undoing={undoing} onUndo={undoRemoval} /> : null}
      </div>
      <div role="alert" className="empty:hidden">
        {feedback?.tone === 'alert' ? <FeedbackNotice feedback={feedback} tone="danger" undoing={undoing} onUndo={undoRemoval} /> : null}
      </div>

      <DndContext
        // A fixed id keeps dnd-kit's describedby ids equal on server and client.
        id="athlete-calendar"
        sensors={sensors}
        collisionDetection={detectDayCollision}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable: 'To move a workout, press space, use the arrow keys to choose a day, and press space again to drop it. Press escape to cancel. Press enter to preview it.',
          },
        }}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => {
          dragging.current = false;
          setActiveId(null);
        }}
      >
        {view === 'week' ? (
          <WeekBoard week={weeks[0]} showTotals={showTotals} {...shared} />
        ) : (
          <MonthBoard weeks={weeks} showTotals={showTotals} selectedDay={selectedDay} onSelectDay={setSelectedDay} pendingIds={busyIds} onPreview={onPreview} />
        )}
        <DragOverlay dropAnimation={null}>
          {activeSession ? (
            <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--raised)] px-3 py-2 text-[13px] font-medium text-[var(--text)] shadow-[var(--shadow-raised)]" style={complianceStyle(activeSession.compliance)}>
              {activeSession.title}
            </div>
          ) : null}
        </DragOverlay>
        {view === 'month' && selected ? <DayDetail day={selected} onClose={() => setSelectedDay(null)} {...shared} /> : null}
      </DndContext>
      {preview && shortcutsEnabled ? (
        <WorkoutPreview
          key={preview.session.id}
          session={preview.session}
          day={preview.day.isoDate}
          href={sessionHref(preview.session.id, preview.day)}
          trigger={preview.trigger}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </div>
  );
}

type MoveProps = {
  pendingIds: number[];
  onMove: (sessionId: number, toDay: string) => Promise<void>;
  onMoved: (session: CalendarSession, toDay: string) => void;
  onSessionDeleted: (title: string, undoToken: string | null) => void;
  addHref: (day: string) => string;
  onPreview: (session: CalendarSession, day: CalendarDay, trigger: HTMLButtonElement) => void;
  today: string;
};

function findSession(weeks: CalendarWeek[], sessionId: number) {
  for (const week of weeks) {
    for (const entry of week.days) {
      const session = entry.sessions.find((candidate) => candidate.id === sessionId);
      if (session) return { session, day: entry.isoDate };
    }
  }
  return null;
}

/** The Calendar's one confirmation line; a removal adds Undo. */
function FeedbackNotice({ feedback, tone, undoing, onUndo }: {
  feedback: NonNullable<Feedback>;
  tone: 'info' | 'danger';
  undoing: boolean;
  onUndo: (undo: { token: string; title: string }) => void;
}) {
  const { undo } = feedback;
  return (
    <div className={`${noticeBoxClassNames[tone]} flex flex-wrap items-center justify-between gap-x-3 gap-y-2`}>
      <p>{feedback.text}</p>
      {undo ? (
        <button type="button" disabled={undoing} onClick={() => onUndo(undo)} className={`${compactSecondaryButtonClassName} min-h-11 sm:min-h-8`}>
          {undoing ? 'Restoring…' : 'Undo'}
        </button>
      ) : null}
    </div>
  );
}

/** Secondary calendar controls: view, display settings and less frequent jobs. */
function CalendarMoreMenu({ view, day, showTotals, onShowTotalsChange }: {
  view: CalendarView;
  day: string;
  showTotals: boolean;
  onShowTotalsChange: (next: boolean) => void;
}) {
  const router = useRouter();
  return (
    <Menu>
      <MenuTrigger aria-label="More calendar options" className={iconButtonClassName}>
        <Ellipsis aria-hidden="true" size={18} strokeWidth={1.8} />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuRadioGroup
          value={view}
          onValueChange={(next) => {
            if (next !== view) router.push(getCalendarHref(next === 'month' ? 'month' : 'week', day));
          }}
        >
          <MenuGroupLabel>View</MenuGroupLabel>
          <MenuRadioItem value="week" closeOnSelect>
            <MenuItemIndicator><Check aria-hidden="true" size={16} /></MenuItemIndicator>
            Week<span className="data ml-auto text-xs text-[var(--text-muted)]">W</span>
          </MenuRadioItem>
          <MenuRadioItem value="month" closeOnSelect>
            <MenuItemIndicator><Check aria-hidden="true" size={16} /></MenuItemIndicator>
            Month<span className="data ml-auto text-xs text-[var(--text-muted)]">M</span>
          </MenuRadioItem>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuCheckboxItem value="totals" checked={showTotals} onCheckedChange={onShowTotalsChange}>
          <MenuItemIndicator><Check aria-hidden="true" size={16} /></MenuItemIndicator>
          Show load totals
        </MenuCheckboxItem>
        <MenuSeparator />
        <MenuGroup>
          <MenuItem render={<Link href="/athlete/events" />}>
            <Flag aria-hidden="true" size={16} strokeWidth={1.8} />
            Events
          </MenuItem>
          <MenuItem render={<Link href="/athlete/import" />}>
            <Upload aria-hidden="true" size={16} strokeWidth={1.8} />
            Import an activity
          </MenuItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}

function WeekBoard({ week, showTotals, ...moveProps }: { week: CalendarWeek; showTotals: boolean } & MoveProps) {
  return (
    <section aria-label="Week" className={`grid gap-3 ${showTotals ? 'xl:grid-cols-[repeat(7,minmax(0,1fr))_13rem]' : 'xl:grid-cols-7'}`}>
      {showTotals ? <WeekSummaryPanel summary={week.summary} className="xl:order-last" /> : null}
      {week.days.map((entry) => (
        <DayColumn key={entry.isoDate} day={entry} {...moveProps} />
      ))}
    </section>
  );
}

function DayColumn({ day, addHref, ...moveProps }: { day: CalendarDay } & MoveProps) {
  const { setNodeRef, isOver } = useDroppable({ id: dayDropId(day.isoDate), data: { day: day.isoDate } });
  const headingId = `calendar-day-${day.isoDate}`;

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={`flex min-w-0 flex-col gap-2 rounded-xl border p-2.5 transition-colors xl:min-h-[18rem] ${
        isOver
          ? 'border-[var(--brand)] bg-[var(--brand-tint)]'
          : day.isToday
            ? 'border-[var(--status-planned-border)] bg-[var(--surface)]'
            : 'border-[var(--border)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="flex items-baseline gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">{day.label}</span>
          <span className={`data text-lg font-medium ${day.isToday ? 'text-[var(--brand)]' : 'text-[var(--text)]'}`}>{day.dateLabel}</span>
          {day.isToday ? <span className="text-xs font-medium text-[var(--brand)]">Today</span> : null}
        </h2>
        {day.sessions.length > 0 ? (
          <Link
            href={addHref(day.isoDate)}
            scroll={false}
            aria-label={`Add a workout on ${formatDay(day.isoDate)}`}
            className={`inline-flex size-11 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--raised)] hover:text-[var(--text)] xl:size-8 ${buttonFocusClassName}`}
          >
            <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
          </Link>
        ) : null}
      </div>

      {day.sessions.map((session) => (
        <SessionCard key={session.id} session={session} day={day} pending={moveProps.pendingIds.includes(session.id)} {...moveProps} />
      ))}

      {day.events.map((event) => <EventCalendarLink key={event.id} event={event} />)}

      {day.sessions.length === 0 && day.events.length === 0 ? (
        <Link
          href={addHref(day.isoDate)}
          scroll={false}
          aria-label={`Add a workout on ${formatDay(day.isoDate)}`}
          className={`group flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] px-2 text-[13px] text-[var(--text-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] ${buttonFocusClassName}`}
        >
          <CalendarPlus aria-hidden="true" size={15} strokeWidth={1.8} />
          Add
        </Link>
      ) : null}
    </section>
  );
}

function useSessionDrag(session: CalendarSession, pending: boolean, draggable = true) {
  const enabled = draggable && session.canReschedule;
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
    // The month detail panel repeats sessions from the grid, so it registers under its own id.
    id: draggable ? sessionDragId(session.id) : `detail:${session.id}`,
    data: { sessionId: session.id },
    disabled: !enabled || pending,
  });
  // Keep the preview button’s semantics and borrow only the drag description.
  const dragProps = enabled
    ? { ...listeners, 'aria-describedby': attributes['aria-describedby'] }
    : {};
  return { setNodeRef, setActivatorNodeRef, dragProps, isDragging };
}

function sessionLabel(session: CalendarSession, day: string) {
  return [session.title, formatDay(day), session.timeLabel, getSportLabel(session.sport), formatDuration(session.durationSec), session.rideWork, session.rideCardDetail, session.distanceMeters === null ? null : formatDistance(session.distanceMeters), formatTss(session.tss), session.recordedZone == null ? complianceLabels[session.compliance] : 'Recorded'].filter(Boolean).join(', ');
}

function SessionCard({
  session,
  day,
  pending,
  onMoved,
  onSessionDeleted,
  onPreview,
  today,
  draggable = true,
}: {
  session: CalendarSession;
  day: CalendarDay;
  pending: boolean;
  draggable?: boolean;
} & Pick<MoveProps, 'onMoved' | 'onSessionDeleted' | 'onPreview' | 'today'>) {
  const { setNodeRef, setActivatorNodeRef, dragProps, isDragging } = useSessionDrag(session, pending, draggable);
  const [moving, setMoving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const hasActions = session.canReschedule || session.canDelete;

  return (
    <div ref={setNodeRef} className={`relative min-w-0 ${isDragging ? 'opacity-40' : ''}`}>
      <button
        type="button"
        ref={setActivatorNodeRef}
        onClick={(event) => onPreview(session, day, event.currentTarget)}
        aria-haspopup="dialog"
        aria-label={`Preview ${sessionLabel(session, day.isoDate)}`}
        className={`block w-full space-y-2 text-left rounded-lg border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-3.5 pr-3 transition-colors hover:border-[var(--border-strong)] ${
          draggable && session.canReschedule ? 'active:cursor-grabbing' : ''
        } ${pending ? 'opacity-70' : ''} ${buttonFocusClassName}`}
        style={complianceStyle(session.compliance, session.recordedZone)}
        {...dragProps}
      >
        <SessionRowText
          title={session.title}
          titleClassName={hasActions ? 'mr-6 max-xl:mr-9 max-md:mr-10' : undefined}
          meta={<>
            <span className="block">{[session.timeLabel, getSportLabel(session.sport)].filter(Boolean).join('\u00A0– ')}</span>
            <span className="block">{[formatDuration(session.durationSec), session.distanceMeters === null ? null : formatDistance(session.distanceMeters), formatTss(session.tss)].filter(Boolean).join('\u00A0– ')}</span>
            {session.rideWork ? <span className="block">{session.rideWork}</span> : null}
            {session.rideCardDetail?.split(' · ').map((part) => <span key={part} className="block">{part}</span>)}
          </>}
        />
        <ComplianceMark state={session.compliance} recordedZone={session.recordedZone} showLabel />
        <SessionBlockBar segments={session.segments} size="compact" />
      </button>
      {hasActions ? (
        <Menu>
          <OverflowMenuTrigger
            disabled={pending}
            aria-label={`Actions for ${session.title}`} compact className="absolute right-1 top-1 max-xl:size-10" />
          <MenuContent align="end">
            {session.canReschedule ? (
              <MenuItem onSelect={() => setMoving(true)}>
                <MoveRight aria-hidden="true" size={16} strokeWidth={1.8} />
                Move to…
              </MenuItem>
            ) : null}
            {session.canDelete ? (
              <>
                {session.canReschedule ? <MenuSeparator /> : null}
                <MenuItem destructive onSelect={() => setRemoving(true)}>
                  <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
                  Remove…
                </MenuItem>
              </>
            ) : null}
          </MenuContent>
        </Menu>
      ) : null}
      {session.canReschedule ? (
        <SessionRescheduleAction
          sessionId={session.id}
          title={session.title}
          currentDay={day.isoDate}
          today={today}
          open={moving}
          onOpenChange={setMoving}
          onMoved={(toDay) => onMoved(session, toDay)}
        />
      ) : null}
      {session.canDelete ? (
        <SessionDeleteAction sessionId={session.id} title={session.title} onDeleted={onSessionDeleted} open={removing} onOpenChange={setRemoving} />
      ) : null}
    </div>
  );
}

function WeekSummaryPanel({ summary, className = '', compact = false }: { summary: CalendarWeek['summary']; className?: string; compact?: boolean }) {
  const planned = summary?.planned ?? { durationSec: 0, tss: 0, sessions: 0 };
  const completed = summary?.completed ?? { durationSec: 0, tss: 0, sessions: 0, unknownLoadSessions: 0 };
  const pct = summary?.completionPct ?? null;
  const extra = summary?.extra ?? { durationSec: 0, tss: 0, sessions: 0 };
  const missed = summary?.missed ?? 0;
  const barWidth = pct === null ? 0 : Math.min(100, pct);

  return (
    <aside aria-label="Week summary" className={`tile min-w-0 rounded-xl ${compact ? 'p-2.5' : 'p-3.5'} ${className}`}>
      <div className={compact ? 'flex flex-wrap items-center gap-x-4 gap-y-1.5' : 'space-y-3'}>
        <dl className={compact ? 'contents' : 'grid grid-cols-2 gap-3 xl:grid-cols-1'}>
          <MetricPair inline={compact} label="Duration" value={
            <>
              {formatDuration(completed.durationSec - extra.durationSec)}
              <span className="text-[var(--text-muted)]"> / {formatDuration(planned.durationSec)}</span>
            </>
          } />
          <MetricPair inline={compact} label="TSS" value={
            <>
              {completed.unknownLoadSessions ? '—' : Math.round(completed.tss - extra.tss)}
              <span className="text-[var(--text-muted)]"> / {Math.round(planned.tss)}</span>
            </>
          } />
        </dl>
        {completed.unknownLoadSessions > 0 ? <p className="text-xs text-[var(--text-muted)]">No TSS for {completed.unknownLoadSessions} activities</p> : null}
        <div className={compact ? 'flex min-w-[8rem] flex-1 items-center gap-2' : 'space-y-1.5'}>
          <div aria-hidden="true" className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--raised)]">
            <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${barWidth}%` }} />
          </div>
          <p className="data flex flex-wrap gap-x-3 text-xs text-[var(--text-secondary)]">
            <span>{pct === null ? 'Nothing planned' : `${pct}% of planned time done`}</span>
            {extra.sessions > 0 ? <span>plus {formatDuration(extra.durationSec)} unplanned</span> : null}
            {missed > 0 ? <span className="inline-flex items-center gap-1"><ComplianceMark state="missed" /> {missed} missed</span> : null}
          </p>
        </div>
      </div>
    </aside>
  );
}

function MonthBoard({
  weeks,
  showTotals,
  selectedDay,
  onSelectDay,
  pendingIds,
  onPreview,
}: {
  weeks: CalendarWeek[];
  showTotals: boolean;
  pendingIds: number[];
  selectedDay: string | null;
  onSelectDay: (day: string) => void;
  onPreview: MoveProps['onPreview'];
}) {
  return (
    <section aria-label="Month" className="min-w-0 space-y-2">
      <div aria-hidden="true" className={`grid grid-cols-7 gap-1 sm:gap-1.5 ${showTotals ? 'xl:grid-cols-[repeat(7,minmax(0,1fr))_12rem]' : ''}`}>
        {WEEKDAY_LABELS.map((label) => (
          <p key={label} className="px-1 text-xs font-medium text-[var(--text-muted)]">{label}</p>
        ))}
        {showTotals ? <p className="hidden px-1 text-xs font-medium text-[var(--text-muted)] xl:block">Week</p> : null}
      </div>
      {weeks.map((week) => (
        <div key={week.weekStart} className={`grid grid-cols-7 gap-1 sm:gap-1.5 ${showTotals ? 'xl:grid-cols-[repeat(7,minmax(0,1fr))_12rem]' : ''}`}>
          {week.days.map((entry) => (
            <MonthCell key={entry.isoDate} day={entry} selected={entry.isoDate === selectedDay} onSelect={onSelectDay} pendingIds={pendingIds} onPreview={onPreview} />
          ))}
          {showTotals ? <WeekSummaryPanel summary={week.summary} compact className="col-span-7 xl:col-span-1" /> : null}
        </div>
      ))}
    </section>
  );
}

function MonthCell({ day, selected, onSelect, pendingIds, onPreview }: { day: CalendarDay; selected: boolean; onSelect: (day: string) => void; pendingIds: number[]; onPreview: MoveProps['onPreview'] }) {
  const { setNodeRef, isOver } = useDroppable({ id: dayDropId(day.isoDate), data: { day: day.isoDate } });
  const count = day.sessions.length;

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[4.5rem] min-w-0 flex-col gap-1 rounded-lg border transition-colors sm:min-h-[7.5rem] sm:p-1.5 ${
        isOver
          ? 'border-[var(--brand)] bg-[var(--brand-tint)]'
          : selected
            ? 'border-[var(--border-strong)] bg-[var(--raised)]'
            : day.isToday
              ? 'border-[var(--status-planned-border)]'
              : 'border-[var(--border)]'
      } ${day.isCurrentMonth ? '' : 'opacity-55'}`}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${formatDay(day.isoDate)}${day.isToday ? ', today' : ''}, ${count} ${count === 1 ? 'workout' : 'workouts'}${day.events.length ? `, ${day.events.length} ${day.events.length === 1 ? 'event' : 'events'}: ${day.events.map((event) => event.title).join(', ')}` : ''}`}
        onClick={() => onSelect(day.isoDate)}
        className={`flex min-h-11 w-full items-start justify-between rounded-md px-1 pt-0.5 text-left transition-colors hover:bg-[var(--raised)] sm:min-h-7 ${buttonFocusClassName}`}
      >
        <span
          className={`data inline-flex min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-medium ${
            day.isToday ? 'bg-[var(--brand)] text-[var(--signal-ink)]' : day.isCurrentMonth ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'
          }`}
        >
          {day.dateLabel}
        </span>
        {/* Small screens get a dot per session; chips need room. */}
        <span aria-hidden="true" className="flex flex-wrap justify-end gap-0.5 pt-1 sm:hidden">
          {day.sessions.slice(0, 3).map((session) => (
            <span key={session.id} className="size-1.5 rounded-full" style={{ background: complianceColors[session.compliance] }} />
          ))}
          {day.events.length ? <span className="ml-0.5 size-2 rounded-sm border border-[var(--brand)] bg-[var(--brand-tint)]" /> : null}
        </span>
      </button>
      <div className="hidden min-w-0 flex-col gap-1 sm:flex">
        {day.events.map((event) => <EventCalendarLink key={event.id} event={event} compact />)}
        {day.sessions.map((session) => (
          <MonthChip key={session.id} session={session} day={day} pending={pendingIds.includes(session.id)} onPreview={onPreview} />
        ))}
      </div>
    </div>
  );
}

function EventCalendarLink({ event, compact = false }: { event: CalendarDay['events'][number]; compact?: boolean }) {
  return <Link href={`/athlete/events#event-${event.id}`} aria-label={`Event: ${event.title}${event.targetFinishSec ? `, goal ${formatDuration(event.targetFinishSec)}` : ''}${event.resultFinishSec ? `, result ${formatDuration(event.resultFinishSec)}` : ''}`} className={`flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-tint)] px-2.5 text-sm text-[var(--text)] hover:border-[var(--brand)] ${buttonFocusClassName} ${compact ? 'min-h-8 text-xs' : ''}`}>
    <span aria-hidden="true" className="size-2 shrink-0 rounded-sm bg-[var(--brand)]" />
    <span className="min-w-0 flex-1 truncate">{event.title}</span><span className="shrink-0 text-[var(--brand)]">Event</span>
  </Link>;
}

function MonthChip({ session, day, pending, onPreview }: { session: CalendarSession; day: CalendarDay; pending: boolean; onPreview: MoveProps['onPreview'] }) {
  const { setNodeRef, setActivatorNodeRef, dragProps, isDragging } = useSessionDrag(session, pending);

  return (
    <div ref={setNodeRef} className={isDragging ? 'opacity-40' : undefined}>
      <button
        type="button"
        ref={setActivatorNodeRef}
        onClick={(event) => onPreview(session, day, event.currentTarget)}
        aria-haspopup="dialog"
        aria-label={`Preview ${sessionLabel(session, day.isoDate)}`}
        className={`flex min-h-8 w-full min-w-0 items-center gap-1.5 text-left rounded-md border border-[var(--border)] bg-[var(--surface)] py-1 pl-2 pr-1.5 text-xs transition-colors hover:border-[var(--border-strong)] ${
          session.canReschedule ? 'active:cursor-grabbing' : ''
        } ${buttonFocusClassName}`}
        style={complianceStyle(session.compliance, session.recordedZone)}
        {...dragProps}
      >
        <span className="min-w-0 flex-1 truncate text-[var(--text)]">{session.title}</span>
        <span className="data hidden max-w-[45%] shrink-0 truncate text-[var(--text-muted)] lg:inline">{session.rideWork ?? [formatDuration(session.durationSec), session.distanceMeters === null ? null : formatDistance(session.distanceMeters)].filter(Boolean).join('\u00A0– ')}</span>
        <ComplianceMark state={session.compliance} recordedZone={session.recordedZone} />
      </button>
    </div>
  );
}

function DayDetail({ day, onClose, addHref, ...moveProps }: { day: CalendarDay; onClose: () => void } & MoveProps) {
  return (
    <Surface aria-labelledby="calendar-day-detail" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="calendar-day-detail" className={sectionHeadingClassName}>{format(fromDayKey(day.isoDate), 'EEEE\u00A0d\u00A0MMMM')}</h2>
        <div className="flex gap-2">
          <Link href={addHref(day.isoDate)} scroll={false} className={`${compactSecondaryButtonClassName} min-h-11 sm:min-h-8`}>
            <CalendarPlus aria-hidden="true" size={14} strokeWidth={1.8} />
            Add workout
          </Link>
          <button type="button" onClick={onClose} className={`${ghostButtonClassName('compact')} min-h-11 sm:min-h-8`}>
            Close
          </button>
        </div>
      </div>
      {day.events.length > 0 ? <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{day.events.map((event) => <EventCalendarLink key={event.id} event={event} />)}</div> : null}
      {day.sessions.length > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {day.sessions.map((session) => (
            <SessionCard key={session.id} session={session} day={day} pending={moveProps.pendingIds.includes(session.id)} {...moveProps} draggable={false} />
          ))}
        </div>
      ) : day.events.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">Nothing planned. Rest, or add a workout for this day.</p>
      ) : null}
    </Surface>
  );
}
