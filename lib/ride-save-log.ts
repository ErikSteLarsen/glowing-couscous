import { stackFrames } from './stack-frames.ts';

/**
 * One JSON line for Vercel's runtime logs when saving a ride or writing its online copy fails and the error is caught,
 * so `onRequestError` never sees it. Name, code and stack frames only: a message can repeat what the ride holds.
 */
export function logRideSaveFailure(error: unknown, at: { method: string; routePath: string } | { step: string }) {
  const record = typeof error === 'object' && error !== null ? error as Record<string, unknown> : {};
  console.error(JSON.stringify({
    event: 'ride_save_failed',
    name: error instanceof Error ? error.name : typeof error,
    code: typeof record.code === 'string' || typeof record.code === 'number' ? record.code : undefined,
    frames: stackFrames(error),
    ...at,
  }));
}
