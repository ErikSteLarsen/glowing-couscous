import type { ReactNode } from 'react';
import { TabsPanel } from '@ui-sdk/react/tabs';
import { swatch } from '@/lib/ride/rider-look';
import { getSwitchOptionClassName } from '@/components/ui';
import { Choices, names, parts, TabBar, type Editor } from './Choices';

export function StageLayout({ editor, preview }: { editor: Editor; preview: ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 h-[32dvh] min-h-48 bg-[var(--background)] md:h-[clamp(18rem,44dvh,34rem)]">
        {preview}
      </div>
      <div className="mx-auto max-w-3xl">
        <div className="mx-auto max-w-xs"><TabBar tab={editor.tab} /></div>
        <TabsPanel value={editor.tab}>
          <div role="group" aria-label="Part" className="my-3 grid grid-cols-3 gap-1 border-b border-[var(--border)] pb-3 md:flex md:justify-center">
            {parts[editor.tab].map(part => (
              <button key={part} aria-pressed={part === editor.part} onClick={() => editor.select(part)}
                className={`${getSwitchOptionClassName(part === editor.part)} min-h-11! gap-2 whitespace-normal! px-1! md:px-4!`}>
                {part !== 'body' && part !== 'rearWheel' && part !== 'frontWheel' && (
                  <span aria-hidden className="size-3 shrink-0 rounded-full border border-[var(--text-muted)]"
                    style={{ backgroundColor: swatch(part, editor.look[part]).hex }} />
                )}
                {part === 'wheelLettering' ? 'Lettering' : names[part]}
              </button>
            ))}
          </div>
          <div className="mx-auto max-w-sm"><Choices part={editor.part} editor={editor} /></div>
        </TabsPanel>
      </div>
    </div>
  );
}
