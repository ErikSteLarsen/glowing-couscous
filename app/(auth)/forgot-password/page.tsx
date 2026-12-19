import Link from 'next/link';
import { connection } from 'next/server';
import { AuthPageShell, Surface, TopBar, noticeBoxClassNames } from '@/components/ui';
import { passwordResetService } from '@/lib/password-reset-service';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export default async function ForgotPasswordPage() {
  // Email delivery is configured per deployment, so check it at request time.
  await connection();
  if (passwordResetService.isConfigured()) return <ForgotPasswordForm />;

  return (
    <AuthPageShell>
      <TopBar title="Reset your password" align="center" />
      <Surface className="mx-auto w-full max-w-md">
        <div className="space-y-4">
          <p role="status" className={noticeBoxClassNames.info}>
            <span className="block font-medium text-[var(--text)]">Password reset emails aren’t available yet.</span>
            TempoBuilder can’t send you a reset link right now.
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            If you’re still signed in on a device, change your password in{' '}
            <Link href="/profile#account" className="font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2">Profile → Account</Link>.
          </p>
          <p className="text-sm text-[var(--text-secondary)]">Otherwise, contact the person who invited you to TempoBuilder.</p>
        </div>
        <p className="mt-5 text-center text-sm text-[var(--text-secondary)]">
          Remembered it? <Link href="/login" className="font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2">Sign in</Link>
        </p>
      </Surface>
    </AuthPageShell>
  );
}
