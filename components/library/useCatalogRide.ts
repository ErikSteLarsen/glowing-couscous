'use client';

import { useState } from 'react';
import type { StartSource } from '@/lib/started-workout-service';

type Preparation =
  | { kind: 'idle' | 'pending' }
  | { kind: 'ready'; sessionId: number }
  | { kind: 'error'; message: string };

/** Routes a start request to the catalog or workout service. */

function startUrl(source: StartSource) {
  return source.kind === 'catalog'
    ? `/api/athlete/library/${encodeURIComponent(source.slug)}/ride`
    : `/api/athlete/workouts/${source.id}/start${source.kind === 'replay' ? '?replay=1' : source.kind === 'community' ? '?source=community' : ''}`;
}

/** Opens the workout copy to ride or follow. */
export function useCatalogRide() {
  const [preparation, setPreparation] = useState<Preparation>({ kind: 'idle' });

  async function prepare(source: StartSource): Promise<number | null> {
    if (preparation.kind === 'ready') return preparation.sessionId;
    if (preparation.kind === 'pending') return null;

    setPreparation({ kind: 'pending' });
    try {
      const response = await fetch(startUrl(source), { method: 'POST' });
      const body: { sessionId?: unknown; error?: unknown } | null = await response.json().catch(() => null);
      const sessionId = body?.sessionId;
      if (!response.ok || typeof sessionId !== 'number' || !Number.isSafeInteger(sessionId) || sessionId <= 0) {
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not open this workout. Try again.');
      }
      setPreparation({ kind: 'ready', sessionId });
      return sessionId;
    } catch (error) {
      setPreparation({ kind: 'error', message: error instanceof TypeError || !(error instanceof Error)
        ? 'Could not open this workout. Try again.'
        : error.message });
      return null;
    }
  }

  return { preparation, prepare, reset: () => setPreparation({ kind: 'idle' }) };
}
