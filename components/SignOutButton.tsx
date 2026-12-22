'use client';

import { useState } from 'react';
import { signOut, useSession } from 'next-auth/react';
import { LogOut } from 'lucide-react';
import { parseApplicationUserId } from '@/lib/auth-principal';
import { clearClientRecovery, loadSignedOutDocument } from '@/lib/client-recovery-cleanup';
import { buttonFocusClassName, secondaryButtonClassName } from '@/components/ui';

// A confirmation can close the account popover. Resume the action without relying on its button staying mounted.
export const beforeMenuSignOut = 'tempobuilder-before-menu-sign-out';

type SignOutButtonProps = {
  /** `menu` renders as a sidebar row. */
  variant?: 'button' | 'menu';
  /** Where to go after signing out; build it with `loginPathFor` so the next sign-in returns to the page. */
  signedOutPath?: string;
};

export function SignOutButton({ variant = 'button', signedOutPath = '/login' }: SignOutButtonProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { data: session } = useSession();

  async function handleSignOut() {
    setIsSigningOut(true);
    setErrorMessage('');

    try {
      await signOut({ redirect: false });
      const userId = parseApplicationUserId(session?.user?.id);
      if (userId !== null) clearClientRecovery(userId);
      loadSignedOutDocument(signedOutPath);
    } catch {
      setIsSigningOut(false);
      setErrorMessage('Could not sign out. Try again.');
    }
  }

  if (variant === 'menu') {
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            const event = new CustomEvent(beforeMenuSignOut, { cancelable: true, detail: handleSignOut });
            if (window.dispatchEvent(event)) void handleSignOut();
          }}
          disabled={isSigningOut}
          title="Sign out"
          className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 text-sm text-[var(--nav-muted)] transition-colors control-hover:bg-[var(--nav-active)] control-hover:text-[var(--text)] disabled:opacity-50 md:min-h-9 ${buttonFocusClassName}`}
        >
          <LogOut aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0" />
          <span>{isSigningOut ? 'Signing out…' : 'Sign out'}</span>
        </button>
        {errorMessage ? <p role="alert" className="px-2.5 text-xs text-[var(--status-danger)]">{errorMessage}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleSignOut}
        disabled={isSigningOut}
        className={secondaryButtonClassName}
      >
        {isSigningOut ? 'Signing out…' : 'Sign out'}
      </button>
      {errorMessage ? <p role="alert" className="text-xs text-[var(--status-danger)]">{errorMessage}</p> : null}
    </div>
  );
}
