'use client';

import { AlertDialog, AlertDialogTrigger } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempo/ConfirmationDialogContent';

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/react/dialog';
import { StravaConnectButton, StravaPlacesCount, StravaPrivacyNote, stravaIsFull } from '@/components/StravaConnectButton';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { centeredDialogClassName, Surface, dangerButtonClassName, dangerTextClassName, secondaryButtonClassName, sectionHeadingClassName, successTextClassName } from '@/components/ui';
import type { StravaConnectionSummary } from '@/lib/strava-service';

const oauthNotices: ReadonlyMap<string, string> = new Map([
  ['connected', 'Strava is connected. You can upload your saved rides.'],
  ['connected:revoke-error', 'Strava is connected. Tempo couldn’t confirm that your previous Strava account was unlinked.'],
  ['cancelled', 'You cancelled connecting Strava.'],
  ['error:state', 'The Strava sign-in timed out. Try connecting again.'],
  ['error:account-linked', 'That Strava account is already linked to another Tempo account.'],
  ['error:full', 'Every Strava place is taken right now, so Strava isn’t connected.'],
  ['error:connect', 'Could not connect Strava. Try again.'],
  ['error:authorization', 'Could not connect Strava. Try again.'],
]);

type DisconnectFeedback =
  | { error: string }
  | { notice: string; providerRevoked: boolean };

export function StravaConnectionSettings({
  connected,
  canConnect,
  athleteName,
  places,
  oauthResult,
}: StravaConnectionSummary & { oauthResult?: string }) {
  const router = useRouter();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [feedback, setFeedback] = useState<DisconnectFeedback | null>(null);
  const disconnected = feedback && 'notice' in feedback;
  const isConnected = connected && !disconnected;
  const status = isConnected
    ? athleteName ? `Connected as ${athleteName}` : 'Connected'
    : canConnect ? 'Not connected' : 'Not available right now';
  const oauthNotice = oauthNotices.get(oauthResult ?? '');
  const previousRevocationFailed = oauthResult === 'connected:revoke-error';

  async function disconnect() {
    setDisconnecting(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/strava/connection', { method: 'DELETE' });
      const result: { error?: string; providerRevoked?: boolean } = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not disconnect Strava.');
      setFeedback({
        notice: 'Strava disconnected.',
        providerRevoked: result.providerRevoked !== false,
      });
      setConfirmDisconnect(false);
      router.refresh();
    } catch (error) {
      setFeedback({ error: error instanceof Error ? error.message : 'Could not disconnect Strava. Try again.' });
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <Surface id="connections" className="scroll-mt-20 space-y-3">
      <h2 className={sectionHeadingClassName}>Connections</h2>
      <Dialog defaultOpen={Boolean(oauthNotice)} onOpenChange={(_, details) => {
        if (disconnecting) details.cancel();
      }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Strava</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{status}</p>
            <StravaPlacesCount places={places} connected={isConnected} className="mt-2" />
          </div>
          <DialogTrigger className={`${secondaryButtonClassName} max-md:min-h-11`}>Manage Strava</DialogTrigger>
        </div>
        <DialogContent className={`${centeredDialogClassName} max-w-md space-y-4`}>
          <div>
            <DialogTitle className={sectionHeadingClassName}>Strava connection</DialogTitle>
            <DialogDescription className="mt-1 text-sm text-[var(--text-secondary)]">{status}</DialogDescription>
          </div>
          {oauthNotice && !disconnected ? <p role="status" className="text-sm">{oauthNotice}</p> : null}
          {!confirmDisconnect && feedback && 'error' in feedback ? <p role="alert" className={dangerTextClassName}>{feedback.error}</p> : null}
          {feedback && 'notice' in feedback ? <p role="status" className={successTextClassName}>{feedback.notice}</p> : null}
          {previousRevocationFailed || (feedback && 'providerRevoked' in feedback && !feedback.providerRevoked) ? (
            <p className="text-sm text-[var(--text-secondary)]">
              Tempo couldn’t confirm that Strava removed its access. <a href="https://www.strava.com/settings/apps" target="_blank" rel="noreferrer" className="text-[var(--brand)] underline underline-offset-2 hover:text-[var(--text)]">Remove Tempo in your Strava settings</a>.
            </p>
          ) : null}
          <StravaPlacesCount places={places} connected={isConnected} />
          {isConnected ? (
            <AlertDialog open={confirmDisconnect} onOpenChange={(open) => { if (!disconnecting) setConfirmDisconnect(open); }}>
              <AlertDialogTrigger className={`${dangerButtonClassName} max-md:min-h-11`}>Disconnect Strava</AlertDialogTrigger>
              <ConfirmationDialogContent
                title="Disconnect Strava?"
                description="Tempo forgets which rides you posted. The rides stay in Tempo and on Strava. You can reconnect any time."
                cancelLabel="Cancel"
                confirmLabel={disconnecting ? 'Disconnecting…' : 'Disconnect Strava'}
                pending={disconnecting}
                error={feedback && 'error' in feedback ? feedback.error : undefined}
                onConfirm={disconnect}
              />
            </AlertDialog>
          ) : canConnect && !stravaIsFull(places) ? (
            <div className="space-y-2">
              <StravaConnectButton href="/api/strava/connect" />
              <StravaPrivacyNote />
            </div>
          ) : null}
          <div className="flex justify-end">
            <DialogClose className={`${secondaryButtonClassName} max-md:min-h-11`} disabled={disconnecting}>Close</DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </Surface>
  );
}
