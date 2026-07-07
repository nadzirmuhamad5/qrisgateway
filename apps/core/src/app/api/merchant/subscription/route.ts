import { db, schema, eq, desc } from '@/lib/db';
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

  // Get current (active) subscription
  const currentSub = db.select({
    id: schema.merchantSubscriptions.id,
    status: schema.merchantSubscriptions.status,
    startedAt: schema.merchantSubscriptions.startedAt,
    expiresAt: schema.merchantSubscriptions.expiresAt,
    planName: schema.subscriptionPlans.name,
    planPrice: schema.subscriptionPlans.price,
  })
    .from(schema.merchantSubscriptions)
    .innerJoin(schema.subscriptionPlans, eq(schema.merchantSubscriptions.planId, schema.subscriptionPlans.id))
    .where(eq(schema.merchantSubscriptions.merchantId, merchantId))
    .orderBy(desc(schema.merchantSubscriptions.createdAt))
    .limit(1)
    .all();

  // Get available plans
  const plans = db.select({
    id: schema.subscriptionPlans.id,
    name: schema.subscriptionPlans.name,
    price: schema.subscriptionPlans.price,
    durationDays: schema.subscriptionPlans.durationDays,
  })
    .from(schema.subscriptionPlans)
    .where(eq(schema.subscriptionPlans.isActive, true))
    .all();

  return Response.json({
    current: currentSub[0] ?? null,
    available: plans,
  });
}
