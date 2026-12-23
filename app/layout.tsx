import { PUBLIC_SITE_URL } from '@/lib/public-site';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { pairedTrainerBootScript } from '@/lib/ride/paired-trainer-key';
import { workspaceThemeScript } from '@/lib/workspace-theme';
import './monolith.css';
import './ride-landing.css';
import { InlineScript } from '@/components/InlineScript';
import { DevSimGate } from '@/components/DevSimGate';
import { SessionProviderWrapper } from '@/components/SessionProviderWrapper';

// Self-hosted so builds never depend on reaching Google Fonts (SIL Open Font License).
const instrumentSans = localFont({
  src: './fonts/InstrumentSans-latin-variable.woff2',
  variable: '--font-body',
  weight: '400 600',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'sans-serif'],
});

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_URL),
  applicationName: 'Tempo',
  title: { default: 'Tempo', template: '%s – Tempo' },
  description: 'Ride structured workouts on your smart trainer.',
};

export const viewport: Viewport = {
  themeColor: '#0B0F15',
  colorScheme: 'light dark',
  viewportFit: 'cover',
};


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Runs while <head> parses, so the theme is set before first paint. */}
        <InlineScript html={`${workspaceThemeScript};${pairedTrainerBootScript}`} />
      </head>
      <body className={instrumentSans.variable}>
        <DevSimGate><SessionProviderWrapper>{children}</SessionProviderWrapper></DevSimGate>
      </body>
    </html>
  );
}
