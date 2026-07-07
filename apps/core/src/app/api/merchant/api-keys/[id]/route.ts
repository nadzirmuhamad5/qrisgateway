import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function DELETE(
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

  // Verify key belongs to this merchant
  const rows = db.select({ id: schema.apiKeys.id, merchantId: schema.apiKeys.merchantId })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(404, 'not_found', 'API key not found');
  }

  if (rows[0].merchantId !== merchantId) {
    return merchantError(403, 'forbidden', 'API key does not belong to your account');
  }

  db.update(schema.apiKeys)
    .set({ revokedAt: new Date() })
    .where(eq(schema.apiKeys.id, id))
    .run();

  return Response.json({ success: true });
}
