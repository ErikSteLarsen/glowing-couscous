'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { getSession } from 'next-auth/react';
import { NEW_PASSWORD_HINT, newPasswordProblem } from '@/lib/password-rules';
import { loadSignedOutDocument } from '@/lib/client-recovery-cleanup';
import {
  dangerTextClassName,
  formFieldClassName,
  formLabelClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  successTextClassName,
} from '@/components/ui';

type Field = 'currentPassword' | 'newPassword' | 'confirmPassword' | 'email';
type Errors = Partial<Record<Field | 'form', string>>;
type Change = 'password' | 'email';
type FormProps = { onDone: (message: string) => void; onCancel: () => void };

const mismatch = 'The new passwords don’t match. Type the same password in both fields.';

async function postAccountChange(path: string, body: Record<string, string>) {
  try {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({})) as { error?: string; field?: Field; email?: string };
    if (response.ok) return { ok: true as const, email: result.email };
    const error = result.error ?? 'Something went wrong. Try again.';
    return { ok: false as const, errors: { [result.field ?? 'form']: error } as Errors };
  } catch {
    return { ok: false as const, errors: { form: 'Could not reach Tempo. Check your connection and try again.' } as Errors };
  }
}

function TextField({ id, label, error, hint, ...input }: { id: string; label: string; error?: string; hint?: ReactNode } & Omit<ComponentProps<'input'>, 'id'>) {
  const describedBy = [error ? `${id}-error` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
  return <div>
    <label htmlFor={id} className={formLabelClassName}>{label}</label>
    <input id={id} {...input} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={`${formFieldClassName} max-md:min-h-11`} />
    {error ? <p id={`${id}-error`} role="alert" className={`mt-1.5 ${dangerTextClassName}`}>{error}</p> : null}
    {hint ? <div id={`${id}-hint`} className="mt-1.5 text-sm text-[var(--text-secondary)]">{hint}</div> : null}
  </div>;
}

function ChangeForm({ id, title, intro, errors, pending, submitLabel, pendingLabel, onSubmit, onCancel, children }: {
  id: string; title: string; intro?: ReactNode; errors: Errors; pending: boolean; submitLabel: string; pendingLabel: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; children: ReactNode;
}) {
  return <form onSubmit={onSubmit} noValidate aria-labelledby={`${id}-heading`} className="max-w-md space-y-4 rounded-lg border border-[var(--border)] p-4">
    <div>
      <h3 id={`${id}-heading`} className="text-sm font-medium">{title}</h3>
      {intro ? <p className="mt-1 break-words text-sm text-[var(--text-secondary)]">{intro}</p> : null}
    </div>
    {children}
    {errors.form ? <p role="alert" className={dangerTextClassName}>{errors.form}</p> : null}
    <div className="flex flex-wrap gap-3">
      <button type="submit" disabled={pending} className={primaryButtonClassName}>{pending ? pendingLabel : submitLabel}</button>
      <button type="button" disabled={pending} className={secondaryButtonClassName} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

function useFirstFieldFocus() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return ref;
}

function ChangePasswordForm({ resetEmailAvailable, onDone, onCancel }: FormProps & { resetEmailAvailable: boolean }) {
  const firstField = useFirstFieldFocus();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (newPassword && confirmPassword && newPassword !== confirmPassword) { setErrors({ confirmPassword: mismatch }); return; }
    if (!currentPassword) { setErrors({ currentPassword: 'Enter your current password.' }); return; }
    const problem = newPasswordProblem(newPassword);
    if (problem) { setErrors({ newPassword: problem }); return; }
    setPending(true); setErrors({});
    const result = await postAccountChange('/api/account/password', { currentPassword, newPassword, confirmPassword });
    if (!result.ok) { setErrors(result.errors); setPending(false); return; }
    // The route keeps this session signed in. If that didn't happen, say so on the sign-in page.
    const session = await getSession().catch(() => null);
    if (!session?.user) { loadSignedOutDocument('/login?notice=password-changed'); return; }
    onDone('Password changed. You’re still signed in here. Other devices need to sign in again with the new password.');
  }

  const forgotHint = resetEmailAvailable
    ? <>Forgot it? <Link href="/forgot-password" className="font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2">Reset it by email</Link>.</>
    : <>Forgot it? <Link href="/support" className="font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2">Contact support</Link>.</>;

  return <ChangeForm id="change-password" title="Change password" intro="Other devices are signed out when you change it." errors={errors} pending={pending} submitLabel="Change password" pendingLabel="Changing password…" onSubmit={submit} onCancel={onCancel}>
    <TextField ref={firstField} id="change-password-current" label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} error={errors.currentPassword} hint={forgotHint} required />
    <TextField id="change-password-new" label="New password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} error={errors.newPassword} hint={NEW_PASSWORD_HINT} required />
    <TextField id="change-password-confirm" label="Confirm new password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} error={errors.confirmPassword} required />
  </ChangeForm>;
}

function ChangeEmailForm({ currentEmail, onDone, onCancel }: FormProps & { currentEmail: string }) {
  const router = useRouter();
  const firstField = useFirstFieldFocus();
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setErrors({});
    const result = await postAccountChange('/api/account/email', { email: email.trim().toLowerCase(), currentPassword });
    if (!result.ok) { setErrors(result.errors); setPending(false); return; }
    onDone(`Email changed. Sign in with ${result.email ?? 'your new email'} from now on.`);
    router.refresh();
  }

  return <ChangeForm id="change-email" title="Change email" intro={<>You sign in with <span className="break-all">{currentEmail}</span>. Check the new address carefully: Tempo can’t send a confirmation email yet.</>} errors={errors} pending={pending} submitLabel="Change email" pendingLabel="Changing email…" onSubmit={submit} onCancel={onCancel}>
    <TextField ref={firstField} id="change-email-new" label="New email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} required />
    <TextField id="change-email-password" label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} error={errors.currentPassword} required />
  </ChangeForm>;
}

/** Account actions row with Change password and Change email for accounts that have a password. */
export function AccountCredentials({ email, hasPassword, resetEmailAvailable, children }: { email: string; hasPassword: boolean; resetEmailAvailable: boolean; children: ReactNode }) {
  const [open, setOpen] = useState<Change | null>(null);
  const [message, setMessage] = useState('');
  const passwordTrigger = useRef<HTMLButtonElement>(null);
  const emailTrigger = useRef<HTMLButtonElement>(null);

  function close() {
    const trigger = open === 'password' ? passwordTrigger.current : open === 'email' ? emailTrigger.current : null;
    setOpen(null);
    window.requestAnimationFrame(() => trigger?.focus());
  }
  function done(text: string) { setMessage(text); close(); }
  function start(change: Change) { setMessage(''); setOpen(change); }

  return <>
    <div className="flex flex-wrap gap-3">
      {hasPassword ? <>
        <button ref={passwordTrigger} type="button" aria-expanded={open === 'password'} className={secondaryButtonClassName} onClick={() => start('password')}>Change password</button>
        <button ref={emailTrigger} type="button" aria-expanded={open === 'email'} className={secondaryButtonClassName} onClick={() => start('email')}>Change email</button>
      </> : null}
      {children}
    </div>
    {open === 'password' ? <ChangePasswordForm resetEmailAvailable={resetEmailAvailable} onDone={done} onCancel={close} /> : null}
    {open === 'email' ? <ChangeEmailForm currentEmail={email} onDone={done} onCancel={close} /> : null}
    {message ? <p role="status" className={successTextClassName}>{message}</p> : null}
  </>;
}
