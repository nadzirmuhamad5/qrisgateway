/**
 * GET /api/admin/audit-logs — List audit logs with pagination + filter.
 *
 * Query params:
 * - limit (default 50, max 200)
 * - offset (default 0)
 * - action (filter by action name, e.g., "login_success")
 * - adminUserId (filter by admin user)
 * - targetType (filter by target type, e.g., "transaction")
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq, and, desc, count, like } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { sanitizeSearch, isValidId } from '@/lib/security/sql-safety';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 200);
  const offset = parseInt(url.searchParams.get('offset') ?? '0', 10);
  const actionFilter = url.searchParams.get('action');
  const adminFilter = url.searchParams.get('adminUserId');
  const targetTypeFilter = url.searchParams.get('targetType');

  // L6: Validate filters
  if (adminFilter && !isValidId(adminFilter)) {
    return NextResponse.json(
      { error: 'invalid_admin_id', message: 'Invalid adminUserId format' },
      { status: 400 },
    );
  }

  // Build where clause (L7: parameterized via Drizzle)
  const conditions = [];
  if (actionFilter) {
    conditions.push(eq(schema.auditLogs.action, actionFilter));
  }
  if (adminFilter) {
    conditions.push(eq(schema.auditLogs.adminUserId, adminFilter));
  }
  if (targetTypeFilter) {
    conditions.push(eq(schema.auditLogs.targetType, targetTypeFilter));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [items, totalRows] = db.transaction((tx) => {
    const items = tx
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
      .limit(limit)
      .offset(offset)
      .all();

    const totalRows = tx
      .select({ count: count() })
      .from(schema.auditLogs)
      .where(where)
      .all();

    return [items, totalRows] as const;
  });

  return NextResponse.json({
    data: items.map((log) => ({
      id: log.id,
      adminUserId: log.adminUserId,
      adminUsername: log.adminUsername ?? 'system',
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      details: log.detailsJson ? JSON.parse(log.detailsJson) : null,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      createdAt: log.createdAt.toISOString(),
    })),
    pagination: { limit, offset, total: totalRows[0]?.count ?? 0 },
    filters: {
      actions: [
        'login_success',
        'login_failed',
        'logout',
        'create_transaction',
        'resend_webhook',
        'create_api_key',
        'revoke_api_key',
        'update_settings',
        'session_locked',
      ],
    },
  });
}
