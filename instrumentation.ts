import type { Instrumentation } from 'next';

/**
 * Logs every server error as one JSON line for Vercel's runtime logs.
 * Headers and query strings are left out because they can carry cookies or
 * one-time tokens such as password-reset links.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const details = error instanceof Error ? error : null;
  console.error(JSON.stringify({
    event: 'server_error',
    message: details?.message ?? String(error),
    digest: typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : undefined,
    stack: details?.stack?.split('\n').slice(0, 8).join('\n'),
    method: request.method,
    path: request.path.split('?')[0],
    routePath: context.routePath,
    routeType: context.routeType,
  }));
};
