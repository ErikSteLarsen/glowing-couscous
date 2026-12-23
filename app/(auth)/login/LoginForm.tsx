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
  successTextClassName,
  AuthPageShell,
  Surface,
  TopBar,
} from '@/components/ui';
import { readAuthCallbackUrl } from '@/lib/auth-callback';
import { GoogleSignInSection } from '@/components/GoogleSignInSection';

export function LoginForm({ resetEmailAvailable }: { resetEmailAvailable: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const passwordChanged = useSyncExternalStore(subscribeToNothing, readPasswordChangedNotice, () => false);
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const router = useRouter();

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
          setError('This email already has a Tempo password. Sign in with it, then choose Connect Google under Profile → Account.');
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
    const callbackUrl = readAuthCallbackUrl();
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
            {resetEmailAvailable ? (
              <p className="mt-2 flex justify-end text-sm">
                <Link href="/forgot-password" className={`inline-flex items-center rounded-sm font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2 max-md:min-h-11 ${buttonFocusClassName}`}>Forgot password?</Link>
              </p>
            ) : null}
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
        <GoogleSignInSection page="login" googleEnabled={googleEnabled} disabled={loading} />
      </Surface>
    </AuthPageShell>
  );
}

const subscribeToNothing = () => () => undefined;

function readPasswordChangedNotice() {
  return new URLSearchParams(window.location.search).get('notice') === 'password-changed';
}
