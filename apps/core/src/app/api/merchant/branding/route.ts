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

  const rows = db.select()
    .from(schema.merchantBranding)
    .where(eq(schema.merchantBranding.merchantId, merchantId))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ logoUrl: null, primaryColor: '#000000', customDomain: null });
  }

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

  let body: { logo_url?: string; primary_color?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.logo_url !== undefined) updates.logoUrl = body.logo_url;
  if (body.primary_color !== undefined) updates.primaryColor = body.primary_color;

  db.update(schema.merchantBranding)
    .set(updates)
    .where(eq(schema.merchantBranding.merchantId, merchantId))
    .run();

  return Response.json({ success: true });
}
