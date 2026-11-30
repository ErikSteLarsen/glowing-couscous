import { NextRequest, NextResponse } from 'next/server';
import { isJsonObject } from '@/lib/route-params';
import { passwordResetService } from '@/lib/password-reset-service';
import { readLimitedJson } from '../../../_request-body';

const invalidLinkMessage = 'This reset link doesn’t work or has expired. Request a new one to continue.';

export async function POST(request: NextRequest) {
  const result = await readLimitedJson(request, 4096);
  if (result.kind !== 'ok') {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: result.kind === 'too-large' ? 413 : 400 });
  }
  const { value: body } = result;
  if (!isJsonObject(body) || typeof body.token !== 'string' || typeof body.password !== 'string') {
    return NextResponse.json({ error: invalidLinkMessage }, { status: 400 });
  }
  if (body.password.length < 8) {
    return NextResponse.json({ error: 'Use at least 8 characters for your password.' }, { status: 400 });
  }
  if (Buffer.byteLength(body.password, 'utf8') > 72) {
    return NextResponse.json({ error: 'That password is too long. Use a shorter one.' }, { status: 400 });
  }

  try {
    const changed = await passwordResetService.completeReset(body.token, body.password);
    if (!changed) return NextResponse.json({ error: invalidLinkMessage }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'We couldn’t update your password. Try again.' }, { status: 503 });
  }
}
