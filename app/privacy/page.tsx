import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { PageShell, TopBar, sectionHeadingClassName } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What Tempo stores, why, and how to delete your account.',
};

const SUPPORT_EMAIL = 'erikstelarsen@outlook.com';
const linkClassName = 'font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2';

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <PageShell size="narrow">
        <TopBar title="Privacy" description="Tempo Ride is a small training app. This page explains what it stores and why. Last updated 23 December 2026." />
        <div className="space-y-7 text-sm leading-relaxed text-[var(--text-secondary)]">
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>What we store</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong className="text-[var(--text)]">Your account:</strong> email address, name, and a hashed password. If you use Google sign-in, we also store your Google account ID and the sign-in tokens Google returns. We never see your Google password.</li>
              <li><strong className="text-[var(--text)]">Your latest sign-in:</strong> we keep the time of your most recent sign-in and use it with account and workout totals to report overall usage to the app administrator.</li>
              <li><strong className="text-[var(--text)]">Your profile:</strong> FTP, threshold heart rate and max heart rate.</li>
              <li><strong className="text-[var(--text)]">Your workouts:</strong> workouts you save or make public, with their notes.</li>
              <li><strong className="text-[var(--text)]">Your rides:</strong> Ride recordings may include power, heart rate, cadence, speed, and time. Block timer results include completion and workout duration.</li>
              <li><strong className="text-[var(--text)]">Feedback you send:</strong> your message and the page you sent it from, with your name and email.</li>
              <li><strong className="text-[var(--text)]">Strava, if you connect it:</strong> access tokens, which are stored encrypted. We use them only to upload the rides you choose.</li>
            </ul>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Why</h2>
            <p>We use this data only to run Tempo for you: to sign you in, show your workouts and rides, and upload rides to Strava when you ask. We may also use it to fix problems you report.</p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>What we don’t do</h2>
            <p>We don’t sell your data or use it for advertising. We don’t run ads or use third-party analytics. The only cookies are the ones that keep you signed in and remember your settings.</p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Who else handles it</h2>
            <p>Tempo Ride runs on Vercel (hosting) and Neon (database). Google sees your sign-in when you choose Continue with Google. Strava receives what you send to it. If you play a YouTube video during a ride, YouTube’s own privacy terms apply.</p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Sharing</h2>
            <p>When you make a workout public, every signed-in Tempo athlete can see it in Community and save their own copy: its title, notes, and blocks, with your first name and last initial. You can make it private again at any time; copies others already saved stay theirs.</p>
          </section>
          {process.env.RIDE_TOGETHER_URL && (
            <section className="space-y-2">
              <h2 className={sectionHeadingClassName}>Riding online</h2>
              <p>You are offline until you choose Online. While you ride online, others on the same course see the name you chose, your rider’s appearance, your position and speed, and your power if you allow it. Signed-in athletes who are online can also see your name in the list of who rides a course, and can ask to ride with you; you choose whether to accept. They never see your email address, weight or heart rate. Positions pass through Cloudflare while you ride and are not kept afterwards. You can go offline at any time.</p>
            </section>
          )}
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Deleting your account</h2>
            <p>Go to <Link href="/profile#account" className={linkClassName}>Profile → Account</Link> and choose Delete account. This deletes your account, training, activities, feedback, and Strava connection. Copies other athletes saved from Community stay in their accounts.</p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Contact</h2>
            <p>Questions or requests: <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClassName}>{SUPPORT_EMAIL}</a>.</p>
          </section>
        </div>
      </PageShell>
    </>
  );
}
