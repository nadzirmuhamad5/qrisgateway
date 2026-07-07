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
    .from(schema.merchantWebhookConfigs)
    .where(eq(schema.merchantWebhookConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ webhookUrl: null, isActive: false });
  }

  return Response.json({
    webhookUrl: rows[0].webhookUrl,
    isActive: rows[0].isActive,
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

  let body: { webhook_url?: string; webhook_secret?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  const existing = db.select({ id: schema.merchantWebhookConfigs.id })
    .from(schema.merchantWebhookConfigs)
    .where(eq(schema.merchantWebhookConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.webhook_url !== undefined) updates.webhookUrl = body.webhook_url;
  if (body.webhook_secret !== undefined) updates.webhookSecret = body.webhook_secret;

  if (existing.length > 0) {
    db.update(schema.merchantWebhookConfigs)
      .set(updates)
      .where(eq(schema.merchantWebhookConfigs.merchantId, merchantId))
      .run();
  } else {
    db.insert(schema.merchantWebhookConfigs).values({
      id: generateUlid(),
      merchantId,
      webhookUrl: body.webhook_url ?? null,
      webhookSecret: body.webhook_secret ?? null,
    }).run();
  }

  return Response.json({ success: true });
}
