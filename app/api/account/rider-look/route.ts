import { accountService } from '@/lib/account-service';
import { requireSignedInUser } from '@/lib/api-auth';
import { isRecordId, readJsonObject } from '@/lib/route-params';

export async function PUT(request: Request) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;

  const body = await readJsonObject(request);
  if (!body.ok || !isRecordId(body.value.userId) || Object.keys(body.value).length !== 2) {
    return Response.json({ error: 'Reload the page and try again.' }, { status: 400 });
  }
  if (body.value.userId !== user.id) {
    return Response.json({ error: 'Your account changed. Reload the page before saving.' }, { status: 409 });
  }
  if (!await accountService.saveRiderLook(user.id, body.value.look)) {
    return Response.json({ error: 'Choose available items for your rider and bike.' }, { status: 400 });
  }
  return Response.json({ ok: true });
}
