import type { Instrumentation } from 'next';
import { stackFrames } from './lib/stack-frames.ts';

/**
 * Logs every server error as one JSON line for Vercel's runtime logs. Only the
 * route template and allowlisted error fields are logged: request paths can
 * carry sensitive identifiers and messages can repeat user input.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const record = typeof error === 'object' && error !== null ? error as Record<string, unknown> : {};
  const name = error instanceof Error ? error.name : typeof error;
  console.error(JSON.stringify({
    event: 'server_error',
    name,
    code: typeof record.code === 'string' || typeof record.code === 'number' ? record.code : undefined,
    digest: typeof record.digest === 'string' ? record.digest : undefined,
    frames: stackFrames(error),
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
  }));
};
