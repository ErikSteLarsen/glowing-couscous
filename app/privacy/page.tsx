import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SupportEmail } from '@/components/SupportEmail';
import { PageShell, TopBar, sectionHeadingClassName } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What Tempo stores, why, and how to delete your account.',
};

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
              <li><strong className="text-[var(--text)]">Your latest sign-in:</strong> we keep the time of your most recent sign-in and use it with account and workout totals to report overall usage to the app administrator. The administrator can also see each account’s name, email address, sign-up time and latest sign-in.</li>
              <li><strong className="text-[var(--text)]">Your profile:</strong> FTP, threshold heart rate and max heart rate.</li>
              <li><strong className="text-[var(--text)]">Your workouts:</strong> workouts you save or make public, with their notes.</li>
              <li><strong className="text-[var(--text)]">Your rides:</strong> Ride recordings may include power, heart rate, cadence, speed, and time. Block timer results include completion and workout duration.</li>
              <li><strong className="text-[var(--text)]">Feedback you send:</strong> your message and the page you sent it from, with your name and email.</li>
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
            <p>Tempo Ride runs on Vercel (hosting) and Neon (database). Google sees your sign-in when you choose Continue with Google. Cloudflare carries live rider positions while you ride online. Strava receives what you send to it. If you play a YouTube video during a ride, YouTube’s own privacy terms apply.</p>
          </section>
          <section id="strava" className="space-y-2">
            <h2 className={sectionHeadingClassName}>Strava</h2>
            <p>Connecting is optional. Tempo connects only after you approve it on Strava. We ask only for permission to upload rides. We never read your Strava activities or followers.</p>
            <p>Strava sends your athlete ID and name when you connect. We save them to identify your account. We don’t look up other profile details. We encrypt your access and refresh tokens and store the permissions you granted and when the access token expires.</p>
            <p>When you post a ride, Tempo sends the title, description, a ride ID and the recording. The recording includes the original ride title, time and laps. It can also include distance, speed, elevation, power, heart rate and cadence. We keep the upload ID while Strava processes the ride and the activity ID once it’s posted.</p>
            <p>To stop, choose Settings → Connections → Disconnect Strava in Tempo or remove Tempo in <a className={linkClassName} href="https://www.strava.com/settings/apps">Strava’s app settings</a>. Disconnecting in Tempo immediately deletes the tokens, account details, IDs and posting times we store for Strava. If you revoke access on Strava, we clear them when Strava rejects a token refresh. Your rides stay in Tempo. Rides already on Strava stay there until you delete them there.</p>
            <p>Strava handles what it receives under its <a className={linkClassName} href="https://www.strava.com/legal/privacy">privacy policy</a>. It may collect data about how Tempo uses its service.</p>
            <p>Strava does not make, endorse or sponsor Tempo. Strava gives no warranty for Tempo and is not liable for it.</p>
            <p><Link className={linkClassName} href="/support">Get help with Strava</Link></p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Sharing</h2>
            <p>When you make a workout public, every signed-in Tempo athlete can see it in Community and save their own copy: its title, notes, and blocks, with your first name and last initial. You can make it private again at any time; copies others already saved stay theirs.</p>
          </section>
          {process.env.RIDE_TOGETHER_URL && (
            <section className="space-y-2">
              <h2 className={sectionHeadingClassName}>Riding online</h2>
              <p>You are offline until you choose Online. While you ride online, others on the same course see the name you chose, your rider’s appearance, your position and speed, and your power if you allow it. Signed-in athletes who are online can also see your name in the list of who rides a course, and can ask to ride with you; you choose whether to accept. They never see your email address, weight or heart rate. Chat messages you write are seen, with your name, by everyone online on the same course, and you can delete your own. They are kept only in memory until the last rider leaves the course and are not stored afterwards. Positions pass through Cloudflare while you ride and are not kept afterwards. You can go offline at any time.</p>
            </section>
          )}
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Deleting your account</h2>
            <p>Go to <Link href="/profile#account" className={linkClassName}>Profile → Account</Link> and choose Delete account. This deletes your account, training, activities, feedback, and Strava connection. Copies other athletes saved from Community stay in their accounts.</p>
          </section>
          <section className="space-y-2">
            <h2 className={sectionHeadingClassName}>Contact</h2>
            <p>Anyone can email <SupportEmail /> with questions or to request a copy or deletion of their data. We email you when it’s done.</p>
          </section>
        </div>
      </PageShell>
    </>
  );
}
