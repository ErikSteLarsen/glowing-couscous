import { after, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { awaitTownMap, loadTownMap, STALL_MS } from '../components/ride/entertainment/course/town-map.ts';

/** Lets the download's promises run; the clock itself only moves by `mock.timers.tick`. */
async function settle() {
  for (let i = 0; i < 20; i++) await new Promise(setImmediate);
}

/** Answers each request with the next of `answers`; the last one repeats. */
function server(...answers: Array<(signal: AbortSignal) => Promise<Response>>) {
  let asked = 0;
  mock.method(globalThis, 'fetch', (_url: string, { signal }: RequestInit) => answers[Math.min(asked++, answers.length - 1)](signal!));
  return () => asked;
}

const down = () => Promise.reject(new TypeError('Failed to fetch'));
const map = async () => new Response('{"map":1}');

beforeEach(() => {
  mock.restoreAll();
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout'] });
  mock.method(console, 'warn', () => undefined);
  Object.assign(globalThis, { window: new EventTarget() });
});
after(() => Reflect.deleteProperty(globalThis, 'window'));

test('a failed map download is tried again, waiting longer each time', async () => {
  const asked = server(down, down, map);
  const text = awaitTownMap('asker', new AbortController().signal);
  await settle();
  assert.equal(asked(), 1);
  mock.timers.tick(5_000);
  await settle();
  assert.equal(asked(), 2);
  mock.timers.tick(9_999);
  await settle();
  assert.equal(asked(), 2);
  mock.timers.tick(1);
  assert.equal(await text, '{"map":1}');
});

test('the map is asked for again as soon as the browser is back online', async () => {
  const asked = server(down, map);
  const text = awaitTownMap('sande', new AbortController().signal);
  await settle();
  window.dispatchEvent(new Event('online'));
  assert.equal(await text, '{"map":1}');
  assert.equal(asked(), 2);
});

test('closing the course ends the retries', async () => {
  const asked = server(down);
  const course = new AbortController();
  const text = awaitTownMap('svelvik', course.signal);
  const ended = assert.rejects(text, { name: 'AbortError' });
  await settle();
  course.abort();
  await ended;
  window.dispatchEvent(new Event('online'));
  mock.timers.tick(600_000);
  await settle();
  assert.equal(asked(), 1);
});

test('a download that stops arriving is given up, a slow one is not', async () => {
  let send!: (part: string | null) => void;
  server(async (signal) => new Response(new ReadableStream({
    start(body) {
      send = (part) => part === null ? body.close() : body.enqueue(new TextEncoder().encode(part));
      signal.addEventListener('abort', () => body.error(signal.reason));
    },
  })));
  const slow = loadTownMap('grimstad');
  await settle();
  for (const part of ['{"a":', '1', '}']) {
    mock.timers.tick(STALL_MS - 1);
    send(part);
    await settle();
  }
  send(null);
  assert.equal(await slow, '{"a":1}');

  const stalled = assert.rejects(loadTownMap('vikersund'), /stopped arriving/);
  await settle();
  send('{');
  await settle();
  mock.timers.tick(STALL_MS);
  await stalled;
});

test('a server that never answers is given up too', async () => {
  server((signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))));
  const silent = assert.rejects(loadTownMap('hokksund'), /stopped arriving/);
  await settle();
  mock.timers.tick(STALL_MS);
  await silent;
});
