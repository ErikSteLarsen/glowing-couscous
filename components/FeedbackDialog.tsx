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

/** The app menu's Send feedback row: a short form stored for the admin's Feedback list. */
export function FeedbackDialog({ className }: { className: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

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
    if (status === 'sending') return;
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
      <DialogContent className={`${sheetDialogClassName} max-w-lg gap-4 px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]`}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <DialogTitle className={sectionHeadingClassName}>Send feedback</DialogTitle>
            <DialogDescription className="mt-1 text-sm text-[var(--text-secondary)]">
              Tell us what works, what’s confusing or what broke. We’ll see your name and email with it.
            </DialogDescription>
          </div>
          <DialogClose type="button" className={iconButtonClassName} aria-label="Close" disabled={status === 'sending'}>
            <X aria-hidden="true" size={16} strokeWidth={1.6} />
          </DialogClose>
        </div>
        {status === 'sent' ? (
          <>
            <p role="status" className={successTextClassName}>Thanks, your feedback was sent.</p>
            <div className={dialogActionsClassName}>
              <DialogClose type="button" className={`${primaryButtonClassName} max-md:min-h-11`}>Done</DialogClose>
            </div>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="feedback-message" className={formLabelClassName}>Your feedback</label>
              <textarea
                id="feedback-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={MAX_LENGTH}
                rows={6}
                required
                className={`${formTextareaClassName} resize-y`}
              />
            </div>
            {error ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
            <div className={dialogActionsClassName}>
              <DialogClose type="button" className={`${secondaryButtonClassName} max-md:min-h-11`} disabled={status === 'sending'}>Cancel</DialogClose>
              <button type="submit" className={`${primaryButtonClassName} max-md:min-h-11`} disabled={status === 'sending' || !message.trim()}>
                {status === 'sending' ? 'Sending…' : 'Send'}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
