import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const { id } = await params;

  const rows = db.select()
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(404, 'not_found', 'Transaction not found');
  }

  const tx = rows[0];

  // Ensure this transaction belongs to the merchant
  if (tx.merchantId !== merchantId) {
    return merchantError(403, 'forbidden', 'Transaction does not belong to your account');
  }

  return Response.json({
    id: tx.id,
    amountBase: tx.amountBase,
    uniqueCode: tx.uniqueCode,
    amountTotal: tx.amountTotal,
    mode: tx.mode,
    status: tx.status,
    qrisString: tx.qrisString,
    customerRef: tx.customerRef,
    createdAt: tx.createdAt?.toISOString?.() ?? tx.createdAt,
    expiresAt: tx.expiresAt?.toISOString?.() ?? tx.expiresAt,
    paidAt: tx.paidAt?.toISOString?.() ?? null,
    expiredAt: tx.expiredAt?.toISOString?.() ?? null,
  });
}
