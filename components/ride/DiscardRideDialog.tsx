'use client';

import { useRef, useState } from 'react';
import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempo/ConfirmationDialogContent';

export function DiscardRideDialog({ title, online = false, onClose, onDiscard }: {
  title: string;
  /** The ride is listed as kept online: that copy is the one removed. */
  online?: boolean;
  onClose: () => void;
  onDiscard: () => Promise<string | null>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const confirming = useRef(false);

  async function confirm() {
    if (confirming.current) return;
    confirming.current = true;
    setPending(true);
    try {
      const failure = await onDiscard();
      if (failure) setError(failure);
      else onClose();
    } finally {
      confirming.current = false;
      setPending(false);
    }
  }

  return (
    <AlertDialog open onOpenChange={(open, details) => {
      if (confirming.current) details.cancel();
      else if (!open) onClose();
    }}>
      <ConfirmationDialogContent
        title="Discard this unsaved ride?"
        description={online
          ? `This permanently removes the copy of “${title || 'Indoor ride'}” kept online.`
          : `This permanently removes “${title || 'Indoor ride'}” from this device, along with any copy kept online.`}
        cancelLabel="Keep ride"
        confirmLabel={pending ? 'Discarding…' : 'Discard ride'}
        pending={pending}
        error={error}
        onConfirm={() => void confirm()}
      />
    </AlertDialog>
  );
}
