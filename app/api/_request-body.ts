export async function readLimitedBody(request: Request, maxBytes: number) {
  if (Number(request.headers.get('content-length')) > maxBytes) return { kind: 'too-large' } as const;
  if (!request.body) return { kind: 'ok', bytes: new Uint8Array() } as const;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => undefined);
        return { kind: 'too-large' } as const;
      }
      chunks.push(value);
    }
  } catch {
    return { kind: 'invalid' } as const;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { kind: 'ok', bytes } as const;
}

export async function readLimitedJson(request: Request, maxBytes: number) {
  const body = await readLimitedBody(request, maxBytes);
  if (body.kind !== 'ok') return body;
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(body.bytes));
    return { kind: 'ok', value } as const;
  } catch {
    return { kind: 'invalid' } as const;
  }
}
