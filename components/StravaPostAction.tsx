'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { StravaConnectButton, StravaPlacesCount, StravaPrivacyNote, stravaIsFull } from '@/components/StravaConnectButton';
import { useRouter } from 'next/navigation';
import { Check, Download, ExternalLink, X } from 'lucide-react';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog';
import {
  compactSecondaryButtonClassName,
  ghostButtonClassName,
  dangerTextClassName,
  formFieldClassName,
  formLabelClassName,
  formTextareaClassName,
  iconButtonClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  sectionHeadingClassName,
  sheetDialogClassName,
} from '@/components/ui';
import { STRAVA_POST_DESCRIPTION_MAX, STRAVA_POST_TITLE_MAX } from '@/lib/strava-post';
import type { StravaPostView } from '@/lib/strava-post-service';
import { formatDistance } from '@/lib/format-distance';
import { StravaUploadStatus } from '@/components/StravaUploadStatus';

type PostState =
  | { kind: 'editing' }
  | { kind: 'posting' }
  | { kind: 'posted'; url: string; duplicate: boolean }
  | { kind: 'processing'; message: string }
  | { kind: 'failed'; message: string };

const STRAVA_UPLOAD_URL = 'https://www.strava.com/upload/select';

function apiPath(activityId: number, suffix = '') {
  return `/api/athlete/activities/${activityId}${suffix}`;
}

/**
 * Post a saved activity to Strava: a preview of the title and description, editable
 * before posting. Connecting, reconnecting for upload permission and the .tcx fallback all
 * live in the same sheet. Pass `initial` when the page already loaded the post view;
 * otherwise it loads when the sheet opens.
 */
export function StravaPostAction({
  activityId,
  initial = null,
  returnPath,
  autoOpen = false,
  tone = 'secondary',
  triggerLabel = 'Post to Strava',
  triggerAriaLabel,
}: {
  activityId: number;
  initial?: StravaPostView | null;
  /** Where the Strava connect flow brings the athlete back to. */
  returnPath: string;
  autoOpen?: boolean;
  tone?: 'primary' | 'secondary' | 'compact' | 'quiet';
  triggerLabel?: string;
  triggerAriaLabel?: string;
}) {
  const router = useRouter();
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<StravaPostView | null>(initial);
  const [loadError, setLoadError] = useState('');
  const [open, setOpen] = useState(autoOpen && initial?.availability === 'ready');
  const [name, setName] = useState(initial?.draft.name ?? '');
  const [description, setDescription] = useState(initial?.draft.description ?? '');
  const [state, setState] = useState<PostState>({ kind: 'editing' });
  const busy = state.kind === 'posting';
  const triggerClass = {
    primary: primaryButtonClassName,
    secondary: secondaryButtonClassName,
    compact: `${compactSecondaryButtonClassName} max-md:min-h-11`,
    quiet: `${ghostButtonClassName('compact')} text-[var(--text-muted)] max-md:min-h-11`,
  }[tone];

  // Opening from the ride summary loads the preview the first time.
  useEffect(() => {
    if (!open || view) return;
    let cancelled = false;
    fetch(apiPath(activityId, '/strava'), { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (cancelled) return;
        if (!response.ok || !payload) {
          setLoadError(typeof payload?.error === 'string' ? payload.error : 'Could not load the Strava preview. Try again.');
          return;
        }
        setView(payload as StravaPostView);
        setName((payload as StravaPostView).draft.name);
        setDescription((payload as StravaPostView).draft.description);
      })
      .catch(() => { if (!cancelled) setLoadError('Could not reach Tempo. Check your connection and try again.'); });
    return () => { cancelled = true; };
  }, [open, view, activityId]);

  if (view?.posted) return <StravaUploadStatus url={view.posted.url} />;
  if (initial?.availability === 'no-data') return null;
  if (state.kind === 'posted' && !open) return <StravaUploadStatus url={state.url} />;

  async function post() {
    setState({ kind: 'posting' });
    let response: Response | null = null;
    let payload: { url?: string; duplicate?: boolean; error?: string; reason?: string | null } | null = null;
    try {
      response = await fetch(apiPath(activityId, '/strava'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, description }),
      });
      payload = await response.json().catch(() => null);
    } catch {
      setState({ kind: 'failed', message: 'Could not reach Tempo. Check your connection and try again.' });
      return;
    }
    if (response.ok && payload?.url) {
      // The page refreshes when the sheet closes, so the confirmation stays put until then.
      setState({ kind: 'posted', url: payload.url, duplicate: payload.duplicate === true });
      return;
    }
    if (payload?.reason === 'needs-scope' || payload?.reason === 'not-connected') {
      setView((current) => current ? { ...current, access: payload?.reason === 'needs-scope' ? { state: 'needs-scope' } : { state: 'not-connected', canConnect: true, places: null } } : current);
      setState({ kind: 'editing' });
      return;
    }
    const message = typeof payload?.error === 'string' ? payload.error : 'Could not post to Strava. Try again.';
    setState(response.status === 202 ? { kind: 'processing', message } : { kind: 'failed', message });
  }

  const connectHref = `/api/strava/connect?returnTo=${encodeURIComponent(returnPath)}`;
  const tcxHref = apiPath(activityId, '/tcx');
  const access = view?.access;
  const places = access?.state === 'not-connected' && access.canConnect ? access.places : null;
  const full = places !== null && stravaIsFull(places);

  const manualFallback = (
    <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
      Or upload it yourself: <a href={tcxHref} download className="text-[var(--brand)] underline underline-offset-2">download the .tcx file</a> and add it at{' '}
      <a href={STRAVA_UPLOAD_URL} target="_blank" rel="noreferrer" className="text-[var(--brand)] underline underline-offset-2">strava.com/upload</a>.
    </p>
  );

  let body: ReactNode;
  let actions: ReactNode;
  if (!view) {
    body = loadError
      ? <p role="alert" className={dangerTextClassName}>{loadError}</p>
      : <div className="space-y-3" aria-hidden="true"><div className="skeleton h-10 rounded-lg" /><div className="skeleton h-24 rounded-lg" /></div>;
    actions = <DialogClose type="button" className={secondaryButtonClassName}>Close</DialogClose>;
  } else if (view.availability === 'no-data') {
    body = <p className="text-sm text-[var(--text-secondary)]">This ride has no samples to upload.</p>;
    actions = <DialogClose type="button" className={secondaryButtonClassName}>Close</DialogClose>;
  } else if (state.kind === 'posted') {
    body = (
      <p role="status" className="flex items-start gap-2 text-[15px] text-[var(--text)]">
        <Check aria-hidden="true" size={18} strokeWidth={1.8} className="mt-0.5 shrink-0 text-[var(--status-success)]" />
        {state.duplicate ? 'This activity was already on Strava, so Tempo linked to it instead of posting it again.' : 'Posted to Strava.'}
      </p>
    );
    actions = (
      <a href={state.url} target="_blank" rel="noreferrer" className={primaryButtonClassName}>
        <span className="underline underline-offset-2">View on Strava</span><ExternalLink aria-hidden="true" size={15} strokeWidth={1.8} />
      </a>
    );
  } else if (full) {
    body = (
      <div className="space-y-3">
        <p className="text-[15px] font-medium text-[var(--text)]">Upload it yourself</p>
        <ol className="grid gap-2">
          <li>
            <a href={tcxHref} download className={`${secondaryButtonClassName} min-h-12 w-full !justify-start gap-3`}>
              <span className="data text-[var(--text-muted)]">1</span>Download your ride<Download aria-hidden="true" size={16} strokeWidth={1.8} className="ml-auto" />
            </a>
          </li>
          <li>
            <a href={STRAVA_UPLOAD_URL} target="_blank" rel="noreferrer" className={`${secondaryButtonClassName} min-h-12 w-full !justify-start gap-3`}>
              <span className="data text-[var(--text-muted)]">2</span>Add the file on Strava<ExternalLink aria-hidden="true" size={16} strokeWidth={1.8} className="ml-auto" />
            </a>
          </li>
        </ol>
      </div>
    );
    actions = <DialogClose type="button" className={secondaryButtonClassName}>Cancel</DialogClose>;
  } else if (access?.state === 'not-connected') {
    body = (
      <div className="space-y-3">
        <p className="text-[15px] text-[var(--text)]">Connect Strava to post this activity.</p>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {access.canConnect
            ? 'You’ll sign in on Strava, allow Tempo to upload activities, and come straight back here.'
            : 'Strava isn’t set up on this Tempo server yet.'}
        </p>
        {places ? <StravaPlacesCount places={places} /> : null}
        {manualFallback}
      </div>
    );
    actions = (
      <>
        <DialogClose type="button" className={secondaryButtonClassName}>Not now</DialogClose>
        {access.canConnect ? (
          <>
            <StravaConnectButton href={connectHref} />
            <StravaPrivacyNote />
          </>
        ) : null}
      </>
    );
  } else if (access?.state === 'needs-scope') {
    body = (
      <div className="space-y-3">
        <p className="text-[15px] text-[var(--text)]">Reconnect Strava to allow posting.</p>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          Tempo isn’t allowed to upload to Strava yet. Reconnect,
          keep the permission to upload activities ticked on Strava, and you’ll come back here to post.
        </p>
        {manualFallback}
      </div>
    );
    actions = (
      <>
        <DialogClose type="button" className={secondaryButtonClassName}>Not now</DialogClose>
        <StravaConnectButton href={`${connectHref}&reconnect=1`} />
      </>
    );
  } else {
    body = (
      <div className="space-y-5">
        {view.route ? (
          <div className="space-y-1">
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
              <div className="flex gap-1.5"><dt className="text-[var(--text-secondary)]">Distance</dt><dd className="data text-[var(--text)]">{formatDistance(view.route.distanceMeters)}</dd></div>
              {view.route.elevationGainMeters !== null ? <div className="flex gap-1.5"><dt className="text-[var(--text-secondary)]">Elevation</dt><dd className="data text-[var(--text)]">{view.route.elevationGainMeters}&nbsp;m</dd></div> : null}
            </dl>
            <p className="text-[12px] text-[var(--text-muted)]">{view.route.label}. These are the numbers sent to Strava.</p>
          </div>
        ) : null}
        <div className="space-y-4">
          <div>
            <label htmlFor={`${id}-name`} className={formLabelClassName}>Title</label>
            <input
              id={`${id}-name`}
              className={formFieldClassName}
              value={name}
              maxLength={STRAVA_POST_TITLE_MAX}
              disabled={busy}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={`${id}-description`} className={formLabelClassName}>Description</label>
              <span className="data text-[11px] text-[var(--text-muted)]">{description.length}/{STRAVA_POST_DESCRIPTION_MAX}</span>
            </div>
            <textarea
              id={`${id}-description`}
              className={`${formTextareaClassName} min-h-[12rem] text-[14px] leading-[1.5]`}
              rows={Math.min(14, Math.max(8, description.split('\n').length + 1))}
              value={description}
              maxLength={STRAVA_POST_DESCRIPTION_MAX}
              spellCheck={false}
              disabled={busy}
              onChange={(event) => setDescription(event.target.value)}
            />
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-muted)]">
              Posted exactly as written. Strava adds its own map and stats below it. Emoji can look slightly different on each phone.
            </p>
          </div>
        </div>

        <div aria-live="polite" className="empty:hidden">
          {busy ? <p role="status" className="text-sm text-[var(--text-secondary)]">Uploading to Strava. This takes a few seconds.</p> : null}
          {state.kind === 'processing' ? <p role="status" className="text-sm text-[var(--text-secondary)]">{state.message}</p> : null}
          {state.kind === 'failed' ? (
            <div className="space-y-2">
              <p role="alert" className={dangerTextClassName}>{state.message}</p>
              {manualFallback}
            </div>
          ) : null}
        </div>
        {view.processing && state.kind === 'editing' ? (
          <p className="text-sm text-[var(--text-secondary)]">Strava was still processing an earlier upload of this activity. Posting checks on it first.</p>
        ) : null}
      </div>
    );
    actions = (
      <>
        <DialogClose type="button" className={secondaryButtonClassName} disabled={busy}>Not now</DialogClose>
        <button type="button" className={primaryButtonClassName} disabled={busy || !name.trim()} onClick={() => void post()}>
          {busy ? 'Posting…' : state.kind === 'processing' ? 'Check again' : 'Post to Strava'}
        </button>
      </>
    );
  }

  return (
    <>
      <button ref={triggerRef} type="button" className={triggerClass} aria-label={triggerAriaLabel} onClick={() => setOpen(true)}>
        {triggerLabel}
      </button>
      <Dialog open={open} onOpenChange={(next, details) => {
        if (!next && busy) details.cancel();
        else setOpen(next);
        if (!next && (state.kind === 'posted' || tone === 'compact' || tone === 'quiet')) router.refresh();
      }}>
        <DialogBackdrop className="fixed inset-0 bg-black/60" />
        <DialogContent
          initialFocus="content"
          finalFocus={() => triggerRef.current}
          className={`${sheetDialogClassName} max-w-xl grid-rows-[auto_minmax(0,1fr)_auto] md:max-h-[calc(100dvh-3rem)] md:w-[calc(100%-4rem)]`}
        >
          <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
            <div className="min-w-0">
              <DialogTitle className={sectionHeadingClassName}>Post to Strava</DialogTitle>
              <DialogDescription className="mt-1 text-[13px] text-[var(--text-secondary)]">
                {state.kind === 'posted' ? 'Your activity is on Strava.'
                  : full ? `All ${places.limit} Strava spots are taken. We’ll apply for more as soon as possible.`
                  : access?.state === 'not-connected' ? 'Strava isn’t connected yet.'
                    : access?.state === 'needs-scope' ? 'Tempo needs one more permission.'
                      : 'This title and description go to Strava. Edit them before you post.'}
              </DialogDescription>
            </div>
            <DialogClose type="button" className={iconButtonClassName} aria-label="Close" disabled={busy}>
              <X aria-hidden="true" size={17} />
            </DialogClose>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 pt-1 pb-5">{body}</div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border)] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] max-md:[&>*]:min-h-11 max-md:[&>button]:flex-1 max-md:[&>a:not(.strava-connect-button)]:flex-1">
            {actions}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
