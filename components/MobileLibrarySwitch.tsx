import Link from 'next/link';
import { buttonFocusClassName } from '@/components/ui';

/** Mobile switch shown on Training plans, which is the current page. */
export function MobileLibrarySwitch() {
  return (
    <nav aria-label="Workout library" className="mb-4 grid grid-cols-2 border-b border-[var(--border)] md:hidden">
      <Link
        href="/athlete/workouts"
        className={`flex min-h-11 items-center justify-center border-b-2 px-3 text-[13px] font-semibold transition hover:bg-[var(--field-surface)] ${buttonFocusClassName} border-transparent text-[var(--text-secondary)]`}
      >
        Workouts
      </Link>
      <Link
        href="/athlete/templates"
        aria-current="page"
        className={`flex min-h-11 items-center justify-center border-b-2 px-3 text-[13px] font-semibold transition hover:bg-[var(--field-surface)] ${buttonFocusClassName} border-[var(--brand)] text-[var(--brand)]`}
      >
        Training plans
      </Link>
    </nav>
  );
}
