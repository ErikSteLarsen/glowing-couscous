import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { DesktopGoogleUpdateNotice, useDesktopAppCannotFinishGoogle } from '@/components/DesktopGoogleUpdateNotice';
import { buttonFocusClassName, secondaryButtonClassName } from '@/components/ui';
import { readAuthCallbackUrl } from '@/lib/auth-callback';

export function GoogleSignInSection({ page, googleEnabled, disabled }: {
  page: 'login' | 'signup';
  googleEnabled: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  const needsDesktopUpdate = useDesktopAppCannotFinishGoogle();
  const isLogin = page === 'login';
  const href = isLogin ? '/signup' : '/login';

  return (
    <>
      {googleEnabled && (
        <>
          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <span className="text-xs text-[var(--text-muted)]">or</span>
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>
          {needsDesktopUpdate ? (
            <DesktopGoogleUpdateNotice alternative={isLogin
              ? 'Until then, sign in with your email and password.'
              : 'Until then, create your account with email and password.'} />
          ) : (
            <button
              onClick={() => signIn('google', { callbackUrl: readAuthCallbackUrl() ?? '/' })}
              disabled={disabled}
              className={`${secondaryButtonClassName} w-full max-md:min-h-11`}
            >
              Continue with Google
            </button>
          )}
        </>
      )}
      <p className={isLogin
        ? 'mt-5 flex flex-wrap items-center justify-center gap-x-1 text-sm text-[var(--text-secondary)]'
        : 'mt-5 text-center text-sm text-[var(--text-secondary)]'}>
        {isLogin ? 'No account?' : 'Already have an account?'}{' '}
        <a
          href={href}
          onClick={(event) => {
            const callbackUrl = readAuthCallbackUrl();
            if (!callbackUrl) return;
            event.preventDefault();
            router.push(`${href}?callbackUrl=${encodeURIComponent(callbackUrl)}`);
          }}
          className={isLogin
            ? `inline-flex items-center rounded-sm font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2 max-md:min-h-11 ${buttonFocusClassName}`
            : 'font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2'}
        >
          {isLogin ? 'Sign up' : 'Sign in'}
        </a>
      </p>
    </>
  );
}
