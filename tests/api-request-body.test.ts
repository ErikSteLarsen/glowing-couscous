import assert from 'node:assert/strict';
import test from 'node:test';
import { readLimitedJson } from '../app/api/_request-body.ts';

test('the JSON body limit counts UTF-8 bytes and accepts a body at the limit', async () => {
  const body = JSON.stringify({ name: 'Tempo 🚲' });
  const size = Buffer.byteLength(body);
  assert.deepEqual(await readLimitedJson(new Request('http://localhost/', { method: 'POST', body }), size), {
    kind: 'ok', value: { name: 'Tempo 🚲' },
  });
  assert.deepEqual(await readLimitedJson(new Request('http://localhost/', { method: 'POST', body }), size - 1), {
    kind: 'too-large',
  });
});

test('bounded JSON reading cancels an oversized stream without waiting for its end', async () => {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(4097));
    },
    cancel() { cancelled = true; },
  });
  const init = {
    method: 'POST', body, duplex: 'half', headers: { 'Content-Length': '4096' },
  };
  const request = new Request('http://localhost/', init);
  assert.deepEqual(await readLimitedJson(request, 4096), { kind: 'too-large' });
  assert.equal(cancelled, true);
});

test('bounded JSON reading distinguishes malformed bodies from oversized bodies', async () => {
  assert.deepEqual(await readLimitedJson(new Request('http://localhost/', { method: 'POST', body: '{' }), 4096), {
    kind: 'invalid',
  });
});
