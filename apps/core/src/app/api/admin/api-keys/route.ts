/**
 * GET  /api/admin/api-keys — List API keys.
 * POST /api/admin/api-keys — Create new API key.
 * DELETE /api/admin/api-keys?id=xxx — Revoke API key.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq, isNull, desc } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { generateApiKey, hashApiKey } from '@/lib/crypto';
import { validate, createApiKeySchema } from '@/lib/security/validation';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';
import { isValidId } from '@/lib/security/sql-safety';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const keys = db
    .select()
    .from(schema.apiKeys)
    .orderBy(desc(schema.apiKeys.createdAt))
    .all();

  return NextResponse.json({
    data: keys.map((k) => ({
      id: k.id,
      label: k.label,
      keyPrefix: k.keyPrefix,
      scopes: k.scopes.split(',').filter(Boolean),
      createdAt: k.createdAt.toISOString(),
      revokedAt: k.revokedAt?.toISOString() ?? null,
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    })),
  });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'Invalid JSON' }, { status: 400 });
  }

  // L2: Validate
  const validation = validate(createApiKeySchema, body);
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, details: validation.details },
      { status: 400 },
    );
  }
  const { label } = validation.data;

  const fullKey = generateApiKey();
  const keyHash = hashApiKey(fullKey);
  const keyPrefix = fullKey.slice(0, 8);
  const id = 'key-' + Math.random().toString(36).slice(2);

  db.insert(schema.apiKeys)
    .values({
      id,
      label,
      keyHash,
      keyPrefix,
      scopes: 'payment',
      createdBy: user.adminUserId,
    })
    .run();

  // L5: Audit log
  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.CREATE_API_KEY,
    targetType: 'api_key',
    targetId: id,
    details: { label, prefix: keyPrefix, ip: user.ipAddress },
  });

  return NextResponse.json({
    id,
    label,
    keyPrefix,
    secret: fullKey,
    createdAt: new Date().toISOString(),
  });
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id || !isValidId(id)) {
    return NextResponse.json({ error: 'invalid_id', message: 'Valid id required' }, { status: 400 });
  }

  db.update(schema.apiKeys)
    .set({ revokedAt: new Date() })
    .where(eq(schema.apiKeys.id, id))
    .run();

  // L5: Audit log
  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.REVOKE_API_KEY,
    targetType: 'api_key',
    targetId: id,
    details: { ip: user.ipAddress },
  });

  return NextResponse.json({ ok: true });
}
