import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { activityImportService } from '@/lib/activity-import-service';
import { parsePositiveInteger } from '@/lib/route-params';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ activityId: string }> },
) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;

  const parsedActivityId = parsePositiveInteger((await params).activityId);
  if (parsedActivityId === null) return NextResponse.json({ error: 'Activity not found.' }, { status: 404 });

  const result = await activityImportService.deleteActivityForUser(user.id, parsedActivityId);
  return result.ok
    ? NextResponse.json(result)
    : NextResponse.json({ error: result.error }, { status: result.status });
}
