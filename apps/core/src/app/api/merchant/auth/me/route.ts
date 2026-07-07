import { db, schema, eq } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET() {
  let merchant: { id: string; email: string };
  try {
    merchant = await requireMerchant();
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const rows = db.select({
    id: schema.merchants.id,
    email: schema.merchants.email,
    name: schema.merchants.name,
    status: schema.merchants.status,
    trialEndsAt: schema.merchants.trialEndsAt,
    createdAt: schema.merchants.createdAt,
  }).from(schema.merchants)
    .where(eq(schema.merchants.id, merchant.id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(404, 'not_found', 'Merchant not found');
  }

  return Response.json(rows[0]);
}
