import { accountService } from '@/lib/account-service';
import { requireSignedInUser } from '@/lib/api-auth';
import { readJsonObject } from '@/lib/route-params';

export async function PUT(request: Request) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;

  const body = await readJsonObject(request);
  if (!body.ok || !await accountService.saveRiderLook(user.id, body.value)) {
    return Response.json({ error: 'Choose available items for your rider and bike.' }, { status: 400 });
  }
  return Response.json({ ok: true });
}
