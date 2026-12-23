import { ArrowRight, Bike, Bluetooth, ChartLine, Pencil, Upload, UserRoundPlus } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { getCurrentUser } from '@/lib/auth-session';

const rideSteps = [
  { icon: Bike, label: 'Ride and save' },
  { icon: ChartLine, label: 'Review your ride' },
  { icon: Upload, label: 'Post to Strava' },
];

function WorkoutProfileIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 24" className="h-6 w-10 shrink-0">
      <path fill="var(--color-zone-1)" d="M0 21v-5l6-5v10zM14 21v-6h2v6zM24 21v-6h2v6zM34 21V11l6 5v5z" />
      <g fill="var(--color-zone-5)">
        {[7, 17, 27].map(x => <rect key={x} x={x} y="3" width="6" height="18" rx="1" />)}
      </g>
    </svg>
  );
}

function WorkoutFork({ merge = false }: { merge?: boolean }) {
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className={`hidden size-10 text-[var(--text-muted)] lg:block xl:size-12 ${merge ? '-scale-x-100' : ''}`}
      >
        <path d="M0 24h7C26 24 22 4 41 4h7M7 24c19 0 15 20 34 20h7" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 160 32"
        preserveAspectRatio="none"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        className={`h-8 w-1/2 overflow-visible text-[var(--text-muted)] lg:hidden ${merge ? '-scale-y-100' : ''}`}
      >
        <path d="M80 0v4C80 22 0 10 0 28v4M80 4c0 18 80 6 80 24v4" vectorEffect="non-scaling-stroke" />
      </svg>
    </>
  );
}

function RideFlow() {
  const step = 'flex items-center justify-center gap-2 lg:flex-col';
  return (
    <ol
      aria-label="Your first ride"
      className="welcome-flow mx-auto flex w-full max-w-md flex-col items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-6 text-center text-sm font-medium lg:max-w-none lg:flex-row lg:px-6 lg:py-5 xl:gap-4 xl:px-10 [&_.lucide]:stroke-[1.5]"
    >
      <li className={step}><UserRoundPlus aria-hidden="true" />Sign up</li>
      <li className="flex w-full max-w-80 flex-col items-center gap-2 lg:w-auto lg:flex-row lg:gap-3 xl:gap-4">
        <WorkoutFork />
        <div className="grid w-full grid-cols-2 lg:w-auto lg:grid-cols-1 lg:gap-3 xl:gap-4">
          <span className="flex flex-col items-center gap-2 text-balance lg:flex-row">
            <WorkoutProfileIcon />Choose a workout
          </span>
          <span className="flex flex-col items-center gap-2 text-balance text-[var(--text-secondary)] lg:flex-row">
            <Pencil aria-hidden="true" className="lg:w-10" /><span><span className="sr-only">or </span>Build your own</span>
          </span>
        </div>
        <WorkoutFork merge />
      </li>
      <li className={step}><Bluetooth aria-hidden="true" />Connect your trainer</li>
      {rideSteps.map(({ icon: Icon, label }, index) => (
        <li key={label} className="flex flex-col items-center gap-2 lg:flex-row lg:grow lg:justify-evenly">
          <ArrowRight aria-hidden="true" style={{ animationDelay: `${(index + 1) * 260}ms` }} className="size-5 rotate-90 text-[var(--text-muted)] lg:rotate-0" />
          <span className={step}><Icon aria-hidden="true" />{label}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function WelcomePage() {
  if (await getCurrentUser()) redirect('/athlete');

  return (
    <main className="welcome-page mx-auto flex w-full max-w-[1100px] flex-col justify-between gap-10 px-6 sm:px-10">
      <section className="mx-auto max-w-[760px] py-5 text-center">
        <h1 className="text-[clamp(2.5rem,6.1vw,5rem)] leading-[1.02] font-semibold tracking-[-0.06em] text-balance">
          Ride structured workouts on your smart trainer.
        </h1>
        <p className="mx-auto mt-5 max-w-[50ch] text-base leading-relaxed text-balance text-[var(--text-secondary)] sm:text-xl">
          Ride in your browser or the desktop app.{' '}
          <span className="sm:block">Choose a workout from the library or build your own.</span>
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/signup" prefetch className={`${primaryButtonClassName} min-h-11`}>Create account</Link>
          <Link href="/login" prefetch className={`${secondaryButtonClassName} min-h-11`}>Sign in</Link>
        </div>
        <p className="mt-4 text-sm text-[var(--text-secondary)]">Tempo Ride is in beta. Sign up to help test it.</p>
      </section>

      <RideFlow />
    </main>
  );
}
