import type { Instrumentation } from 'next';

/**
 * Logs every server error as one JSON line for Vercel's runtime logs. Only the
 * route template and allowlisted error fields are logged: request paths can
 * carry bearer tokens (share links) and messages can repeat user input.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const record = typeof error === 'object' && error !== null ? error as Record<string, unknown> : {};
  const name = error instanceof Error ? error.name : typeof error;
  console.error(JSON.stringify({
    event: 'server_error',
    name,
    code: typeof record.code === 'string' || typeof record.code === 'number' ? record.code : undefined,
    digest: typeof record.digest === 'string' ? record.digest : undefined,
    // Stack frames only (file and line); the first line would repeat the message.
    frames: error instanceof Error ? error.stack?.split('\n').slice(1, 8).map((line) => line.trim()) : undefined,
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
  }));
};
