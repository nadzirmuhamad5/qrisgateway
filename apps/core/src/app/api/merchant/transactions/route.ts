import { NextRequest } from 'next/server';
import { db, schema, eq, and, desc, count } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = parseInt(url.searchParams.get('offset') ?? '0', 10);

  let conditions = [eq(schema.transactions.merchantId, merchantId)];
  if (status && ['pending', 'paid', 'expired'].includes(status)) {
    conditions.push(eq(schema.transactions.status, status));
  }

  const [items, total] = db.transaction((tx) => {
    const items = tx.select({
      id: schema.transactions.id,
      amountBase: schema.transactions.amountBase,
      amountTotal: schema.transactions.amountTotal,
      status: schema.transactions.status,
      customerRef: schema.transactions.customerRef,
      createdAt: schema.transactions.createdAt,
      expiresAt: schema.transactions.expiresAt,
      paidAt: schema.transactions.paidAt,
    })
      .from(schema.transactions)
      .where(and(...conditions))
      .orderBy(desc(schema.transactions.createdAt))
      .limit(limit)
      .offset(offset)
      .all();

    const total = tx.select({ value: count() })
      .from(schema.transactions)
      .where(and(...conditions))
      .all();

    return [items, total] as const;
  });

  return Response.json({
    data: items,
    pagination: { limit, offset, total: total[0]?.value ?? 0 },
  });
}
