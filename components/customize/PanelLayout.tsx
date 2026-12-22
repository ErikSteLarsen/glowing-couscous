import type { ReactNode } from 'react';
import { TabsPanel } from '@ui-sdk/react/tabs';
import { Choices, parts, TabBar, type Editor } from './Choices';

export function PanelLayout({ editor, preview }: { editor: Editor; preview: ReactNode }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_26rem] lg:gap-10">
      <div className="sticky top-0 z-10 h-[clamp(12rem,34dvh,24rem)] bg-[var(--background)] lg:top-4 lg:h-[clamp(24rem,calc(100dvh-13rem),41rem)]">
        {preview}
      </div>
      <div className="min-w-0">
        <TabBar tab={editor.tab} />
        <TabsPanel value={editor.tab} className="divide-y divide-[var(--border)]">
          {parts[editor.tab].map(section => (
            <div key={section[0]} className="space-y-3 py-3 lg:py-3.5">
              {section.filter(part => part !== 'hair' || editor.look.body === 'female').map(part => <Choices key={part} part={part} editor={editor} />)}
            </div>
          ))}
        </TabsPanel>
      </div>
    </div>
  );
}
