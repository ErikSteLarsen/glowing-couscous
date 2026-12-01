import { NextResponse } from 'next/server';
import { stravaService } from '@/lib/strava-service';
import { isAuthorizedWorkerRequest } from '@/lib/worker-auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isAuthorizedWorkerRequest(request, process.env.STRAVA_WEBHOOK_WORKER_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  const processed = await stravaService.processPendingWebhookEvents();
  return NextResponse.json({ processed });
}
export const GET = POST;
