import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { format, getISOWeek } from 'date-fns';
import { ArrowRight, Bike, CalendarPlus, Play } from 'lucide-react';
import { SessionBlockBar } from '@/components/tempobuilder/SessionBlockBar';
import { SessionRow } from '@/components/tempobuilder/SessionRow';
import { canStartWorkout } from '@/lib/workout-start';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { HomeMotion } from '@/components/HomeMotion';
import { RecentHomeActivity } from '@/components/RecentHomeActivity';
import { HomeWeekDays } from '@/components/HomeWeekDays';
import {
  Badge,
  Surface,
  ghostButtonClassName,
  PageShell,
  primaryButtonClassName, secondaryButtonClassName,
  sectionHeadingClassName,
  TopBar,
} from '@/components/ui';
import { getCurrentUser } from '@/lib/auth-session';
import { accountService } from '@/lib/account-service';
import { HomeTrainingSetup } from '@/components/HomeTrainingSetup';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { parsePrefsJson } from '@/lib/overview-preferences';
import { parseTrainingSports } from '@/lib/training-setup';
import { athleteService } from '@/lib/athlete-service';
import { getCalendarHref } from '@/lib/calendar-navigation';
import { ONBOARDING_PATH } from '@/lib/onboarding';
import { formatDuration } from '@/lib/format-duration';
import { getSportLabel } from '@/lib/sport';
import { trainingLoadService } from '@/lib/training-load-service';
import { addDayKeys, fromDayKey } from '@/lib/training-load';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { hourInZone, todayInZone } from '@/lib/user-time';

export const metadata: Metadata = { title: 'Home' };

function greetingFor(hour: number) {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function restStateFor(doneToday: Array<{ title: string }>, skippedToday: Array<{ title: string }>) {
  if (doneToday.length > 0) {
    return {
      title: 'Done for today',
      description: `${doneToday.map((session) => session.title).join(', ')} done.`,
    };
  }
  if (skippedToday.length > 0) {
    return {
      title: 'Skipped today',
      description: `${skippedToday.map((session) => session.title).join(', ')} skipped. To put it back in your plan, open it and choose Plan again.`,
    };
  }
  return {
    title: 'Rest day',
    description: 'Nothing is planned today. Recovery is training too.',
  };
}

export default async function AthletePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const timeZone = await getRequestTimeZone();
  const [dashboard, load, account] = await Promise.all([
    athleteService.loadHomeDashboard(user.id, { timeZone }),
    trainingLoadService.loadOverview(user.id, { now: fromDayKey(todayInZone(timeZone)), timeZone }),
    accountService.getAccount(user.id),
  ]);
  if (!dashboard || !account) redirect('/login');
  if (dashboard.needsOnboarding) redirect(ONBOARDING_PATH);

  const today = fromDayKey(dashboard.todayKey);
  const firstName = dashboard.athlete.name.split(' ')[0] || dashboard.athlete.name;
  const nextAction = dashboard.todaySessions.find((session) => session.status !== 'completed' && session.status !== 'skipped') ?? null;
  const canStartToday = nextAction !== null && canStartWorkout(nextAction);
  const doneToday = dashboard.todaySessions.filter((session) => session.status === 'completed');
  const skippedToday = dashboard.todaySessions.filter((session) => session.status === 'skipped');
  const restState = restStateFor(doneToday, skippedToday);
  // "Free ride done · Threshold 2×10 still planned": what is done is not the workout shown below it.
  const todayStatus = doneToday.length > 0
    ? [doneToday.length === 1 ? `${doneToday[0].title} done` : `${doneToday.length} done today`, nextAction ? `${nextAction.title} still planned` : null].filter(Boolean).join(' · ')
    : null;
  // Add workout dialogs opened from Home come back here on Cancel.
  const addWorkoutHref = (day: string) => getCalendarHref('week', day, { place: 'workout', back: '/athlete' });
  // Done for today, so the next workout most likely goes on tomorrow.
  const planDay = doneToday.length > 0 ? addDayKeys(dashboard.todayKey, 1) : dashboard.todayKey;
  const upcoming = dashboard.nextDays.flatMap((day) => day.sessions.map((session) => ({ day, session }))).slice(0, 3);
  const thisWeek = load.weeks.find((week) => week.weekStart === dashboard.weekDays[0]?.isoDate);
  // Done time is all training done this week, as in Weekly volume; the unplanned part of it is named on its own.
  const weekSummary: Array<{ key: 'done' | 'extra' | 'missed'; text: string }> = [];
  if (thisWeek && thisWeek.planned.durationSec > 0) {
    weekSummary.push({ key: 'done', text: `${formatDuration(thisWeek.completed.durationSec)} of ${formatDuration(thisWeek.planned.durationSec)} done` });
  }
  if (thisWeek && thisWeek.extra.sessions > 0) weekSummary.push({ key: 'extra', text: `incl. ${formatDuration(thisWeek.extra.durationSec)} unplanned` });
  if (thisWeek && thisWeek.missed > 0) weekSummary.push({ key: 'missed', text: `${thisWeek.missed} missed` });
  return (
    <PageShell size="wall" className="home-overview">
      <HomeMotion />
      <TopBar
        eyebrow={`${format(today, 'EEEE\u00A0d\u00A0MMMM')}\u00A0– Week\u00A0${getISOWeek(today)}`}
        title={`${greetingFor(hourInZone(timeZone))}, ${firstName}`}
        actions={
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <Link href={`${FREE_RIDE_PATH}?from=home`} className={`${secondaryButtonClassName} max-sm:flex-1 max-md:min-h-11`}>
              <Bike aria-hidden="true" size={16} strokeWidth={1.8} />
              Free ride
            </Link>
            <Link href="/athlete/workouts" className={`${primaryButtonClassName} home-primary max-sm:flex-1 max-md:min-h-11`}>
              <Play aria-hidden="true" size={15} strokeWidth={1.8} fill="currentColor" />
              Start workout
            </Link>
          </div>
        }
      />
      <div data-home-enter className={`grid gap-4 ${upcoming.length > 0 ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
        <Surface aria-labelledby="today-heading" className="home-spotlight flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="today-heading" className={sectionHeadingClassName}>Today</h2>
            {todayStatus ? (
              <span className="min-w-0 text-right text-xs text-[var(--text-muted)] [overflow-wrap:anywhere]">
                {todayStatus}
              </span>
            ) : null}
          </div>

          {nextAction ? (
            <>
              <div className="min-w-0">
                <p className="data text-[13px] text-[var(--text-muted)]">
                  {[nextAction.timeLabel, getSportLabel(nextAction.sport)].filter(Boolean).join('\u00A0– ')}
                </p>
                <p className="mt-0.5 text-xl font-medium tracking-[-0.02em] text-[var(--text)] [overflow-wrap:anywhere]">{nextAction.title}</p>
                <p className="data mt-1 text-sm text-[var(--text-secondary)]">
                  <span className="text-[var(--text)]">{formatDuration(nextAction.durationSec)}</span>
                  {' – '}
                  <span className="text-[var(--text)]">{nextAction.tss}</span> TSS
                  {nextAction.targetLabel ? `\u00A0– ${nextAction.targetLabel}` : ''}
                </p>
              </div>
              <SessionBlockBar segments={nextAction.segments} size="compact" />
              <div className={`mt-auto flex flex-wrap pt-1 ${canStartToday ? '-ml-2.5 gap-1' : 'gap-2'}`}>
                <WorkoutStartChooser
                  workout={{ title: nextAction.title, sport: nextAction.sport, status: nextAction.status, durationSec: nextAction.durationSec, hasSteps: nextAction.hasSteps }}
                  source={{ kind: 'session', id: nextAction.id, from: 'home' }}
                  triggerClassName={`${ghostButtonClassName('default')} max-md:min-h-11`}
                  triggerAriaLabel={`Start workout: ${nextAction.title}`}
                />
                <Link href={`/athlete/session/${nextAction.id}?from=home`} className={`${canStartToday ? ghostButtonClassName('default') : secondaryButtonClassName} max-md:min-h-11`}>
                  Details
                </Link>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="text-xl font-medium tracking-[-0.02em] text-[var(--text)]">
                  {restState.title}
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {restState.description}
                </p>
              </div>
              {doneToday[0] ? (
                <SessionRow session={doneToday[0]} href={`/athlete/session/${doneToday[0].id}?from=home`} actionLabel="Review" variant="compact" />
              ) : skippedToday[0] ? (
                <SessionRow session={skippedToday[0]} href={`/athlete/session/${skippedToday[0].id}?from=home`} actionLabel="Details" variant="compact" />
              ) : null}
              <div className="mt-auto flex flex-wrap gap-2 pt-1">
                <Link href={addWorkoutHref(planDay)} className={`${secondaryButtonClassName} max-md:min-h-11`}>
                  <CalendarPlus aria-hidden="true" size={15} strokeWidth={1.8} />
                  Plan a workout
                </Link>
              </div>
            </>
          )}
        </Surface>

        {upcoming.length > 0 ? (
          <Surface aria-labelledby="coming-up-heading" className="home-spotlight min-w-0">
            <h2 id="coming-up-heading" className={sectionHeadingClassName}>Coming up</h2>
            <ul className="mt-2 space-y-0.5">
              {upcoming.map(({ day, session }) => (
                <li key={session.id}>
                  <Link
                    href={`/athlete/session/${session.id}?from=home`}
                    className="group -mx-2 flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm transition-colors hover:bg-[var(--raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] max-md:min-h-11"
                  >
                    <span className="data w-16 shrink-0 text-[var(--text-muted)]">{day.label} {day.dateLabel}</span>
                    <span className="min-w-0 flex-1 py-1.5 text-[var(--text)] [overflow-wrap:anywhere]">{session.title}</span>
                    {session.status === 'skipped' ? <Badge>Skipped</Badge> : null}
                    <span className="home-profile-preview hidden w-16 shrink-0 xl:block">
                      <SessionBlockBar segments={session.segments} size="compact" />
                    </span>
                    <span className="data shrink-0 text-[var(--text-muted)]">{formatDuration(session.durationSec)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Surface>
        ) : null}
      </div>

      <HomeTrainingSetup
        profile={account.performanceProfile}
        sports={parseTrainingSports(parsePrefsJson(account.prefsJson).trainingSports)}
        workoutSport={nextAction?.sport}
      />
      <UnsavedRidesNotice userId={user.id} />

      {dashboard.nextEvent ? (
        <Surface aria-labelledby="next-event-heading" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--brand)]">{dashboard.nextEvent.daysUntil === 0 ? 'Today' : dashboard.nextEvent.daysUntil === 1 ? 'Tomorrow' : `In ${dashboard.nextEvent.daysUntil} days`}&nbsp;– {format(new Date(`${dashboard.nextEvent.eventDate}T12:00:00`), 'EEE\u00A0d\u00A0MMM\u00A0yyyy')}</p>
            <h2 id="next-event-heading" className={`mt-0.5 wrap-anywhere ${sectionHeadingClassName}`}>
              {dashboard.nextEvent.title}
              <span className="ml-2 text-sm font-normal text-[var(--text-muted)]">{getSportLabel(dashboard.nextEvent.sport)}{dashboard.nextEvent.targetFinishSec ? ` – Goal ${formatDuration(dashboard.nextEvent.targetFinishSec)}` : ''}</span>
            </h2>
          </div>
          <Link href="/athlete/events" className={`${ghostButtonClassName('compact')} shrink-0 max-md:min-h-11`}>Manage events</Link>
        </Surface>
      ) : null}

      <section data-home-enter aria-labelledby="week-heading" className="space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="week-heading" className={sectionHeadingClassName}>This week</h2>
            {weekSummary.length > 0 ? (
              <p className="data mt-0.5 flex flex-wrap gap-x-4 text-[13px] text-[var(--text-muted)]">
                {weekSummary.map((part) => (
                  <span key={part.key} className={part.key === 'missed' ? 'font-medium text-[var(--status-missed)]' : undefined}>{part.text}</span>
                ))}
              </p>
            ) : null}
          </div>
          <Link href="/athlete/calendar" className={`${ghostButtonClassName('compact')} max-md:min-h-11`}>
            Calendar
            <ArrowRight aria-hidden="true" size={14} strokeWidth={1.8} />
          </Link>
        </div>
        <HomeWeekDays
          key={dashboard.todayKey}
          days={dashboard.weekDays.map((day) => {
            const weekday = format(fromDayKey(day.isoDate), 'EEEE');
            return {
              isoDate: day.isoDate,
              label: day.label,
              dateLabel: day.dateLabel,
              weekday,
              isToday: day.isToday,
              // Every day from today on has its own Add.
              addHref: day.isoDate >= dashboard.todayKey ? addWorkoutHref(day.isoDate) : null,
              workouts: day.sessions.map((session) => ({
                id: session.id,
                title: session.title,
                sport: session.sport,
                timeLabel: session.timeLabel,
                compliance: session.compliance ?? 'planned',
                recordedZone: session.recordedZone,
                rideTimeDetail: session.rideTimeDetail,
                rpe: session.activityRpe,
              })),
            };
          })}
        />
      </section>

      <RecentHomeActivity activities={dashboard.recentActivities} ftpWatts={account.performanceProfile.cycling.ftpWatts} />
    </PageShell>
  );
}
