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
            <li><strong className="text-[var(--text)]">Your account:</strong> email address, name, and a hashed password. If you use Google sign-in, we also store your Google account ID and the sign-in tokens Google returns. We never see your Google password.</li>
            <li><strong className="text-[var(--text)]">Your latest sign-in:</strong> we keep the time of your most recent sign-in and use it with account and workout totals to report overall usage to the app administrator.</li>
            <li><strong className="text-[var(--text)]">Your training:</strong> workouts, plans, calendar sessions, notes, and the results you record.</li>
            <li><strong className="text-[var(--text)]">Your activities:</strong> rides recorded in TempoBuilder and files you import, including power, heart rate, cadence, speed, and time.</li>
            <li><strong className="text-[var(--text)]">Feedback you send:</strong> your message and the page you sent it from, with your name and email.</li>
            <li><strong className="text-[var(--text)]">Strava, if you connect it:</strong> access tokens, which are stored encrypted, and the activities you import from Strava or send to it.</li>
          </ul>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Why</h2>
          <p>We use this data only to run TempoBuilder for you: to sign you in, show your plans and history, analyze your workouts, and sync with Strava when you ask it to. We may also use it to fix problems you report.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>What we don’t do</h2>
          <p>We don’t sell your data or use it for advertising. We don’t run ads or use third-party analytics. The only cookies are the ones that keep you signed in and remember your settings.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Who else handles it</h2>
          <p>TempoBuilder runs on Vercel (hosting) and Neon (database). Google sees your sign-in when you choose Continue with Google. Strava receives what you send to it. If you play a YouTube video during a ride, YouTube’s own privacy terms apply.</p>
          <p>When AI features are turned on, drafting a workout or interpreting an imported run sends that workout’s details to an AI model provider, without your name or email. They are only used to give you the result.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Sharing</h2>
          <p>Workouts and training plans are private unless you share them. Anyone with a share link can see that workout until you turn the link off.</p>
          <p>When you make a workout or training plan public, every signed-in TempoBuilder athlete can see it in Community and save their own copy: its title, description or notes, and blocks, with your first name and last initial. Making a plan public also makes its workouts public. You can make them private again at any time; copies others already saved stay theirs.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Deleting your account</h2>
          <p>Go to <Link href="/profile#account" className={linkClassName}>Profile → Account</Link> and choose Delete account. This deletes your account, training, activities, feedback, and Strava connection. Workouts you shared stay available through their links, without your name, unless you turned the links off first.</p>
        </section>
        <section className="space-y-2">
          <h2 className={sectionHeadingClassName}>Contact</h2>
          <p>Questions or requests: <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClassName}>{SUPPORT_EMAIL}</a>.</p>
        </section>
      </div>
    </PageShell>
  );
}
