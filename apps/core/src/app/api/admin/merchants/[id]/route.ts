/**
 * GET    /api/admin/merchants/[id] — Merchant detail with stats
 * PUT    /api/admin/merchants/[id] — Update merchant (status, name, email, trial, password)
 * DELETE /api/admin/merchants/[id] — Suspend merchant
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq, desc, sql } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { apiError } from '@/lib/api-auth';
import { hashPassword } from '@/lib/crypto';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const updateMerchantSchema = z.object({
  name: z.string().min(1).max(128).optional(),
  email: z.string().email().optional(),
  status: z.enum(['active', 'trial', 'expired', 'suspended']).optional(),
  trialEndsAt: z.string().optional().nullable(),
  password: z.string().min(6).max(256).optional(),
}).strict();

type RouteContext = { params: Promise<{ id: string }> };

/**
 * GET — Merchant detail with stats.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  let user;
  try {
    user = await requireAdmin();
  } catch {
    return apiError(401, 'unauthorized', 'Admin access required');
  }

  const { id } = await context.params;

  const merchantRows = db
    .select()
    .from(schema.merchants)
    .where(eq(schema.merchants.id, id))
    .limit(1)
    .all();

  if (merchantRows.length === 0) {
    return apiError(404, 'not_found', 'Merchant not found');
  }

  const merchant = merchantRows[0];

  // Gather stats
  const txStats = db
    .select({
      total: sql<number>`count(*)`,
      paidAmount: sql<number>`coalesce(sum(CASE WHEN status = 'paid' THEN amount_total ELSE 0 END), 0)`,
      pendingCount: sql<number>`coalesce(sum(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0)`,
    })
    .from(schema.transactions)
    .where(eq(schema.transactions.merchantId, id))
    .all();

  const apiKeyCount = db
    .select({ count: sql<number>`count(*)` })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.merchantId, id))
    .all();

  const subscriptionRows = db
    .select()
    .from(schema.merchantSubscriptions)
    .where(eq(schema.merchantSubscriptions.merchantId, id))
    .orderBy(desc(schema.merchantSubscriptions.createdAt))
    .limit(1)
    .all();

  return Response.json({
    data: {
      ...merchant,
      passwordHash: undefined,
      salt: undefined,
      scryptN: undefined,
      scryptR: undefined,
      scryptP: undefined,
      scryptDklen: undefined,
      stats: {
        totalTransactions: txStats[0]?.total ?? 0,
        totalPaidAmount: txStats[0]?.paidAmount ?? 0,
        pendingTransactions: txStats[0]?.pendingCount ?? 0,
        activeApiKeys: apiKeyCount[0]?.count ?? 0,
      },
      currentSubscription: subscriptionRows[0] ?? null,
    },
  });
}

/**
 * PUT — Update merchant.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  let user;
  try {
    user = await requireAdmin();
  } catch {
    return apiError(401, 'unauthorized', 'Admin access required');
  }

  const { id } = await context.params;

  const merchantRows = db
    .select()
    .from(schema.merchants)
    .where(eq(schema.merchants.id, id))
    .limit(1)
    .all();

  if (merchantRows.length === 0) {
    return apiError(404, 'not_found', 'Merchant not found');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, 'invalid_json', 'Invalid JSON');
  }

  const validation = updateMerchantSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { error: 'validation_failed', details: validation.error.issues },
      { status: 400 },
    );
  }

  const input = validation.data;
  const updateData: Record<string, unknown> = {};

  if (input.name !== undefined) updateData.name = input.name;
  if (input.email !== undefined) updateData.email = input.email;
  if (input.status !== undefined) updateData.status = input.status;
  if (input.trialEndsAt !== undefined) {
    updateData.trialEndsAt = input.trialEndsAt ? new Date(input.trialEndsAt) : null;
  }
  if (input.password) {
    const hashed = hashPassword(input.password);
    updateData.passwordHash = hashed.hash;
    updateData.salt = hashed.salt;
    updateData.scryptN = hashed.n;
    updateData.scryptR = hashed.r;
    updateData.scryptP = hashed.p;
    updateData.scryptDklen = hashed.dklen;
  }

  updateData.updatedAt = new Date();

  db.update(schema.merchants)
    .set(updateData)
    .where(eq(schema.merchants.id, id))
    .run();

  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.UPDATE_MERCHANT,
    targetType: 'merchant',
    targetId: id,
    details: { changed: Object.keys(input), ip: user.ipAddress },
  });

  const updated = db
    .select()
    .from(schema.merchants)
    .where(eq(schema.merchants.id, id))
    .limit(1)
    .all();

  return Response.json({ ok: true, data: updated[0] });
}

/**
 * DELETE — Suspend merchant.
 */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  let user;
  try {
    user = await requireAdmin();
  } catch {
    return apiError(401, 'unauthorized', 'Admin access required');
  }

  const { id } = await context.params;

  const merchantRows = db
    .select()
    .from(schema.merchants)
    .where(eq(schema.merchants.id, id))
    .limit(1)
    .all();

  if (merchantRows.length === 0) {
    return apiError(404, 'not_found', 'Merchant not found');
  }

  db.update(schema.merchants)
    .set({ status: 'suspended', updatedAt: new Date() })
    .where(eq(schema.merchants.id, id))
    .run();

  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.SUSPEND_MERCHANT,
    targetType: 'merchant',
    targetId: id,
    details: { ip: user.ipAddress },
  });

  return Response.json({ ok: true, message: 'Merchant suspended' });
}
