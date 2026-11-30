'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { GetTempoBuilderRideLink } from '@/components/RideAppLaunch';
import { buttonFocusClassName } from '@/components/ui';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';

/** Why Bluetooth can't work here and the fix, in one or two lines. Pass `live={false}` inside a live region that is already mounted. */
export function BluetoothNotice({ blocker, className = '', live = true }: { blocker: BluetoothBlocker; className?: string; live?: boolean }) {
  return (
    <div role={live ? 'status' : undefined} className={`text-[13px] leading-relaxed text-[var(--text-secondary)] ${className}`}>
      <p className="font-medium text-[var(--text)]">{blocker.reason}</p>
      {blocker.fix ? <p><FixText fix={blocker.fix} /></p> : null}
      {blocker.flags.map((flag) => <CopyableFlag key={flag} flag={flag} />)}
    </div>
  );
}

const APP_NAME = 'TempoBuilder Ride app';

/** Links the desktop app's name to its download page. */
function FixText({ fix }: { fix: string }) {
  const at = fix.indexOf(APP_NAME);
  if (at < 0) return fix;
  return <>{fix.slice(0, at)}<GetTempoBuilderRideLink>{APP_NAME}</GetTempoBuilderRideLink>{fix.slice(at + APP_NAME.length)}</>;
}

function CopyableFlag({ flag }: { flag: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <p className="mt-1.5 flex items-center gap-1.5">
      <code className="data min-w-0 break-all rounded-md border border-[var(--border)] bg-[var(--raised)] px-1.5 py-0.5 text-[12px] text-[var(--text)] select-all">{flag}</code>
      <button
        type="button"
        aria-label={copied ? 'Copied' : `Copy ${flag}`}
        className={`grid size-7 shrink-0 place-items-center rounded-md text-[var(--text-muted)] hover:text-[var(--text)] ${buttonFocusClassName}`}
        onClick={() => {
          navigator.clipboard?.writeText(flag).then(() => setCopied(true), () => undefined);
        }}
      >
        {copied ? <Check aria-hidden="true" size={14} /> : <Copy aria-hidden="true" size={14} />}
      </button>
    </p>
  );
}
