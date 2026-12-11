import Link from 'next/link';
import { redirect } from 'next/navigation';
import { primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { getCurrentUser } from '@/lib/auth-session';

const features = [
  { title: 'Build workouts', description: 'Blocks with power, pace or heart-rate targets.' },
  { title: 'Plan the week', description: 'Put workouts on a Monday-to-Sunday calendar.' },
  { title: 'Train and log', description: 'Ride with a smart trainer, use the block timer, or import an activity file.' },
];

export default async function WelcomePage() {
  if (await getCurrentUser()) redirect('/athlete');

  return (
    <main className="welcome-page mx-auto flex w-full max-w-[1100px] flex-col justify-between gap-16 px-6 sm:px-10">
      <section className="mx-auto max-w-[760px] py-5 text-center">
        <h1 className="text-[clamp(2.5rem,6.1vw,5rem)] leading-[1.02] font-semibold tracking-[-0.06em] text-balance">
          Plan your training week.
        </h1>
        <p className="mx-auto mt-5 max-w-[47ch] text-base leading-relaxed text-pretty text-[var(--text-secondary)] sm:text-xl">
          Build workouts, put them on your calendar, do them with live targets and see how each one went.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/signup" prefetch className={`${primaryButtonClassName} min-h-11`}>Create account</Link>
          <Link href="/login" prefetch className={`${secondaryButtonClassName} min-h-11`}>Sign in</Link>
        </div>
      </section>

      <ul className="grid gap-3 sm:grid-cols-3" aria-label="What you can do">
        {features.map(({ title, description }) => (
          <li key={title} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-5 sm:py-4">
            <p className="font-medium">{title}</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
