/**
 * GET /api/admin/audit-logs/export — Export audit logs as CSV.
 * Up to 10,000 rows max.
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, and, desc, count } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { csvDocument, csvResponse } from '@/lib/csv';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_EXPORT = 10_000;

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const actionFilter = url.searchParams.get('action');
  const targetTypeFilter = url.searchParams.get('targetType');

  const conditions = [];
  if (actionFilter) conditions.push(eq(schema.auditLogs.action, actionFilter));
  if (targetTypeFilter) conditions.push(eq(schema.auditLogs.targetType, targetTypeFilter));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const items = db
    .select({
      id: schema.auditLogs.id,
      adminUserId: schema.auditLogs.adminUserId,
      adminUsername: schema.adminUsers.username,
      action: schema.auditLogs.action,
      targetType: schema.auditLogs.targetType,
      targetId: schema.auditLogs.targetId,
      detailsJson: schema.auditLogs.detailsJson,
      ipAddress: schema.auditLogs.ipAddress,
      userAgent: schema.auditLogs.userAgent,
      createdAt: schema.auditLogs.createdAt,
    })
    .from(schema.auditLogs)
    .leftJoin(schema.adminUsers, eq(schema.auditLogs.adminUserId, schema.adminUsers.id))
    .where(where)
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(MAX_EXPORT)
    .all();

  const headers = [
    'ID', 'Admin User ID', 'Admin Username', 'Action', 'Target Type',
    'Target ID', 'Details', 'IP Address', 'User Agent', 'Created At',
  ];

  const rows = items.map((log) => [
    log.id,
    log.adminUserId ?? '',
    log.adminUsername ?? 'system',
    log.action,
    log.targetType ?? '',
    log.targetId ?? '',
    log.detailsJson ?? '',
    log.ipAddress ?? '',
    log.userAgent ?? '',
    log.createdAt.toISOString(),
  ]);

  const csv = csvDocument(headers, rows);
  const dateStr = new Date().toISOString().slice(0, 10);
  return csvResponse(`audit-logs-${dateStr}.csv`, csv);
}
