import type { ReactNode } from 'react';
import { LogOut, WifiOff, type LucideIcon } from 'lucide-react';
import type { RideTogether } from './use-ride-together';

/**
 * Leave group and Go offline for this ride, so both are in reach in every ride view. The ride's menu and the phone's
 * controls sheet each draw them their own way.
 */
export function TogetherActions({ together, separated = false, children }: {
  together: RideTogether;
  separated?: boolean;
  children: (label: string, run: () => void, Icon: LucideIcon) => ReactNode;
}) {
  const { state, group, leaveGroup, goOffline } = together;
  if (state === 'stopped' || state === 'replaced') return null;
  return (
    <>
      {separated ? <hr className="my-1.5 border-[var(--border)]" /> : null}
      {group.length > 1 ? children('Leave group', leaveGroup, LogOut) : null}
      {children('Go offline for this ride', goOffline, WifiOff)}
    </>
  );
}
