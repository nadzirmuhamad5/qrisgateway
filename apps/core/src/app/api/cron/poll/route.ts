/**
 * POST /api/cron/poll — Vercel Cron Job (1-minute interval).
 * Auth via CRON_SECRET.
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, and, isNull, lt, gt, lte, asc, ne } from '@/lib/db';
import { getGoPayClient } from '@/lib/gopay';
import { getSetting, getSettingInt } from '@/lib/settings';
import { computeHmac } from '@/lib/crypto';
import { generateUlid } from '@/lib/ulid';
import { purgeOldAuditLogs } from '@/lib/security/retention';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const WEBHOOK_BACKOFF_SCHEDULE = [1, 4, 16, 64, 60];
const WEBHOOK_TIMEOUT_MS = 10_000;
const WEBHOOK_USER_AGENT = 'QRIS-Gateway/1.0';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const expected = `Bearer ${process.env.CRON_SECRET}`;

  if (process.env.CRON_SECRET && authHeader !== expected) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  console.log('[cron] poll started at', new Date().toISOString());

  const stats = {
    expiredMarked: 0,
    mutationsFetched: 0,
    paidMatched: 0,
    webhooksDispatched: 0,
    webhooksRetried: 0,
    auditLogsPurged: 0,
    errors: [] as string[],
  };

  try {
    // 0. Purge old audit logs (retention policy, default 90 days)
    try {
      const retention = await purgeOldAuditLogs();
      stats.auditLogsPurged = retention.deleted;
      if (retention.deleted > 0) {
        console.log(`[cron] purged ${retention.deleted} audit logs older than ${retention.retentionDays} days`);
      }
    } catch (err) {
      console.error('[cron] audit log purge failed:', err);
      stats.errors.push(`audit_purge: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 1. Mark expired transactions
    const now = new Date();
    const expiredTxs = db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.status, 'pending'), lt(schema.transactions.expiresAt, now)))
      .all();

    for (const tx of expiredTxs) {
      db.update(schema.transactions)
        .set({ status: 'expired', expiredAt: now, updatedAt: now })
        .where(and(eq(schema.transactions.id, tx.id), eq(schema.transactions.status, 'pending')))
        .run();
      stats.expiredMarked++;
      console.log(`[cron] tx ${tx.id} marked expired`);
      await enqueueWebhook(tx.id, 'expired');
    }

    // 2. Poll GoPay mutations
    const pendingCount = db
      .select({ count: schema.transactions.id })
      .from(schema.transactions)
      .where(eq(schema.transactions.status, 'pending'))
      .all().length;

    if (pendingCount > 0) {
      try {
        const client = getGoPayClient();
        const result = await client.listMutations({ limit: 50 });
        stats.mutationsFetched = result.mutations.length;
        console.log(`[cron] fetched ${result.mutations.length} mutations`);

        const tolerance = await getSettingInt('amount_tolerance', 0);

        for (const mutation of result.mutations) {
          if (mutation.type !== 'credit' || mutation.amount <= 0) continue;

          const minAmount = mutation.amount - tolerance;
          const maxAmount = mutation.amount + tolerance;

          // Find matching pending transaction (L6: parameterized query)
          const candidates = db
            .select()
            .from(schema.transactions)
            .where(
              and(
                eq(schema.transactions.status, 'pending'),
                isNull(schema.transactions.matchedMutationId),
                gt(schema.transactions.amountTotal, minAmount - 1),
                lt(schema.transactions.amountTotal, maxAmount + 1),
                gt(schema.transactions.expiresAt, now),
              ),
            )
            .orderBy(asc(schema.transactions.createdAt))
            .limit(1)
            .all();

          if (candidates.length === 0) continue;

          const tx = candidates[0];

          // Atomic update — only if still pending (L7: prevents double-settle)
          const updateResult = db
            .update(schema.transactions)
            .set({
              status: 'paid',
              paidAt: now,
              matchedMutationId: mutation.id,
              matchedAmount: mutation.amount,
              updatedAt: now,
            })
            .where(and(eq(schema.transactions.id, tx.id), eq(schema.transactions.status, 'pending')))
            .run();

          if (updateResult.changes > 0) {
            stats.paidMatched++;
            console.log(`[cron] tx ${tx.id} paid (mutation ${mutation.id}, amount ${mutation.amount})`);
            await enqueueWebhook(tx.id, 'paid', mutation);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[cron] GoPay poll failed:', msg);
        stats.errors.push(`gopay_poll: ${msg}`);
      }
    }

    // 3. Retry failed/pending webhook deliveries
    const pendingDeliveries = db
      .select()
      .from(schema.webhookDeliveries)
      .where(
        and(
          eq(schema.webhookDeliveries.status, 'pending'),
          lte(schema.webhookDeliveries.nextRetryAt, now),
        ),
      )
      .limit(20)
      .all();

    for (const delivery of pendingDeliveries) {
      const txRows = db
        .select()
        .from(schema.transactions)
        .where(eq(schema.transactions.id, delivery.transactionId))
        .limit(1)
        .all();
      if (txRows.length === 0) continue;
      stats.webhooksRetried++;
      await processWebhookDelivery(delivery, txRows[0]);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[cron] fatal:', msg);
    stats.errors.push(`fatal: ${msg}`);
  }

  console.log('[cron] poll completed:', stats);
  return Response.json({ ok: true, stats, timestamp: new Date().toISOString() });
}

async function enqueueWebhook(
  transactionId: string,
  event: 'paid' | 'expired',
  mutation?: { id: string; amount: number },
): Promise<void> {
  const webhookUrl = await getSetting('webhook_url');
  if (!webhookUrl) {
    console.warn('[cron] webhook_url not set, skipping');
    return;
  }

  const txRows = db
    .select()
    .from(schema.transactions)
    .where(eq(schema.transactions.id, transactionId))
    .limit(1)
    .all();
  if (txRows.length === 0) return;
  const tx = txRows[0];

  const deliveryId = generateUlid();
  let payload: Record<string, unknown>;

  if (event === 'paid' && mutation) {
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
        mutation_id: mutation.id,
        matched_amount: mutation.amount,
      },
      delivery_id: deliveryId,
      attempt: 1,
    };
  } else {
    payload = {
      event: 'expired',
      transaction_id: tx.id,
      amount_total: tx.amountTotal,
      expired_at: (tx.expiredAt ?? tx.expiresAt).toISOString(),
      delivery_id: deliveryId,
      attempt: 1,
    };
  }

  const payloadStr = JSON.stringify(payload);

  const delivery = db
    .insert(schema.webhookDeliveries)
    .values({
      id: deliveryId,
      transactionId: tx.id,
      event,
      url: webhookUrl,
      attempt: 1,
      isManual: false,
      payload: payloadStr,
      status: 'pending',
    })
    .returning()
    .all()[0];

  await processWebhookDelivery(delivery, tx);
}

async function processWebhookDelivery(
  delivery: {
    id: string;
    transactionId: string;
    event: string;
    url: string;
    attempt: number;
    payload: string;
  },
  tx: { id: string; amountTotal: number },
): Promise<void> {
  const secret = await getSetting('webhook_secret');
  const signature = secret ? computeHmac(secret, delivery.payload) : '';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  let statusCode: number | null = null;
  let responseBody: string | null = null;
  let success = false;

  try {
    const response = await fetch(delivery.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Event': delivery.event,
        'X-Signature': signature,
        'X-Delivery-Id': delivery.id,
        'X-Attempt': delivery.attempt.toString(),
        'User-Agent': WEBHOOK_USER_AGENT,
      },
      body: delivery.payload,
      signal: controller.signal,
    });

    statusCode = response.status;
    responseBody = (await response.text()).slice(0, 4096);
    success = response.status >= 200 && response.status < 300;
  } catch (err) {
    console.error(`[cron] webhook ${delivery.id} failed:`, err);
    responseBody = err instanceof Error ? err.message : String(err);
  } finally {
    clearTimeout(timeout);
  }

  const now = new Date();
  const maxAttempts = await getSettingInt('webhook_max_attempts', 5);
  const shouldRetry = !success && delivery.attempt < maxAttempts;
  const nextRetryAt = shouldRetry
    ? new Date(now.getTime() + (WEBHOOK_BACKOFF_SCHEDULE[Math.min(delivery.attempt - 1, WEBHOOK_BACKOFF_SCHEDULE.length - 1)] ?? 60) * 1000)
    : null;

  db.update(schema.webhookDeliveries)
    .set({
      status: success ? 'success' : 'failed',
      statusCode,
      responseBody,
      deliveredAt: now,
      nextRetryAt,
    })
    .where(eq(schema.webhookDeliveries.id, delivery.id))
    .run();

  console.log(`[cron] webhook ${delivery.id} ${success ? 'success' : 'failed'} (attempt ${delivery.attempt})`);
}
