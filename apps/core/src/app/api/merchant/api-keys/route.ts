import { NextRequest } from 'next/server';
import { db, schema, eq, asc, sql } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { hashApiKey, generateApiKey } from '@/lib/crypto';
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

  const keys = db.select({
    id: schema.apiKeys.id,
    label: schema.apiKeys.label,
    keyPrefix: schema.apiKeys.keyPrefix,
    createdAt: schema.apiKeys.createdAt,
    lastUsedAt: schema.apiKeys.lastUsedAt,
    revokedAt: schema.apiKeys.revokedAt,
  })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.merchantId, merchantId))
    .orderBy(asc(schema.apiKeys.createdAt))
    .all();

  return Response.json({ data: keys });
}

export async function POST(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { label?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.label) {
    return merchantError(400, 'missing_label', 'Label required');
  }

  const id = generateUlid();
  const rawKey = generateApiKey();
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.slice(0, 10) + '...';

  // Merchant API keys use merchantId as createdBy;
  // temporarily disable FK check since merchants != adminUsers
  db.run(sql.raw('PRAGMA foreign_keys = OFF'));
  db.insert(schema.apiKeys).values({
    id,
    label: body.label,
    keyHash,
    keyPrefix,
    merchantId,
    createdBy: merchantId,
    scopes: 'payment',
  }).run();
  db.run(sql.raw('PRAGMA foreign_keys = ON'));

  return Response.json({ id, key: rawKey, keyPrefix });
}
