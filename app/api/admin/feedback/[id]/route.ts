import { NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { isAdminEmail } from '@/lib/admin';
import { feedbackService, isFeedbackStatus } from '@/lib/feedback-service';
import { isJsonObject, parsePositiveInteger } from '@/lib/route-params';
import { readLimitedJson } from '../../../_request-body';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireSignedInUser();
  if (error || !user) return error;
  if (!isAdminEmail(user.email)) return NextResponse.json({ error: 'You don’t have access to this.' }, { status: 403 });
  const id = parsePositiveInteger((await params).id);
  if (id === null) return NextResponse.json({ error: 'Feedback not found.' }, { status: 400 });
  const body = await readLimitedJson(request, 1024);
  if (body.kind !== 'ok' || !isJsonObject(body.value) || !isFeedbackStatus(body.value.status)) {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
  }
  return (await feedbackService.setStatus(id, body.value.status))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: 'Feedback not found.' }, { status: 404 });
}
