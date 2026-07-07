import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { generateQrisString } from '@/lib/qris';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { plan_id?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.plan_id) {
    return merchantError(400, 'missing_plan', 'plan_id required');
  }

  const plans = db.select()
    .from(schema.subscriptionPlans)
    .where(eq(schema.subscriptionPlans.id, body.plan_id))
    .limit(1)
    .all();

  if (plans.length === 0) {
    return merchantError(404, 'plan_not_found', 'Subscription plan not found');
  }

  const plan = plans[0];

  // Get merchant's QRIS template for the payment
  const qrisConfigs = db.select({ qrisTemplate: schema.merchantQrisConfigs.qrisTemplate })
    .from(schema.merchantQrisConfigs)
    .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (qrisConfigs.length === 0) {
    return merchantError(400, 'qris_not_configured', 'Configure your QRIS first before subscribing');
  }

  const txId = generateUlid();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const qrisString = generateQrisString(qrisConfigs[0].qrisTemplate, plan.price);

  // Use first available API key for reference
  const apiKeys = db.select({ id: schema.apiKeys.id })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.merchantId, merchantId))
    .limit(1)
    .all();

  db.insert(schema.transactions).values({
    id: txId,
    apiKeyId: apiKeys[0]?.id ?? 'subscription',
    amountBase: plan.price,
    amountTotal: plan.price,
    mode: 'server',
    qrisString,
    merchantId,
    status: 'pending',
    metadataJson: JSON.stringify({ _type: 'subscription_payment', _plan_id: plan.id, _plan_name: plan.name }),
    expiresAt,
  }).run();

  // Create pending subscription record
  db.insert(schema.merchantSubscriptions).values({
    id: generateUlid(),
    merchantId,
    planId: plan.id,
    status: 'pending_payment',
    paymentTransactionId: txId,
  }).run();

  // Payment page is always served by the core app, not via merchant proxy
  const paymentOrigin = process.env.PAYMENT_PAGE_URL ?? 'http://localhost:3000';
  return Response.json({
    transactionId: txId,
    amountTotal: plan.price,
    qrisPngUrl: `${paymentOrigin}/api/payment/${txId}/qris.png`,
    paymentPageUrl: `${paymentOrigin}/pay/${txId}`,
    plan: { name: plan.name, price: plan.price },
    expiresAt: expiresAt.toISOString(),
  });
}
