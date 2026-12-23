'use client';

import { useEffect, useState } from 'react';
import { primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import type { Ask, RideTogether, RiderRef } from './use-ride-together';

const JOINED_MS = 8000;
const FAILED_MS = 12_000;

const failures = {
  no: (name: string) => `${name} said not now.`,
  late: (name: string) => `${name} didn’t answer.`,
  gone: (name: string) => `${name} is no longer riding here.`,
  busy: (name: string) => `${name} can’t take more riders right now.`,
} as const;

function SecondsLeft({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return <span className="data text-xs text-[var(--text-muted)]">{Math.max(0, Math.ceil((until - now) / 1000))} s left</span>;
}

/** The person last asked or let in, so the group can be named after them once it forms. */
function useJoinedName({ asking, asks, group, failed }: RideTogether) {
  const [pending, setPending] = useState<RiderRef | null>(null);
  const [accepted, setAccepted] = useState<Ask | null>(null);
  const [joined, setJoined] = useState<string | null>(null);
  if (asking && asking.id !== pending?.id) setPending(asking);
  // A request that leaves the list was answered or ran out; only a yes puts its sender in the group.
  if (asks[0] && asks[0].id !== accepted?.id && !group.includes(asks[0].id)) setAccepted(asks[0]);
  if (failed && pending && !asking) setPending(null);
  if (!asking && pending && group.includes(pending.id)) {
    setJoined(pending.name);
    setPending(null);
  }
  if (accepted && group.includes(accepted.id)) {
    setJoined(accepted.name);
    setAccepted(null);
  }
  useEffect(() => {
    if (joined === null) return;
    const timer = setTimeout(() => setJoined(null), JOINED_MS);
    return () => clearTimeout(timer);
  }, [joined]);
  return group.length > 1 ? joined : null;
}

/**
 * Requests to ride together, in every ride view. Never takes focus or covers controls: the ride screen places it in
 * its own flow.
 */
export function TogetherPrompts({ together, className = '' }: { together: RideTogether; className?: string }) {
  const { asks, asking, failed, answer, dismissFailed } = together;
  const joined = useJoinedName(together);
  const ask = asks[0];
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(dismissFailed, FAILED_MS);
    return () => clearTimeout(timer);
  }, [dismissFailed, failed]);

  const text = ask ? `${ask.name} wants to ride with you`
    : asking ? `Asked ${asking.name}`
      : failed ? failures[failed.reason](failed.name)
        : joined ? `Riding with ${joined}` : null;

  return (
    <>
      {/* Always present, so a screen reader hears each new message once; the countdown stays out of it. */}
      <p aria-live="polite" className="sr-only">{text}</p>
      {text && (
        <div className={className}>
          <div className={`pointer-events-auto flex min-h-11 max-w-xl flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-[13px] text-[var(--text)] ${ask ? 'border-[var(--brand)]' : 'border-[var(--border-strong)]'}`}>
            <p aria-hidden="true" className="min-w-0 flex-1 basis-40 font-medium">{text}</p>
            {ask ? (
              <>
                <SecondsLeft key={ask.id} until={ask.until} />
                {asks.length > 1 && <span className="text-xs text-[var(--text-muted)]">{asks.length - 1} more waiting</span>}
                <div className="ml-auto flex gap-2">
                  <button type="button" className={`${secondaryButtonClassName} !min-h-11`} onClick={() => answer(ask.id, false)} aria-label={`Not now, ${ask.name}`}>Not now</button>
                  <button type="button" className={`${primaryButtonClassName} !min-h-11`} onClick={() => answer(ask.id, true)} aria-label={`Ride together with ${ask.name}`}>Ride together</button>
                </div>
              </>
            ) : !asking && failed ? (
              <button type="button" className={`${secondaryButtonClassName} !min-h-11`} onClick={dismissFailed}>OK</button>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
