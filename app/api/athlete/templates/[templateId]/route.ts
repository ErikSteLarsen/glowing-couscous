import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { templateService } from '@/lib/template-service';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ templateId: string }> },
) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const { templateId } = await params;
    const parsedTemplateId = parsePositiveInteger(templateId);
    if (parsedTemplateId === null) return NextResponse.json({ error: 'Training plan not found.' }, { status: 400 });
    const body = await readJsonObject(request);
    if (!body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const result = await templateService.saveForOwner(user.id, body.value, parsedTemplateId);
    if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not save this training plan. Try again.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ templateId: string }> },
) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const { templateId } = await params;
    const parsedTemplateId = parsePositiveInteger(templateId);
    if (parsedTemplateId === null) return NextResponse.json({ error: 'Training plan not found.' }, { status: 400 });
    const result = await templateService.deleteForOwner(user.id, parsedTemplateId);
    if (result.error) return NextResponse.json({ error: result.error }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not delete this training plan. Try again.' }, { status: 500 });
  }
}
