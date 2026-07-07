/**
 * POST /api/admin/webhook/resend — Manually resend webhook.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq, desc } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { computeHmac } from '@/lib/crypto';
import { getSetting, getSettingInt } from '@/lib/settings';
import { validate, resendWebhookSchema } from '@/lib/security/validation';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';
import { isValidId } from '@/lib/security/sql-safety';
import { generateUlid } from '@/lib/ulid';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WEBHOOK_TIMEOUT_MS = 10_000;
const WEBHOOK_USER_AGENT = 'QRIS-Gateway/1.0';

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
  const validation = validate(resendWebhookSchema, body);
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, details: validation.details },
      { status: 400 },
    );
  }
  const { transactionId, event } = validation.data;

  // L6: Validate ID
  if (!isValidId(transactionId)) {
    return NextResponse.json({ error: 'invalid_id', message: 'Invalid transaction ID' }, { status: 400 });
  }

  const txRows = db.select().from(schema.transactions).where(eq(schema.transactions.id, transactionId)).limit(1).all();
  if (txRows.length === 0) {
    return NextResponse.json({ error: 'not_found', message: 'Transaction not found' }, { status: 404 });
  }
  const tx = txRows[0];

  // Find max attempt
  const lastDeliveries = db
    .select({ attempt: schema.webhookDeliveries.attempt })
    .from(schema.webhookDeliveries)
    .where(eq(schema.webhookDeliveries.transactionId, tx.id))
    .orderBy(desc(schema.webhookDeliveries.attempt))
    .limit(1)
    .all();
  const nextAttempt = (lastDeliveries[0]?.attempt ?? 0) + 1;

  const webhookUrl = await getSetting('webhook_url');
  if (!webhookUrl) {
    return NextResponse.json({ error: 'no_webhook_url', message: 'webhook_url not configured' }, { status: 400 });
  }

  const deliveryId = generateUlid();
  let payload: Record<string, unknown>;

  if (event === 'paid') {
    payload = {
      event: 'paid',
      transaction_id: tx.id,
      amount_base: tx.amountBase,
      unique_code: tx.uniqueCode,
      amount_total: tx.amountTotal,
      mode: tx.mode,
      customer_ref: tx.customerRef,
      metadata: tx.metadataJson ? JSON.parse(tx.metadataJson) : null,
      paid_at: (tx.paidAt ?? new Date()).toISOString(),
      settlement: {
        mutation_id: tx.matchedMutationId ?? 'manual-resend',
        matched_amount: tx.matchedAmount ?? tx.amountTotal,
      },
      delivery_id: deliveryId,
      attempt: nextAttempt,
    };
  } else {
    payload = {
      event: 'expired',
      transaction_id: tx.id,
      amount_total: tx.amountTotal,
      expired_at: (tx.expiredAt ?? tx.expiresAt).toISOString(),
      delivery_id: deliveryId,
      attempt: nextAttempt,
    };
  }

  const payloadStr = JSON.stringify(payload);

  db.insert(schema.webhookDeliveries)
    .values({
      id: deliveryId,
      transactionId: tx.id,
      event,
      url: webhookUrl,
      attempt: nextAttempt,
      isManual: true,
      triggeredBy: user.adminUserId,
      payload: payloadStr,
      status: 'pending',
    })
    .run();

  // Send immediately
  const secret = await getSetting('webhook_secret');
  const signature = secret ? computeHmac(secret, payloadStr) : '';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  let statusCode: number | null = null;
  let responseBody: string | null = null;
  let success = false;

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Event': event,
        'X-Signature': signature,
        'X-Delivery-Id': deliveryId,
        'X-Attempt': nextAttempt.toString(),
        'User-Agent': WEBHOOK_USER_AGENT,
      },
      body: payloadStr,
      signal: controller.signal,
    });

    statusCode = response.status;
    responseBody = (await response.text()).slice(0, 4096);
    success = response.status >= 200 && response.status < 300;
  } catch (err) {
    responseBody = err instanceof Error ? err.message : String(err);
  } finally {
    clearTimeout(timeout);
  }

  const now = new Date();
  db.update(schema.webhookDeliveries)
    .set({
      status: success ? 'success' : 'failed',
      statusCode,
      responseBody,
      deliveredAt: now,
    })
    .where(eq(schema.webhookDeliveries.id, deliveryId))
    .run();

  // L5: Audit log
  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.RESEND_WEBHOOK,
    targetType: 'transaction',
    targetId: tx.id,
    details: { event, attempt: nextAttempt, success, statusCode, ip: user.ipAddress },
  });

  return NextResponse.json({
    ok: success,
    deliveryId,
    attempt: nextAttempt,
    statusCode,
    responseBody: responseBody?.slice(0, 500),
  });
}
