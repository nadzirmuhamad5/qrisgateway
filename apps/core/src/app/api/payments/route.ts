/**
 * GET /api/payments — List pending transactions (paginated).
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, asc, count } from '@/lib/db';
import { requireApiKey, apiError } from '@/lib/api-auth';
import { validate, listPaymentsSchema } from '@/lib/security/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireApiKey();
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return apiError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const url = new URL(request.url);
  const validation = validate(listPaymentsSchema, {
    limit: url.searchParams.get('limit') ?? undefined,
    offset: url.searchParams.get('offset') ?? undefined,
  });
  if (!validation.success) {
    return apiError(400, validation.error, validation.details as Record<string, unknown>);
  }
  const { limit, offset } = validation.data;

  const items = db
    .select()
    .from(schema.transactions)
    .where(eq(schema.transactions.status, 'pending'))
    .orderBy(asc(schema.transactions.expiresAt))
    .limit(limit)
    .offset(offset)
    .all();

  const totalRows = db
    .select({ count: count() })
    .from(schema.transactions)
    .where(eq(schema.transactions.status, 'pending'))
    .all();
  const total = totalRows[0]?.count ?? 0;

  return Response.json({
    data: items.map((t) => ({
      id: t.id,
      amountTotal: t.amountTotal,
      status: t.status,
      customerRef: t.customerRef,
      expiresAt: t.expiresAt.toISOString(),
      createdAt: t.createdAt.toISOString(),
    })),
    pagination: { limit, offset, total },
  });
}
