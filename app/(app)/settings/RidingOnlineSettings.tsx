'use client';

import { useState } from 'react';
import { OnlineChoice, saveTogetherSettings } from '@/components/ride/together/OnlineChoice';
import { Surface, sectionHeadingClassName } from '@/components/ui';
import type { TogetherSettings } from '@/lib/ride-together/settings';

export function RidingOnlineSettings({ settings: initial, suggestedName }: { settings: TogetherSettings; suggestedName: string }) {
  const [settings, setSettings] = useState(initial);
  const [saved, setSaved] = useState(false);
  return (
    <Surface id="riding-online" className="space-y-3">
      <h2 className={sectionHeadingClassName}>Riding online</h2>
      <OnlineChoice settings={settings} suggestedName={suggestedName}
        onSave={async (next) => {
          setSaved(false);
          const problem = await saveTogetherSettings(next);
          if (problem === null) {
            setSettings(next);
            setSaved(true);
          }
          return problem;
        }} />
      <p role="status" className="text-xs text-[var(--text-muted)] empty:hidden">{saved ? 'Saved.' : null}</p>
    </Surface>
  );
}
