'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '@ui-sdk/react/alert-dialog';
import { GetDesktopAppLink, useCanInstallDesktopApp, useMacArchitecture, useRideOs } from '@/components/RideAppLaunch';
import { centeredDialogClassName, compactPrimaryButtonClassName, compactSecondaryButtonClassName, dialogActionsClassName } from '@/components/ui';
import { configuredRideDownloadBase, rideDownloadChoices } from '@/lib/ride/launch';

/** Asks before downloading the installer for this computer. Hidden in the desktop app and where no installer runs, such as phones. */
export function DesktopAppDownload() {
  const [open, setOpen] = useState(false);
  const canInstall = useCanInstallDesktopApp();
  const os = useRideOs();
  const architecture = useMacArchitecture(os);
  const { recommended } = rideDownloadChoices(os ?? 'other', configuredRideDownloadBase(), architecture);
  if (!canInstall) return null;

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger className={`${compactSecondaryButtonClassName} shrink-0 max-md:min-h-11`}>
        <Download aria-hidden="true" size={14} strokeWidth={1.7} />Download the desktop app
      </AlertDialogTrigger>
      <AlertDialogContent className={`${centeredDialogClassName} max-w-lg space-y-4`}>
        <div>
          <AlertDialogTitle className="text-base font-medium text-[var(--text)]">Download the desktop app?</AlertDialogTitle>
          <AlertDialogDescription className="mt-2 text-sm text-[var(--text-secondary)]">
            It has everything on this site and connects to your trainer over Bluetooth.
            {recommended.length > 1 ? ' Choose the version for your computer.' : ''}
          </AlertDialogDescription>
          <p className="mt-2 text-sm"><GetDesktopAppLink>Install steps and other systems</GetDesktopAppLink></p>
        </div>
        <div className={`${dialogActionsClassName} max-md:flex-col`}>
          <AlertDialogClose className={`${compactSecondaryButtonClassName} max-md:order-last max-md:min-h-11`}>Cancel</AlertDialogClose>
          {recommended.map((download) => (
            <a key={download.id} href={download.url} className={`${compactPrimaryButtonClassName} max-md:min-h-11`} onClick={() => setOpen(false)}>
              <Download aria-hidden="true" size={14} strokeWidth={1.7} />{download.label}
            </a>
          ))}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
