import { requireSignedInUser } from '@/lib/api-auth';
import { athleteService } from '@/lib/athlete-service';
import { parsePositiveInteger } from '@/lib/route-params';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;

  const id = parsePositiveInteger((await params).sessionId);
  const preview = id === null ? null : await athleteService.loadCalendarWorkoutPreview(user.id, id);
  return Response.json(preview, {
    status: preview ? 200 : 404,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
