import { NextResponse } from 'next/server';
import { activityAnalysisService } from '@/lib/activity-analysis-service';
import { isAuthorizedWorkerRequest } from '@/lib/worker-auth';

export const runtime = 'nodejs';
export const maxDuration = 60;
export async function POST(request: Request) {
  if (!isAuthorizedWorkerRequest(request, process.env.ACTIVITY_ANALYSIS_WORKER_SECRET)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  return NextResponse.json({ processed: await activityAnalysisService.processPending() });
}
export const GET = POST;
