export function isCrossOriginApiMutation(request: Pick<Request, 'method' | 'headers'>, origin: string) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return false;

  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') return true;

  const source = request.headers.get('origin');
  return source !== null && source !== origin;
}
