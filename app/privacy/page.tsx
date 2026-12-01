import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell, TopBar, sectionHeadingClassName } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What TempoBuilder stores, why, and how to delete your account.',
};

const SUPPORT_EMAIL = 'erikstelarsen@outlook.com';
const linkClassName = 'font-medium text-[var(--brand)] underline-offset-4 hover:underline';

export default function PrivacyPage() {
  return (
    <PageShell size="narrow">
      <TopBar title="Privacy" description="TempoBuilder is a small training app. This page explains what it stores and why. Last updated 1 December 2026." />
      <div className="space-y-7 text-sm leading-relaxed text-[var(--text-secondary)]">
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>What we store</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><strong className="text-[var(--text)]">Your account:</strong> email address, name, and a hashed password. If you use Google sign-in, we also store your Google account ID. We never see your Google password.</li>
            <li><strong className="text-[var(--text)]">Your training:</strong> workouts, plans, calendar sessions, notes, and the results you record.</li>
            <li><strong className="text-[var(--text)]">Your activities:</strong> rides recorded in TempoBuilder and files you import, including power, heart rate, cadence, speed, and time.</li>
            <li><strong className="text-[var(--text)]">Strava, if you connect it:</strong> access tokens, which are stored encrypted, and the activities you import from Strava or send to it.</li>
          </ul>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Why</h2>
          <p>We use this data only to run TempoBuilder for you: to sign you in, show your plans and history, analyze your workouts, and sync with Strava when you ask it to. We may also use it to fix problems you report.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>What we don’t do</h2>
          <p>We don’t sell your data or use it for advertising, and we don’t run ads or tracking analytics. The only cookies are the ones that keep you signed in and remember your settings.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Who else handles it</h2>
          <p>TempoBuilder runs on Vercel (hosting) and Neon (database). Google sees your sign-in when you choose Continue with Google. Strava receives what you send to it. If you play a YouTube video during a ride, YouTube’s own privacy terms apply.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Sharing</h2>
          <p>Workouts are private unless you create a share link. Anyone with the link can see that workout until you turn the link off.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Deleting your account</h2>
          <p>Go to <Link href="/settings" className={linkClassName}>Settings</Link> and choose Delete account. This deletes your account, training, activities, and Strava connection. Workouts you shared stay available through their links, without your name, unless you turned the links off first.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Contact</h2>
          <p>Questions or requests: <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClassName}>{SUPPORT_EMAIL}</a>.</p>
        </section>
      </div>
    </PageShell>
  );
}
