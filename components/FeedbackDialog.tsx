'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { MessageSquare, X } from 'lucide-react';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/react/dialog';
import {
  dangerTextClassName,
  dialogActionsClassName,
  formLabelClassName,
  formTextareaClassName,
  iconButtonClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  sectionHeadingClassName,
  sheetDialogClassName,
  successTextClassName,
} from '@/components/ui';

const MAX_LENGTH = 4000;
/** The counter appears this close to the limit. */
const COUNTER_FROM = MAX_LENGTH - 400;

/** The app menu's Send feedback row: a short form stored for the admin's Feedback list. */
export function FeedbackDialog({ className }: { className: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const nearLimit = message.length >= COUNTER_FROM;
  const tooLong = message.length > MAX_LENGTH;

  function changeOpen(next: boolean, details: { cancel: () => void }) {
    if (!next && status === 'sending') return details.cancel();
    setOpen(next);
    if (next) {
      setError('');
      if (status === 'sent') {
        setMessage('');
        setStatus('idle');
      }
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (status === 'sending' || tooLong) return;
    setStatus('sending');
    setError('');
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, pagePath: pathname }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        setError(body?.error ?? 'We couldn’t send that. Try again.');
        setStatus('idle');
        return;
      }
      setStatus('sent');
    } catch {
      setError('We couldn’t send that. Check your connection and try again.');
      setStatus('idle');
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger type="button" className={className}>
        <MessageSquare aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0" />
        <span>Send feedback</span>
      </DialogTrigger>
      <DialogBackdrop className="fixed inset-0 bg-black/60" />
      <DialogContent className={`${sheetDialogClassName} max-w-lg grid-rows-[auto_minmax(0,1fr)]`}>
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-2">
          <DialogTitle className={`${sectionHeadingClassName} pt-2`}>Send feedback</DialogTitle>
          <DialogClose type="button" className={iconButtonClassName} aria-label="Close" disabled={status === 'sending'}>
            <X aria-hidden="true" size={16} strokeWidth={1.6} />
          </DialogClose>
        </div>
        {status === 'sent' ? (
          <div className="min-h-0 space-y-4 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <p role="status" className={successTextClassName}>Thanks, your feedback was sent.</p>
            <div className={dialogActionsClassName}>
              <DialogClose type="button" className={`${primaryButtonClassName} max-md:min-h-11`}>Done</DialogClose>
            </div>
          </div>
        ) : (
          // The fields scroll on short screens; Cancel and Send stay in view below them.
          <form onSubmit={submit} className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto]">
            <div className="min-h-0 space-y-4 overflow-y-auto px-5 pb-4">
              <DialogDescription className="text-sm text-[var(--text-secondary)]">
                Tell us what works, what’s confusing or what broke. We’ll see your name and email with it.
              </DialogDescription>
              <div>
                <label htmlFor="feedback-message" className={formLabelClassName}>Your feedback</label>
                <textarea
                  id="feedback-message"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={6}
                  required
                  aria-invalid={tooLong || undefined}
                  aria-describedby={nearLimit ? 'feedback-length' : undefined}
                  className={`${formTextareaClassName} resize-y`}
                />
                {nearLimit ? (
                  <p id="feedback-length" className={`data mt-1.5 text-[13px] ${tooLong ? 'text-[var(--status-danger)]' : 'text-[var(--text-secondary)]'}`}>
                    {message.length.toLocaleString('en-US')} / {MAX_LENGTH.toLocaleString('en-US')} characters
                    {tooLong ? <> · {(message.length - MAX_LENGTH).toLocaleString('en-US')} too many</> : null}
                  </p>
                ) : null}
                <p role="status" className="empty:hidden">
                  {tooLong ? <span className={dangerTextClassName}>Too long to send. Shorten it to {MAX_LENGTH.toLocaleString('en-US')} characters; your text is kept until you do.</span> : null}
                </p>
              </div>
              {error ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
            </div>
            <div className={`${dialogActionsClassName} border-t border-[var(--border)] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]`}>
              <DialogClose type="button" className={`${secondaryButtonClassName} max-md:min-h-11`} disabled={status === 'sending'}>Cancel</DialogClose>
              <button type="submit" className={`${primaryButtonClassName} max-md:min-h-11`} disabled={status === 'sending' || !message.trim() || tooLong}>
                {status === 'sending' ? 'Sending…' : 'Send'}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
