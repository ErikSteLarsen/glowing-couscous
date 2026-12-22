import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Customize } from '@/components/customize/Customize';
import { accountService } from '@/lib/account-service';
import { getCurrentUser } from '@/lib/auth-session';

export const metadata: Metadata = { title: 'Customize rider and bike' };

export default async function CustomizePage({ searchParams }: { searchParams: Promise<{ layout?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const account = await accountService.getAccount(user.id, { includeLook: true });
  if (!account?.riderLook) redirect('/login');
  const stage = process.env.NODE_ENV === 'development' && (await searchParams).layout === 'b';
  return <Customize key={user.id} userId={user.id} initial={account.riderLook} stage={stage} />;
}
