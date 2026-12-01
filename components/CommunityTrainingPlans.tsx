'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SearchField } from '@/components/tempobuilder/SearchField';
import { SportBadge } from '@/components/tempobuilder/SportBadge';
import { buttonFocusClassName, compactSecondaryButtonClassName, EmptyState, sectionHeadingClassName, Surface } from '@/components/ui';
import { formatDuration } from '@/lib/format-duration';
import { ROUTINE_DAYS } from '@/lib/template-routine';

/** A training plan another athlete shares: its week, without workout content. */
export type CommunityPlan = {
  id: number;
  name: string;
  summary: string | null;
  author: string;
  entries: { weekday: number; title: string; sport: string; durationSec: number }[];
};

export function CommunityTrainingPlans({ plans, busy, onCopy }: {
  plans: CommunityPlan[];
  busy: boolean;
  onCopy: (plan: CommunityPlan) => void;
}) {
  const [filter, setFilter] = useState('');
  if (!plans.length) {
    return <EmptyState title="Nobody shares a training plan yet" description="When athletes make a plan public, it appears here. Share one of yours with Make public in its ⋯ menu under My plans." />;
  }
  const needle = filter.toLowerCase().trim();
  const visible = plans.filter(plan => `${plan.name} ${plan.summary ?? ''} ${plan.author}`.toLowerCase().includes(needle));
  return (
    <div className="space-y-4">
      <SearchField label="Search shared training plans" labelClassName="sm:max-w-md" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search by name or author" />
      {visible.length ? visible.map(plan => {
        const durationSec = plan.entries.reduce((sum, entry) => sum + entry.durationSec, 0);
        return (
          <Surface key={plan.id} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h3 className={`break-words ${sectionHeadingClassName}`}>{plan.name}</h3>
                <p className="text-sm text-[var(--text-muted)]">
                  By {plan.author}<span className="data"> &nbsp;/&nbsp; {plan.entries.length} {plan.entries.length === 1 ? 'workout' : 'workouts'} a week &nbsp;/&nbsp; {formatDuration(durationSec)}</span>
                </p>
                {plan.summary ? <p className="text-sm leading-6 text-[var(--text-secondary)] break-words">{plan.summary}</p> : null}
              </div>
              <button type="button" disabled={busy} className={`${compactSecondaryButtonClassName} max-md:min-h-11`} onClick={() => onCopy(plan)}>
                Save a copy<span className="sr-only">: {plan.name}</span>
              </button>
            </div>
            <details className="group">
              <summary className={`inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)] max-md:min-h-11 [&::-webkit-details-marker]:hidden ${buttonFocusClassName}`}>
                Preview week<span className="sr-only"> for {plan.name}</span>
                <ChevronDown aria-hidden="true" size={16} className="transition-transform group-open:rotate-180" />
              </summary>
              <dl className="mt-2 divide-y divide-[var(--border)]">
                {ROUTINE_DAYS.map((day, weekday) => {
                  const entries = plan.entries.filter(entry => entry.weekday === weekday);
                  return (
                    <div key={day} className="grid gap-1 py-2 text-sm sm:grid-cols-[7rem_minmax(0,1fr)]">
                      <dt className="font-medium">{day}</dt>
                      <dd className="space-y-1 text-[var(--text-secondary)]">
                        {entries.length ? entries.map((entry, index) => (
                          <p key={index} className="flex min-w-0 flex-wrap items-center gap-x-2">
                            <SportBadge sport={entry.sport} />
                            <span className="break-words text-[var(--text)]">{entry.title}</span>
                            <span className="data text-xs text-[var(--text-muted)]">{formatDuration(entry.durationSec)}</span>
                          </p>
                        )) : 'Rest day'}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </details>
          </Surface>
        );
      }) : <EmptyState title="No matching training plans" description="Try a different search." />}
    </div>
  );
}
