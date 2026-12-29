import type { RealRouteId } from '@/lib/ride/real-routes';

/** A download that has given nothing for this long is given up. A slow one goes on as long as data comes. */
export const STALL_MS = 30_000;
/** Seconds between tries for an open course: longer after each failure, up to the last. */
const RETRY_SEC = [5, 10, 20, 40, 60];

const maps = new Map<RealRouteId, Promise<string>>();

async function download(id: RealRouteId): Promise<string> {
  const stalled = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const expect = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stalled.abort(new Error(`The map of ${id} stopped arriving`)), STALL_MS);
  };
  expect();
  try {
    const response = await fetch(`/courses/${id}.json`, { signal: stalled.signal });
    if (!response.ok) throw new Error(`The map of ${id} did not load (${response.status})`);
    const watched = response.body!.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        expect();
        controller.enqueue(chunk);
      },
    }));
    return await new Response(watched).text();
  } finally {
    clearTimeout(timer!);
  }
}

/** The map file of a ride on real streets, downloaded once and kept as text, so the course also opens without a connection. */
export function loadTownMap(id: RealRouteId): Promise<string> {
  const known = maps.get(id);
  if (known) return known;
  const map = download(id).catch((error: unknown) => {
    maps.delete(id);
    throw error;
  });
  maps.set(id, map);
  return map;
}

/** Resolves after `ms`, or sooner when the browser is back online or `signal` aborts. */
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener('online', done);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    window.addEventListener('online', done);
    signal.addEventListener('abort', done);
  });
}

/** The map for an open course: a failed download is tried again until it arrives or `signal` closes the course. */
export async function awaitTownMap(id: RealRouteId, signal: AbortSignal): Promise<string> {
  for (let tries = 0; ; tries++) {
    try {
      const text = await loadTownMap(id);
      signal.throwIfAborted();
      return text;
    } catch (error) {
      signal.throwIfAborted();
      console.warn(error);
    }
    await pause(RETRY_SEC[Math.min(tries, RETRY_SEC.length - 1)] * 1000, signal);
    signal.throwIfAborted();
  }
}
