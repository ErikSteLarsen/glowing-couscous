/**
 * True for a browser write from another site. Compares the Origin with the host the
 * browser addressed (not the request URL, which Auth.js rewrites to AUTH_URL).
 */
export function isCrossOriginApiMutation(request: Pick<Request, 'method' | 'headers'>) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return false;

  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site') return true;

  const source = request.headers.get('origin');
  if (source === null) return site === 'same-site';

  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  try {
    return host === null || new URL(source).host !== host;
  } catch {
    return true;
  }
}
