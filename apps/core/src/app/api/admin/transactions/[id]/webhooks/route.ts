/**
 * GET /api/admin/transactions/[id]/webhooks — List webhook deliveries for a transaction.
 *
 * Returns detailed delivery history including:
 * - attempt number
 * - status (pending/success/failed)
 * - HTTP status code
 * - response body (truncated)
 * - sent/delivered timestamps
 * - triggered by (manual or auto)
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq, asc } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { isValidId } from '@/lib/security/sql-safety';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  if (!isValidId(id)) {
    return NextResponse.json(
      { error: 'invalid_id', message: 'Invalid transaction ID format' },
      { status: 400 },
    );
  }

  // Verify transaction exists
  const txRows = db
    .select({ id: schema.transactions.id, status: schema.transactions.status })
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (txRows.length === 0) {
    return NextResponse.json(
      { error: 'not_found', message: 'Transaction not found' },
      { status: 404 },
    );
  }

  const tx = txRows[0];

  // Get all webhook deliveries for this transaction
  const deliveries = db
    .select({
      id: schema.webhookDeliveries.id,
      event: schema.webhookDeliveries.event,
      url: schema.webhookDeliveries.url,
      attempt: schema.webhookDeliveries.attempt,
      isManual: schema.webhookDeliveries.isManual,
      payload: schema.webhookDeliveries.payload,
      status: schema.webhookDeliveries.status,
      statusCode: schema.webhookDeliveries.statusCode,
      responseBody: schema.webhookDeliveries.responseBody,
      sentAt: schema.webhookDeliveries.sentAt,
      nextRetryAt: schema.webhookDeliveries.nextRetryAt,
      deliveredAt: schema.webhookDeliveries.deliveredAt,
      triggeredBy: schema.webhookDeliveries.triggeredBy,
      adminUsername: schema.adminUsers.username,
    })
    .from(schema.webhookDeliveries)
    .leftJoin(schema.adminUsers, eq(schema.webhookDeliveries.triggeredBy, schema.adminUsers.id))
    .where(eq(schema.webhookDeliveries.transactionId, id))
    .orderBy(asc(schema.webhookDeliveries.attempt))
    .all();

  // Summary stats
  const summary = {
    totalAttempts: deliveries.length,
    successCount: deliveries.filter((d) => d.status === 'success').length,
    failedCount: deliveries.filter((d) => d.status === 'failed').length,
    pendingCount: deliveries.filter((d) => d.status === 'pending').length,
    manualCount: deliveries.filter((d) => d.isManual).length,
    autoCount: deliveries.filter((d) => !d.isManual).length,
    lastAttempt: deliveries.length > 0 ? deliveries[deliveries.length - 1] : null,
    firstSuccess: deliveries.find((d) => d.status === 'success') ?? null,
  };

  return NextResponse.json({
    transaction: {
      id: tx.id,
      status: tx.status,
    },
    summary,
    deliveries: deliveries.map((d) => ({
      id: d.id,
      event: d.event,
      url: d.url,
      attempt: d.attempt,
      isManual: d.isManual,
      triggeredBy: d.adminUsername ?? 'auto',
      payload: d.payload,
      status: d.status,
      statusCode: d.statusCode,
      responseBody: d.responseBody,
      sentAt: d.sentAt?.toISOString() ?? null,
      nextRetryAt: d.nextRetryAt?.toISOString() ?? null,
      deliveredAt: d.deliveredAt?.toISOString() ?? null,
    })),
  });
}
