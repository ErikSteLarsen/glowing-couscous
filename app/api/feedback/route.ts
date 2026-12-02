import { NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { feedbackService } from '@/lib/feedback-service';
import { isJsonObject } from '@/lib/route-params';
import { readLimitedJson } from '../_request-body';

export async function POST(request: Request) {
  const { user, error } = await requireSignedInUser();
  if (error || !user) return error;
  const body = await readLimitedJson(request, 32_768);
  if (body.kind !== 'ok' || !isJsonObject(body.value)) {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: body.kind === 'too-large' ? 413 : 400 });
  }
  const result = await feedbackService.submit(user.id, { message: body.value.message, pagePath: body.value.pagePath });
  return result.ok ? NextResponse.json({ ok: true }, { status: 201 }) : NextResponse.json({ error: result.error }, { status: result.status });
}
