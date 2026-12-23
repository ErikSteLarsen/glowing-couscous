import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { rideTogetherService } from '@/lib/ride-together-service';
import { readJsonObject } from '@/lib/route-params';

const unavailable = () => NextResponse.json({ available: false });

/** The rider's choices, and how many ride each course now. */
export async function GET() {
  if (!rideTogetherService.available) return unavailable();
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const [settings, riding] = await Promise.all([rideTogetherService.getSettings(user.id), rideTogetherService.riding()]);
  return NextResponse.json({ available: true, settings, riding });
}

export async function PUT(request: NextRequest) {
  if (!rideTogetherService.available) return NextResponse.json({ error: 'Riding with others isn’t available.' }, { status: 404 });
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const body = await readJsonObject(request);
  const result = await rideTogetherService.saveSettings(user.id, body.ok ? body.value : null);
  return NextResponse.json(result.ok ? { settings: result.settings } : { error: result.error }, { status: result.ok ? 200 : result.status });
}
