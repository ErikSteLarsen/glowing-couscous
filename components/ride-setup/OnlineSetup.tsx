'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { OnlineChoice, saveTogetherSettings } from '@/components/ride/together/OnlineChoice';
import { setupPath, type SetupPage } from '@/lib/ride/setup-steps';
import type { TogetherSettings } from '@/lib/ride-together/settings';

export function OnlineSetup({ settings, chosen, suggestedName, next, skip }: {
  settings: TogetherSettings;
  chosen: boolean;
  suggestedName: string;
  next: SetupPage;
  skip: ReactNode;
}) {
  const router = useRouter();
  return (
    <div className="ride-setup__panel ride-glass !p-4">
      <OnlineChoice settings={settings} chosen={chosen} suggestedName={suggestedName} onSave={saveTogetherSettings}
        submitLabel="Save and continue" secondary={skip}
        onSaved={() => { router.refresh(); router.push(setupPath(next)); }} />
    </div>
  );
}
