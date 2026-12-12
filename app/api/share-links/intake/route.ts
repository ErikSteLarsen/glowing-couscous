import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { shareLinkService } from '@/lib/share-link-service';
import { isJsonObject, readJsonObject } from '@/lib/route-params';


export async function POST(request: NextRequest) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;

  const body = await readJsonObject(request);
  if (!body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
  const token = body.value.token;
  const action = body.value.action;
  if (typeof token !== 'string' || action !== 'library' || !isJsonObject(body.value.draft)) {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
  }

  const result = await shareLinkService.saveLibraryCopy(user.id, token, body.value.draft);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, sessionIds: result.sessionIds }, { status: 201 });
}
