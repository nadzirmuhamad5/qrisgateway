/**
 * GET    /api/admin/ip-whitelist — List all whitelisted IPs.
 * POST   /api/admin/ip-whitelist — Add a new IP to the whitelist.
 * DELETE /api/admin/ip-whitelist — Remove an IP from the whitelist.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { validate, addIpWhitelistSchema, removeIpWhitelistSchema } from '@/lib/security/validation';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET — list all whitelisted IPs.
 */
export async function GET() {
  const user = await requireAdmin();

  const rows = db
    .select({
      id: schema.adminIpWhitelist.id,
      ipAddress: schema.adminIpWhitelist.ipAddress,
      label: schema.adminIpWhitelist.label,
      createdBy: schema.adminIpWhitelist.createdBy,
      createdAt: schema.adminIpWhitelist.createdAt,
    })
    .from(schema.adminIpWhitelist)
    .orderBy(schema.adminIpWhitelist.createdAt)
    .all();

  return NextResponse.json({ data: rows });
}

/**
 * POST — add IP to whitelist.
 */
export async function POST(request: NextRequest) {
  const user = await requireAdmin();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'Invalid JSON' }, { status: 400 });
  }

  const validation = validate(addIpWhitelistSchema, body);
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, details: validation.details },
      { status: 400 },
    );
  }

  const { ipAddress, label } = validation.data;

  // Check duplicate
  const existing = db
    .select({ id: schema.adminIpWhitelist.id })
    .from(schema.adminIpWhitelist)
    .where(eq(schema.adminIpWhitelist.ipAddress, ipAddress))
    .all();

  if (existing.length > 0) {
    return NextResponse.json(
      { error: 'duplicate_ip', message: 'IP address already in whitelist' },
      { status: 409 },
    );
  }

  const id = crypto.randomUUID();

  db.insert(schema.adminIpWhitelist)
    .values({
      id,
      ipAddress,
      label: label ?? null,
      createdBy: user.adminUserId,
    })
    .run();

  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.CREATE_WHITELIST,
    targetType: 'ip_whitelist',
    targetId: id,
    details: { ipAddress, label, ip: user.ipAddress },
  });

  return NextResponse.json({
    ok: true,
    data: { id, ipAddress, label: label ?? null },
  });
}

/**
 * DELETE — remove IP from whitelist.
 */
export async function DELETE(request: NextRequest) {
  const user = await requireAdmin();

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  const validation = validate(removeIpWhitelistSchema, { id });
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, details: validation.details },
      { status: 400 },
    );
  }

  // Check exists
  const existing = db
    .select({ ipAddress: schema.adminIpWhitelist.ipAddress })
    .from(schema.adminIpWhitelist)
    .where(eq(schema.adminIpWhitelist.id, id!))
    .all();

  if (existing.length === 0) {
    return NextResponse.json(
      { error: 'not_found', message: 'IP entry not found' },
      { status: 404 },
    );
  }

  db.delete(schema.adminIpWhitelist)
    .where(eq(schema.adminIpWhitelist.id, id!))
    .run();

  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.DELETE_WHITELIST,
    targetType: 'ip_whitelist',
    targetId: id!,
    details: { ipAddress: existing[0].ipAddress, ip: user.ipAddress },
  });

  return NextResponse.json({ ok: true });
}
