import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { createAuthRoleService } from '@/lib/auth-role-service';
import { isAppRole, parseApplicationUserId } from '@/lib/auth-principal';
import { readLimitedJson } from '../../_request-body';

const authRoleService = createAuthRoleService({ db: prisma });

export async function PATCH(req: NextRequest) {
  const session = await auth();
  const userId = parseApplicationUserId(session?.user?.id);
  if (userId === null) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  const body = await readLimitedJson(req, 4096);
  if (body.kind !== 'ok') {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: body.kind === 'too-large' ? 413 : 400 });
  }

  const { value } = body;
  const role = value && typeof value === 'object' && 'role' in value ? value.role : null;
  if (!isAppRole(role)) {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
  }

  const result = await authRoleService.assignRole(userId, role);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, role: result.role });
}
