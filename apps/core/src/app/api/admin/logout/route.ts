/**
 * POST /api/admin/logout — Revoke current session + audit log.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, revokeSession, clearSessionCookie } from '@/lib/auth';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (user) {
    await revokeSession(user.id);
    await auditLog({
      adminUserId: user.adminUserId,
      action: AUDIT_ACTIONS.LOGOUT,
      targetType: 'session',
      targetId: user.id,
      details: { ip: user.ipAddress },
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
