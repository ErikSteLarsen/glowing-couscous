import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { onboardingService } from '@/lib/onboarding-service';
import { readJsonObject } from '@/lib/route-params';

/** Finishes or skips onboarding and optionally saves FTP. */
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const body = await readJsonObject(request);
    if (!body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });

    const result = await onboardingService.complete(user.id, body.value);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'We couldn’t save your setup. Try again.' }, { status: 500 });
  }
}
