/**
 * POST /api/payment — Create a new QRIS transaction.
 * GET  /api/payments — List pending transactions.
 *
 * Security layers applied:
 * - L1: Security headers (via middleware)
 * - L2: Zod input validation
 * - L3: Rate limiting (via middleware)
 * - L6: SQL safety (parameterized via Drizzle)
 * - L7: XSS prevention (metadata sanitized)
 * - L8: Body size limit (16KB)
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, and, isNull, lt, asc, ne } from '@/lib/db';
import { requireApiKey, apiError } from '@/lib/api-auth';
import { generateQrisString } from '@/lib/qris';
import { getSetting } from '@/lib/settings';
import { generateUlid } from '@/lib/ulid';
import { validate, createPaymentSchema, listPaymentsSchema } from '@/lib/security/validation';
import { sanitizeMetadata } from '@/lib/security/xss';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  let apiKey: Awaited<ReturnType<typeof requireApiKey>>;
  try {
    apiKey = await requireApiKey();
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return apiError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, 'invalid_json', 'Request body must be valid JSON');
  }

  // L2: Validate input with Zod
  const validation = validate(createPaymentSchema, body);
  if (!validation.success) {
    return apiError(400, validation.error, validation.details as Record<string, unknown>);
  }
  const input = validation.data;

  // L7: Sanitize metadata (strip HTML, prevent prototype pollution)
  const metadata = input.metadata ? sanitizeMetadata(input.metadata) as Record<string, unknown> : null;

  // Trial limits check for merchant API keys
  if (apiKey.merchantId) {
    const merchantRows = db.select({
      status: schema.merchants.status,
      trialEndsAt: schema.merchants.trialEndsAt,
    })
      .from(schema.merchants)
      .where(eq(schema.merchants.id, apiKey.merchantId))
      .limit(1)
      .all();

    if (merchantRows.length > 0) {
      const merchant = merchantRows[0];

      if (merchant.status === 'trial') {
        if (merchant.trialEndsAt && new Date() > merchant.trialEndsAt) {
          return apiError(403, 'trial_expired', 'Your trial has ended. Please subscribe to continue.');
        }

        const trialMaxAmount = parseInt(await getSetting('merchant_trial_max_amount') ?? '1000000', 10);
        if (input.amount > trialMaxAmount) {
          return apiError(403, 'trial_limit_exceeded',
            `Trial limited to Rp ${trialMaxAmount.toLocaleString('id-ID')} per transaction`);
        }

        const trialMaxTx = parseInt(await getSetting('merchant_trial_max_transactions') ?? '10', 10);
        const txCount = db.select({ count: schema.transactions.id })
          .from(schema.transactions)
          .where(eq(schema.transactions.merchantId, apiKey.merchantId))
          .all();
        if (txCount.length >= trialMaxTx) {
          return apiError(403, 'trial_limit_exceeded',
            `Trial limited to ${trialMaxTx} transactions. Please subscribe.`);
        }
      } else if (merchant.status !== 'active') {
        return apiError(403, 'account_inactive', 'Account is not active. Please check your subscription.');
      }
    }
  }

  // Resolve QRIS template: merchant's config > default static
  let qrisSource: string | null = null;
  if (apiKey.merchantId) {
    const configRows = db
      .select({ qrisTemplate: schema.merchantQrisConfigs.qrisTemplate })
      .from(schema.merchantQrisConfigs)
      .where(and(
        eq(schema.merchantQrisConfigs.merchantId, apiKey.merchantId),
        eq(schema.merchantQrisConfigs.isActive, true),
      ))
      .limit(1)
      .all();
    if (configRows.length > 0) {
      qrisSource = configRows[0].qrisTemplate;
    }
  }
  if (!qrisSource) {
    qrisSource = await getSetting('static_qris');
  }
  if (!qrisSource) {
    return apiError(
      500,
      'qris_generation_failed',
      'QRIS template not configured.',
    );
  }

  // Reserve unique code (server mode) — atomic via DB transaction
  let uniqueCode: number | null = null;
  let amountTotal = input.amount;

  if (input.mode === 'server') {
    // Use transaction to ensure atomicity
    uniqueCode = db.transaction((tx) => {
      const usedRows = tx
        .select({ uniqueCode: schema.transactions.uniqueCode })
        .from(schema.transactions)
        .where(and(eq(schema.transactions.status, 'pending'), ne(schema.transactions.uniqueCode, null)))
        .all();
      const usedSet = new Set(usedRows.map((r) => r.uniqueCode!));

      for (let code = 0; code <= 999; code++) {
        if (!usedSet.has(code)) {
          return code;
        }
      }
      return null;
    });

    if (uniqueCode === null) {
      return apiError(
        409,
        'unique_code_exhausted',
        'All unique codes 0-999 are currently in use by pending transactions',
      );
    }
    amountTotal = input.amount + uniqueCode;
  }

  // Generate QRIS string
  let qrisString: string;
  try {
    qrisString = generateQrisString(qrisSource, amountTotal);
  } catch (err) {
    return apiError(500, 'qris_generation_failed', (err as Error).message);
  }

  // Create transaction
  const now = new Date();
  const expiresInSec = input.expiresInSeconds ?? 900;
  const expiresAt = new Date(now.getTime() + expiresInSec * 1000);
  const id = generateUlid();

  try {
      db.insert(schema.transactions)
        .values({
          id,
          apiKeyId: apiKey.id,
          merchantId: apiKey.merchantId ?? null,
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

    const baseUrl = new URL(request.url).origin;
    const paymentPageUrl = input.redirectUrl
      ? `${baseUrl}/pay/${id}?redirectUrl=${encodeURIComponent(input.redirectUrl)}`
      : `${baseUrl}/pay/${id}`;
    return Response.json({
      id,
      amountBase: input.amount,
      uniqueCode,
      amountTotal,
      mode: input.mode,
      status: 'pending',
      qrisString,
      qrisPngUrl: `${baseUrl}/api/payment/${id}/qris.png`,
      paymentPageUrl,
      customerRef: input.customerRef ?? null,
      metadata,
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    console.error('Failed to create transaction:', err);
    return apiError(500, 'db_error', 'Failed to create transaction');
  }
}

export async function GET(request: NextRequest) {
  let apiKey: Awaited<ReturnType<typeof requireApiKey>>;
  try {
    apiKey = await requireApiKey();
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return apiError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const url = new URL(request.url);
  const validation = validate(listPaymentsSchema, {
    limit: url.searchParams.get('limit') ?? undefined,
    offset: url.searchParams.get('offset') ?? undefined,
  });
  if (!validation.success) {
    return apiError(400, validation.error, validation.details as Record<string, unknown>);
  }
  const { limit, offset } = validation.data;

  const [items, totalRows] = db.transaction((tx) => {
    const items = tx
      .select()
      .from(schema.transactions)
      .where(eq(schema.transactions.status, 'pending'))
      .orderBy(asc(schema.transactions.expiresAt))
      .limit(limit)
      .offset(offset)
      .all();

    const totalRows = tx
      .select({ count: schema.transactions.id })
      .from(schema.transactions)
      .where(eq(schema.transactions.status, 'pending'))
      .all();

    return [items, totalRows] as const;
  });

  return Response.json({
    data: items.map((t) => ({
      id: t.id,
      amountTotal: t.amountTotal,
      status: t.status,
      customerRef: t.customerRef,
      expiresAt: t.expiresAt.toISOString(),
      createdAt: t.createdAt.toISOString(),
    })),
    pagination: { limit, offset, total: totalRows.length },
  });
}
