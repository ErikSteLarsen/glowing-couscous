import type { Metadata } from 'next';
import { SiteHeader } from '@/components/SiteHeader';
import { PageShell, TopBar } from '@/components/ui';
import { RideDownloadPage } from '@/components/RideDownloadPage';

export const metadata: Metadata = {
  title: 'Download the Tempo Ride desktop app',
  description: 'Tempo Ride for Windows, macOS and Linux: the whole site in its own window, with your Bluetooth trainer.',
};

export default function DownloadPage() {
  return (
    <>
      <SiteHeader />
      <PageShell size="narrow">
        <TopBar
          title="Tempo Ride for desktop"
          description="All of Tempo Ride in its own window, with trainer control, power, heart rate and cadence over Bluetooth on Windows, macOS and Linux."
        />
        <RideDownloadPage />
      </PageShell>
    </>
  );
}
