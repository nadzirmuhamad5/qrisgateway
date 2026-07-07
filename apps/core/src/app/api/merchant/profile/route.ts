import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const rows = db.select({
    id: schema.merchants.id,
    email: schema.merchants.email,
    name: schema.merchants.name,
    status: schema.merchants.status,
  }).from(schema.merchants)
    .where(eq(schema.merchants.id, merchantId))
    .limit(1)
    .all();

  return Response.json(rows[0]);
}

export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { name?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (body.name) {
    db.update(schema.merchants)
      .set({ name: body.name, updatedAt: new Date() })
      .where(eq(schema.merchants.id, merchantId))
      .run();
  }

  return Response.json({ success: true });
}
