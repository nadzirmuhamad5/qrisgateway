/**
 * GET /api/admin/audit-logs/retention — Get retention stats.
 * POST /api/admin/audit-logs/retention — Trigger manual purge now.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { purgeOldAuditLogs, getRetentionStats } from '@/lib/security/retention';
import { auditLog } from '@/lib/security/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const stats = await getRetentionStats();
  return NextResponse.json({ data: stats });
}

export async function POST(_request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const result = await purgeOldAuditLogs();

  await auditLog({
    adminUserId: user.adminUserId,
    action: 'purge_audit_logs',
    targetType: 'audit_log',
    details: {
      deleted: result.deleted,
      retentionDays: result.retentionDays,
      cutoffDate: result.cutoffDate.toISOString(),
      ip: user.ipAddress,
    },
  });

  return NextResponse.json({
    ok: true,
    deleted: result.deleted,
    retentionDays: result.retentionDays,
    cutoffDate: result.cutoffDate.toISOString(),
  });
}
