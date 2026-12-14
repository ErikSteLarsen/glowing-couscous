import { requireSignedInUser } from '@/lib/api-auth';
import { communityService, parseCommunityCursor } from '@/lib/community-service';

export async function GET(request: Request) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const cursor = new URL(request.url).searchParams.get('before');
  const before = cursor === null ? null : parseCommunityCursor(cursor);
  if (cursor !== null && !before) return Response.json({ error: 'Invalid cursor.' }, { status: 400 });
  const page = await communityService.listWorkouts(user.id, before);
  return Response.json(page, { headers: { 'Cache-Control': 'no-store' } });
}
