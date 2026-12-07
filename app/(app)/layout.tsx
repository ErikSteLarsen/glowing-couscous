import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { TimeZoneSync } from '@/components/TimeZoneSync';
import { getCurrentUser } from '@/lib/auth-session';
import { isAdminEmail } from '@/lib/admin';

export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  if (!user) redirect('/login');

  return (
    <AppShell user={{ name: user.name, email: user.email, isAdmin: isAdminEmail(user.email) }}>
      <TimeZoneSync />
      {children}
    </AppShell>
  );
}
