import type { Metadata } from 'next';
import { PageShell, TopBar } from '@/components/ui';
import { RideDownloadPage } from '@/components/RideDownloadPage';

export const metadata: Metadata = {
  title: 'Download the TempoBuilder desktop app',
  description: 'TempoBuilder for Windows, macOS and Linux: the whole site in its own window, with your Bluetooth trainer.',
};

export default function DownloadPage() {
  return (
    <PageShell size="narrow">
      <TopBar
        title="TempoBuilder for desktop"
        description="All of TempoBuilder in its own window, with trainer control, power, heart rate and cadence over Bluetooth on Windows, macOS and Linux."
      />
      <RideDownloadPage />
    </PageShell>
  );
}
