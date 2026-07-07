/**
 * GET  /api/admin/transactions — List transactions with search + filter.
 * POST /api/admin/transactions — Create transaction from panel (admin).
 *
 * Query params for GET:
 * - limit (default 50, max 200)
 * - offset (default 0)
 * - status (pending|paid|expired|all)
 * - customerRef (substring match)
 * - minAmount / maxAmount (range filter)
 * - startDate / endDate (ISO date, createdAt range)
 * - search (search across ID, customerRef)
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq, isNull, desc, count, and, ne, like, gte, lte, or } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { apiError } from '@/lib/api-auth';
import { generateQrisString } from '@/lib/qris';
import { getSetting } from '@/lib/settings';
import { generateUlid } from '@/lib/ulid';
import { validate, createPaymentSchema } from '@/lib/security/validation';
import { sanitizeMetadata } from '@/lib/security/xss';
import { sanitizeSearch } from '@/lib/security/sql-safety';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUS = ['pending', 'paid', 'expired'] as const;

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 200);
  const offset = parseInt(url.searchParams.get('offset') ?? '0', 10);
  const statusParam = url.searchParams.get('status') ?? 'all';
  const status = ALLOWED_STATUS.find((s) => s === statusParam);

  // Search + filter params
  const customerRef = sanitizeSearch(url.searchParams.get('customerRef'));
  const minAmount = url.searchParams.get('minAmount');
  const maxAmount = url.searchParams.get('maxAmount');
  const startDate = url.searchParams.get('startDate');
  const endDate = url.searchParams.get('endDate');
  const search = sanitizeSearch(url.searchParams.get('search'));

  // Build conditions
  const conditions = [];

  if (status) {
    conditions.push(eq(schema.transactions.status, status));
  }

  if (customerRef) {
    conditions.push(like(schema.transactions.customerRef, `%${customerRef}%`));
  }

  if (minAmount) {
    const min = parseInt(minAmount, 10);
    if (!Number.isNaN(min)) conditions.push(gte(schema.transactions.amountTotal, min));
  }

  if (maxAmount) {
    const max = parseInt(maxAmount, 10);
    if (!Number.isNaN(max)) conditions.push(lte(schema.transactions.amountTotal, max));
  }

  if (startDate) {
    const d = new Date(startDate);
    if (!Number.isNaN(d.getTime())) conditions.push(gte(schema.transactions.createdAt, d));
  }

  if (endDate) {
    const d = new Date(endDate);
    if (!Number.isNaN(d.getTime())) conditions.push(lte(schema.transactions.createdAt, d));
  }

  if (search) {
    // Search across ID (prefix) and customerRef (substring)
    conditions.push(
      or(
        like(schema.transactions.id, `%${search}%`),
        like(schema.transactions.customerRef, `%${search}%`),
      ),
    );
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const items = db
    .select({
      id: schema.transactions.id,
      amountBase: schema.transactions.amountBase,
      uniqueCode: schema.transactions.uniqueCode,
      amountTotal: schema.transactions.amountTotal,
      mode: schema.transactions.mode,
      status: schema.transactions.status,
      customerRef: schema.transactions.customerRef,
      createdAt: schema.transactions.createdAt,
      expiresAt: schema.transactions.expiresAt,
      paidAt: schema.transactions.paidAt,
      apiKeyLabel: schema.apiKeys.label,
      apiKeyPrefix: schema.apiKeys.keyPrefix,
    })
    .from(schema.transactions)
    .innerJoin(schema.apiKeys, eq(schema.transactions.apiKeyId, schema.apiKeys.id))
    .where(where)
    .orderBy(desc(schema.transactions.createdAt))
    .limit(limit)
    .offset(offset)
    .all();

  const totalRows = db.select({ count: count() }).from(schema.transactions).where(where).all();
  const total = totalRows[0]?.count ?? 0;

  return NextResponse.json({
    data: items.map((t) => ({
      ...t,
      apiKeyLabel: t.apiKeyLabel,
    })),
    pagination: { limit, offset, total },
    filters: {
      status: statusParam,
      customerRef,
      minAmount: minAmount ?? null,
      maxAmount: maxAmount ?? null,
      startDate: startDate ?? null,
      endDate: endDate ?? null,
      search,
    },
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
    return apiError(400, 'invalid_json', 'Request body must be valid JSON');
  }

  // L2: Validate
  const validation = validate(createPaymentSchema, body);
  if (!validation.success) {
    return apiError(400, validation.error, validation.details as Record<string, unknown>);
  }
  const input = validation.data;

  // L7: Sanitize metadata
  const metadata = input.metadata ? sanitizeMetadata(input.metadata) as Record<string, unknown> : null;

  // Get first active API key
  const apiKeyRows = db
    .select()
    .from(schema.apiKeys)
    .where(isNull(schema.apiKeys.revokedAt))
    .limit(1)
    .all();
  if (apiKeyRows.length === 0) {
    return apiError(500, 'no_api_key', 'No active API key found');
  }
  const apiKey = apiKeyRows[0];

  const staticQris = await getSetting('static_qris');
  if (!staticQris) {
    return apiError(500, 'qris_generation_failed', 'Static QRIS template not configured');
  }

  let uniqueCode: number | null = null;
  let amountTotal = input.amount;

  if (input.mode === 'server') {
    uniqueCode = db.transaction((tx) => {
      const usedRows = tx
        .select({ uniqueCode: schema.transactions.uniqueCode })
        .from(schema.transactions)
        .where(and(eq(schema.transactions.status, 'pending'), ne(schema.transactions.uniqueCode, null)))
        .all();
      const usedSet = new Set(usedRows.map((r) => r.uniqueCode!));
      for (let code = 0; code <= 999; code++) {
        if (!usedSet.has(code)) return code;
      }
      return null;
    });

    if (uniqueCode === null) {
      return apiError(409, 'unique_code_exhausted', 'All unique codes in use');
    }
    amountTotal = input.amount + uniqueCode;
  }

  const qrisString = generateQrisString(staticQris, amountTotal);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + (input.expiresInSeconds ?? 900) * 1000);
  const id = generateUlid();

  db.insert(schema.transactions)
    .values({
      id,
      apiKeyId: apiKey.id,
      amountBase: input.amount,
      uniqueCode,
      amountTotal,
      mode: input.mode,
      qrisString,
      customerRef: input.customerRef ?? null,
      metadataJson: metadata ? JSON.stringify(metadata) : null,
      expiresAt,
    })
    .run();

  // L5: Audit log
  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.CREATE_TRANSACTION,
    targetType: 'transaction',
    targetId: id,
    details: { amount: amountTotal, mode: input.mode, ip: user.ipAddress },
  });

  const baseUrl = new URL(request.url).origin;
  return NextResponse.json({
    id,
    amountBase: input.amount,
    uniqueCode,
    amountTotal,
    qrisString,
    qrisPngUrl: `${baseUrl}/api/payment/${id}/qris.png`,
    status: 'pending',
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });
}
