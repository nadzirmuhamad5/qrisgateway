/**
 * GET /api/payment/[id] — Get transaction detail.
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, asc } from '@/lib/db';
import { requireApiKey, apiError } from '@/lib/api-auth';
import { sanitizeMetadata } from '@/lib/security/xss';
import { isValidId } from '@/lib/security/sql-safety';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireApiKey();
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return apiError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const { id } = await params;

  // L6: Validate ID format
  if (!isValidId(id)) {
    return apiError(400, 'invalid_id', 'Invalid transaction ID format');
  }

  const txRows = db
    .select()
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (txRows.length === 0) {
    return apiError(404, 'not_found', 'Transaction not found');
  }

  const tx = txRows[0];

  // Get webhook deliveries
  const deliveries = db
    .select()
    .from(schema.webhookDeliveries)
    .where(eq(schema.webhookDeliveries.transactionId, id))
    .orderBy(asc(schema.webhookDeliveries.sentAt))
    .all();

  const settlement =
    tx.status === 'paid' && tx.matchedMutationId && tx.matchedAmount !== null && tx.paidAt
      ? {
          mutationId: tx.matchedMutationId,
          matchedAmount: tx.matchedAmount,
          matchedAt: tx.paidAt.toISOString(),
        }
      : null;

  // L7: Sanitize metadata before returning
  const metadata = tx.metadataJson
    ? sanitizeMetadata(JSON.parse(tx.metadataJson))
    : null;

  return Response.json({
    id: tx.id,
    amountBase: tx.amountBase,
    uniqueCode: tx.uniqueCode,
    amountTotal: tx.amountTotal,
    mode: tx.mode,
    status: tx.status,
    qrisString: tx.qrisString,
    customerRef: tx.customerRef,
    metadata,
    createdAt: tx.createdAt.toISOString(),
    expiresAt: tx.expiresAt.toISOString(),
    paidAt: tx.paidAt?.toISOString() ?? null,
    expiredAt: tx.expiredAt?.toISOString() ?? null,
    settlement,
    webhookDeliveries: deliveries.map((d) => ({
      id: d.id,
      event: d.event,
      attempt: d.attempt,
      status: d.status,
      statusCode: d.statusCode,
      sentAt: d.sentAt?.toISOString() ?? null,
    })),
  });
}
