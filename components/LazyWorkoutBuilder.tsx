'use client';

import { Component, lazy, Suspense, useState, type ComponentProps, type ReactNode } from 'react';

import { secondaryButtonClassName } from '@/components/ui';
import type { WorkoutBuilder } from '@/components/WorkoutBuilder';

function createLazyBuilder() {
  return lazy(() =>
    import('@/components/WorkoutBuilder').then(({ WorkoutBuilder }) => ({ default: WorkoutBuilder })),
  );
}

// Shared by every editor, so a builder that has loaded renders straight away when an editor
// reopens or its key changes. React caches a rejected import, so Try again replaces it.
// Assumes one editor is mounted at a time: Try again would not update a second mounted editor.
let latestBuilder = createLazyBuilder();

/**
 * WorkoutBuilder, downloaded when an editor first opens. Loading and a failed download stay in
 * the builder's place, so keep Back and Save outside it: they work without the builder.
 */
export function LazyWorkoutBuilder({
  disabled,
  ...props
}: ComponentProps<typeof WorkoutBuilder> & {
  /** Set to wrap the loaded builder in a fieldset, locking its controls while true. */
  disabled?: boolean;
}) {
  const [Builder, setBuilder] = useState(() => latestBuilder);

  function retry() {
    latestBuilder = createLazyBuilder();
    setBuilder(latestBuilder);
  }

  const builder = <Builder {...props} />;
  return (
    <EditorLoadBoundary onRetry={retry}>
      <Suspense fallback={
        <p role="status" className="flex min-h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
          Loading workout editor…
        </p>
      }>
        {disabled === undefined ? builder : <fieldset disabled={disabled} className="min-w-0">{builder}</fieldset>}
      </Suspense>
    </EditorLoadBoundary>
  );
}

class EditorLoadBoundary extends Component<{ onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
        <p>Could not load the workout editor. Check your connection and try again.</p>
        <button
          type="button"
          className={secondaryButtonClassName}
          onClick={() => { this.setState({ failed: false }); this.props.onRetry(); }}
        >
          Try again
        </button>
      </div>
    );
  }
}
