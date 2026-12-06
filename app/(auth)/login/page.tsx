'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { getProviders, signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  buttonFocusClassName,
  dangerTextClassName,
  formFieldClassName,
  formLabelClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  successTextClassName,
  AuthPageShell,
  Surface,
  TopBar,
} from '@/components/ui';
import { getSafeCallbackPath } from '@/lib/auth-callback';
import { DesktopGoogleUpdateNotice, useDesktopAppCannotFinishGoogle } from '@/components/DesktopGoogleUpdateNotice';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const passwordChanged = useSyncExternalStore(subscribeToNothing, readPasswordChangedNotice, () => false);
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const router = useRouter();
  const desktopNeedsUpdateForGoogle = useDesktopAppCannotFinishGoogle();

  useEffect(() => {
    let active = true;
    const oauthError = new URLSearchParams(window.location.search).get('error');
    getProviders()
      .then((providers) => {
        if (!active) return;
        setGoogleEnabled(Boolean(providers?.google));
        if (oauthError === 'DesktopOAuthExpired' || oauthError === 'OAuthCallbackError') {
          setError('Google sign-in did not finish. Choose Continue with Google to try again.');
        } else if (oauthError === 'OAuthAccountNotLinked') {
          setError('This email already has a TempoBuilder password. Sign in with it, then choose Connect Google under Profile → Account.');
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    const callbackUrl = readCallbackUrl();
    setLoading(true);
    setError('');
    try {
      const result = await signIn('credentials', { email: email.trim().toLowerCase(), password, redirect: false });
      if (result?.error) {
        setError(result.code === 'rate_limited'
          ? 'Too many sign-in attempts. Wait 15 minutes and try again.'
          : 'That email and password don’t match. Check them and try again.');
        return;
      }
      router.push(callbackUrl ?? '/');
    } catch {
      setError('We couldn’t sign you in. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageShell>
      <TopBar title="Sign in" align="center" />
      <Surface className="mx-auto w-full max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          {passwordChanged && !error ? <p className={successTextClassName} role="status">Your password was changed. Sign in with your new password.</p> : null}
          <div>
            <label htmlFor="login-email" className={formLabelClassName}>Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className={`${formFieldClassName} max-md:min-h-11`}
            />
          </div>
          <div>
            <label htmlFor="login-password" className={formLabelClassName}>Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={`${formFieldClassName} max-md:min-h-11`}
            />
            <p className="mt-2 flex justify-end text-sm">
              <Link href="/forgot-password" className={`inline-flex items-center rounded-sm font-medium text-[var(--brand)] underline-offset-4 hover:underline max-md:min-h-11 ${buttonFocusClassName}`}>Forgot password?</Link>
            </p>
          </div>
          {error && <p className={dangerTextClassName} role="alert">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className={`${primaryButtonClassName} w-full max-md:min-h-11`}
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        {googleEnabled && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[var(--border)]" />
              <span className="text-xs text-[var(--text-muted)]">or</span>
              <div className="h-px flex-1 bg-[var(--border)]" />
            </div>
            {desktopNeedsUpdateForGoogle ? (
              <DesktopGoogleUpdateNotice alternative="Until then, sign in with your email and password." />
            ) : (
              <button
                onClick={() => signIn('google', { callbackUrl: readCallbackUrl() ?? '/' })}
                disabled={loading}
                className={`${secondaryButtonClassName} w-full max-md:min-h-11`}
              >
                Continue with Google
              </button>
            )}
          </>
        )}
        <p className="mt-5 flex flex-wrap items-center justify-center gap-x-1 text-sm text-[var(--text-secondary)]">
          No account?{' '}
           <a
             href="/signup"
             onClick={(event) => {
               const callbackUrl = readCallbackUrl();
               if (!callbackUrl) return;
               event.preventDefault();
               router.push(`/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`);
             }}
             className={`inline-flex items-center rounded-sm font-medium text-[var(--brand)] underline-offset-4 hover:underline max-md:min-h-11 ${buttonFocusClassName}`}
           >
            Sign up
          </a>
        </p>
      </Surface>
    </AuthPageShell>
  );
}

function readCallbackUrl() {
  if (typeof window === 'undefined') return null;
  return getSafeCallbackPath(new URLSearchParams(window.location.search).get('callbackUrl'));
}

const subscribeToNothing = () => () => undefined;

function readPasswordChangedNotice() {
  return new URLSearchParams(window.location.search).get('notice') === 'password-changed';
}
