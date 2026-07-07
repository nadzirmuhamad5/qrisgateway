/**
 * GET /api/admin/audit-logs/export-excel — Export audit logs as .xlsx.
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, and, desc } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { buildExcelWorkbook, excelResponse, type ExcelColumn } from '@/lib/excel';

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

  const columns: ExcelColumn[] = [
    { header: 'ID', key: 'id', width: 22 },
    { header: 'Admin User ID', key: 'adminUserId', width: 24 },
    { header: 'Admin Username', key: 'adminUsername', width: 16 },
    { header: 'Action', key: 'action', width: 22 },
    { header: 'Target Type', key: 'targetType', width: 14 },
    { header: 'Target ID', key: 'targetId', width: 28 },
    { header: 'Details', key: 'details', width: 60 },
    { header: 'IP Address', key: 'ipAddress', width: 18 },
    { header: 'User Agent', key: 'userAgent', width: 40 },
    { header: 'Created At', key: 'createdAt', width: 22 },
  ];

  const rows = items.map((log) => ({
    id: log.id,
    adminUserId: log.adminUserId ?? '',
    adminUsername: log.adminUsername ?? 'system',
    action: log.action,
    targetType: log.targetType ?? '',
    targetId: log.targetId ?? '',
    details: log.detailsJson ?? '',
    ipAddress: log.ipAddress ?? '',
    userAgent: log.userAgent ?? '',
    createdAt: log.createdAt.toISOString(),
  }));

  const buffer = await buildExcelWorkbook([{ name: 'Audit Logs', columns, rows }]);
  const dateStr = new Date().toISOString().slice(0, 10);
  return excelResponse(`audit-logs-${dateStr}.xlsx`, buffer);
}
