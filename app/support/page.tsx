import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SupportEmail } from '@/components/SupportEmail';
import { PageShell, TopBar, sectionHeadingClassName } from '@/components/ui';

export const metadata: Metadata = { title: 'Support' };

const linkClassName = 'font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2';

export default function SupportPage() {
  return (
    <>
      <SiteHeader />
      <PageShell size="narrow">
        <TopBar title="Support" />
        <div className="space-y-7 text-sm leading-relaxed text-[var(--text-secondary)]">
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Connect Strava</h2>
            <p>Sign in to Tempo and open Settings → Connections. Choose Connect with Strava and approve uploads on Strava. Tempo only sends rides you choose to post.</p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>A ride did not reach Strava</h2>
            <p>Open the saved ride in My activities. Choose Post to Strava to send it. You need a ride with recorded samples.</p>
            <p>If Strava is still processing the ride, wait a minute and choose Check again. If Tempo asks you to reconnect, open Settings → Connections, connect again and retry the post.</p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Disconnect Strava</h2>
            <p>Choose Settings → Connections → Disconnect Strava. You can also remove Tempo in <a className={linkClassName} href="https://www.strava.com/settings/apps">Strava’s app settings</a>. Delete any rides already on Strava there.</p>
            <p><Link href="/privacy#strava" className={linkClassName}>What Tempo sends to Strava and deletes when you disconnect</Link></p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Contact</h2>
            <p>Email <SupportEmail /> with what happened and any error message you saw. Please leave out passwords and access tokens.</p>
          </section>
        </div>
      </PageShell>
    </>
  );
}
