'use client';

import { AlertDialog, AlertDialogTrigger } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getProviders, signIn, signOut } from 'next-auth/react';
import { clearClientRecovery, loadSignedOutDocument } from '@/lib/client-recovery-cleanup';
import { SignOutButton } from '@/components/SignOutButton';
import { AccountDeletionControls } from '@/components/AccountDeletionControls';
import { AccountCredentials } from '@/components/AccountCredentialsForms';
import { DesktopGoogleUpdateNotice, useDesktopAppCannotFinishGoogle } from '@/components/DesktopGoogleUpdateNotice';
import { dangerTextClassName, secondaryButtonClassName, sectionHeadingClassName } from '@/components/ui';

type Controls = { email: string; hasPassword: boolean; providers: string[]; strava: { connected: boolean; athleteName: string | null } };

export function AccountControls({ userId, controls, resetEmailAvailable }: { userId: number; controls: Controls; resetEmailAvailable: boolean }) {
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [googleAvailable, setGoogleAvailable] = useState(false);
  const hasGoogle = controls.providers.includes('google');
  const desktopNeedsUpdateForGoogle = useDesktopAppCannotFinishGoogle();
  const canConnectGoogle = !hasGoogle && googleAvailable;

  useEffect(() => {
    if (hasGoogle) return;
    let active = true;
    getProviders().then((providers) => { if (active) setGoogleAvailable(Boolean(providers?.google)); }).catch(() => undefined);
    return () => { active = false; };
  }, [hasGoogle]);

  async function endSessions() {
    setPending(true); setError('');
    let revoked = false;
    try {
      const response = await fetch('/api/account/sessions', { method: 'DELETE' });
      if (!response.ok) throw new Error('request failed');
      revoked = true;
      clearClientRecovery(userId);
      await signOut({ redirect: false });
      loadSignedOutDocument('/login');
    } catch {
      if (revoked) { loadSignedOutDocument('/login'); return; }
      setPending(false); setError('Could not sign out everywhere. Try again.');
    }
  }

  return <section aria-labelledby="account-heading" className="mt-8 space-y-5 border-t border-[var(--border)] pt-6">
    <div><h2 id="account-heading" className={sectionHeadingClassName}>Account</h2><p className="mt-2 text-sm text-[var(--text-secondary)]">How you sign in, and which apps are connected to your account.</p></div>
    <dl className="space-y-4 text-sm">
      <div><dt className="text-[var(--text-secondary)]">Email</dt><dd className="mt-1 break-all">{controls.email}</dd></div>
      <div><dt className="text-[var(--text-secondary)]">Sign-in methods</dt><dd className="mt-1">{[...(controls.hasPassword ? ['Email and password'] : []), ...controls.providers.map((provider) => provider === 'google' ? 'Google' : provider)].join(', ') || 'None'}</dd></div>
      <div><dt className="text-[var(--text-secondary)]">Strava</dt><dd className="mt-1">{controls.strava.connected ? `Connected${controls.strava.athleteName ? ` as ${controls.strava.athleteName}` : ''}` : 'Not connected'}</dd></div>
    </dl>
    <AccountCredentials email={controls.email} hasPassword={controls.hasPassword} resetEmailAvailable={resetEmailAvailable}>
      {canConnectGoogle && !desktopNeedsUpdateForGoogle ? <button type="button" className={secondaryButtonClassName} onClick={() => signIn('google', { redirectTo: '/profile#account' }, { prompt: 'select_account' })}>Connect Google</button> : null}
      <Link href="/settings#connections" className={secondaryButtonClassName}>Manage Strava access</Link>
    </AccountCredentials>
    {canConnectGoogle && desktopNeedsUpdateForGoogle ? <DesktopGoogleUpdateNotice alternative="Or connect Google from TempoBuilder in your web browser." /> : null}
    {canConnectGoogle && !desktopNeedsUpdateForGoogle ? <p className="text-sm text-[var(--text-secondary)]">Connect Google to sign in with it, here and in the desktop app. You can use any Google account; your password keeps working.</p> : null}
    <div className="flex flex-wrap items-start gap-3">
      <SignOutButton />
      <AlertDialog open={confirmSignOut} onOpenChange={(open) => { if (!pending) setConfirmSignOut(open); }}>
        <AlertDialogTrigger className={secondaryButtonClassName}>Sign out everywhere</AlertDialogTrigger>
        <ConfirmationDialogContent
          title="Sign out on all devices?"
          description="Unsaved changes on this device will be deleted."
          cancelLabel="Cancel"
          confirmLabel={pending ? 'Signing out everywhere…' : 'Sign out everywhere'}
          pending={pending}
          error={error}
          onConfirm={endSessions}
        />
      </AlertDialog>
    </div>
    <p className="text-sm text-[var(--text-secondary)]">Signing out deletes unsaved changes on this device. Sign out everywhere also signs out your other devices the next time they open TempoBuilder.</p>
    {error && !confirmSignOut ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
    <AccountDeletionControls userId={userId} email={controls.email} hasPassword={controls.hasPassword} hasGoogle={controls.providers.includes('google')} />
  </section>;
}
