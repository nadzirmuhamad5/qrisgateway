import { db, schema, eq, and, desc, count, isNull } from '@/lib/db';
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

  // Transaction stats
  const txStats = db.transaction((tx) => {
    const totalTx = tx.select({ value: count() })
      .from(schema.transactions)
      .where(eq(schema.transactions.merchantId, merchantId))
      .all();

    const totalAmount = tx.select({ total: schema.transactions.amountTotal })
      .from(schema.transactions)
      .where(and(
        eq(schema.transactions.merchantId, merchantId),
        eq(schema.transactions.status, 'paid')
      ))
      .all();

    const pendingTx = tx.select({ value: count() })
      .from(schema.transactions)
      .where(and(
        eq(schema.transactions.merchantId, merchantId),
        eq(schema.transactions.status, 'pending')
      ))
      .all();

    return {
      totalTransactions: totalTx[0]?.value ?? 0,
      totalPaidAmount: totalAmount.reduce((sum, r) => sum + r.total, 0),
      pendingTransactions: pendingTx[0]?.value ?? 0,
    };
  });

  // Active API keys count
  const apiKeysCount = db.select({ value: count() })
    .from(schema.apiKeys)
    .where(and(
      eq(schema.apiKeys.merchantId, merchantId),
      isNull(schema.apiKeys.revokedAt)
    ))
    .all();

  // Current subscription
  const currentSub = db.select({
    status: schema.merchantSubscriptions.status,
    planName: schema.subscriptionPlans.name,
    expiresAt: schema.merchantSubscriptions.expiresAt,
    startedAt: schema.merchantSubscriptions.startedAt,
  })
    .from(schema.merchantSubscriptions)
    .innerJoin(schema.subscriptionPlans, eq(schema.merchantSubscriptions.planId, schema.subscriptionPlans.id))
    .where(eq(schema.merchantSubscriptions.merchantId, merchantId))
    .orderBy(desc(schema.merchantSubscriptions.createdAt))
    .limit(1)
    .all();

  return Response.json({
    totalTransactions: txStats.totalTransactions,
    totalPaidAmount: txStats.totalPaidAmount,
    pendingTransactions: txStats.pendingTransactions,
    activeApiKeys: apiKeysCount[0]?.value ?? 0,
    currentSubscription: currentSub[0] ?? null,
  });
}
