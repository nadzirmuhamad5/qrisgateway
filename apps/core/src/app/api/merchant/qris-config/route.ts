import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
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
    .from(schema.merchantQrisConfigs)
    .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ provider: null, qrisTemplate: null, isActive: false });
  }

  const config = rows[0];
  return Response.json({
    id: config.id,
    provider: config.provider,
    qrisTemplate: config.qrisTemplate,
    isActive: config.isActive,
  });
}

export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { provider?: string; qris_template?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.provider || !body.qris_template) {
    return merchantError(400, 'missing_fields', 'provider and qris_template required');
  }

  if (!['dana_bisnis', 'gopay'].includes(body.provider)) {
    return merchantError(400, 'invalid_provider', 'Provider must be dana_bisnis or gopay');
  }

  const existing = db.select({ id: schema.merchantQrisConfigs.id })
    .from(schema.merchantQrisConfigs)
    .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (existing.length > 0) {
    db.update(schema.merchantQrisConfigs)
      .set({
        provider: body.provider,
        qrisTemplate: body.qris_template,
        updatedAt: new Date(),
      })
      .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
      .run();
  } else {
    db.insert(schema.merchantQrisConfigs).values({
      id: generateUlid(),
      merchantId,
      provider: body.provider,
      qrisTemplate: body.qris_template,
    }).run();
  }

  return Response.json({ success: true });
}
