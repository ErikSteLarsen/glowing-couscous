import { useSyncExternalStore } from 'react';
import { FRAME_RATES, readFrameRate, setFrameRate, subscribeFrameRate } from '@/lib/ride/frame-rate';

const notes = { 30: 'Easier on the computer', 60: 'Smoothest' };

/** How many times a second the course is drawn. */
export function CourseFrameRate({ className = '' }: { className?: string }) {
  const rate = useSyncExternalStore(subscribeFrameRate, readFrameRate, () => 60);
  return (
    <fieldset className={className}>
      <legend className="float-left mb-3 w-full text-base font-medium">Course frame rate</legend>
      <div className="clear-both grid grid-cols-2 gap-2">
        {FRAME_RATES.map((option) => (
          <label key={option} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--raised)] has-[:checked]:border-[var(--text)]">
            <input type="radio" name="course-frame-rate" className="size-4 shrink-0 accent-[var(--brand)]" checked={rate === option} onChange={() => setFrameRate(option)} />
            <span>
              <span className="block font-medium">{option} fps</span>
              <span className="block text-[13px] text-[var(--text-secondary)]">{notes[option]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
