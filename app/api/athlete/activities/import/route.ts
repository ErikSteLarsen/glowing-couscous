import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { activityUploadForAthlete } from '@/lib/athlete-activity-upload-service';
import { readActivityUpload } from '@/lib/tcx-upload';

export async function POST(request: NextRequest) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const parsed = await readActivityUpload(request);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { upload } = parsed;
  if (upload.confirmed && upload.pairingChoice === null) {
    return NextResponse.json({ error: 'Choose a planned workout, or save this on its own.' }, { status: 400 });
  }
  const pairingSessionId = typeof upload.pairingChoice === 'number' ? upload.pairingChoice : null;
  const result = await activityUploadForAthlete({ athleteId: user.id, upload }).import(pairingSessionId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ...result, href: `/athlete/session/${result.sessionId}?from=activity` }, { status: result.duplicate ? 200 : 201 });
}
