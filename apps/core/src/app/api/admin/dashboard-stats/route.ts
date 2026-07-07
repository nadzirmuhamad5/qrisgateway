/**
 * GET /api/admin/dashboard-stats — Stats for admin dashboard.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq, and, gte, count } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);

  const pendingCount = db.select({ count: count() }).from(schema.transactions).where(eq(schema.transactions.status, 'pending')).all()[0]?.count ?? 0;
  const paidCount = db.select({ count: count() }).from(schema.transactions).where(and(eq(schema.transactions.status, 'paid'), gte(schema.transactions.paidAt, yesterday))).all()[0]?.count ?? 0;
  const expiredCount = db.select({ count: count() }).from(schema.transactions).where(and(eq(schema.transactions.status, 'expired'), gte(schema.transactions.expiredAt, yesterday))).all()[0]?.count ?? 0;

  const paidTxns = db
    .select({ amountTotal: schema.transactions.amountTotal })
    .from(schema.transactions)
    .where(and(eq(schema.transactions.status, 'paid'), gte(schema.transactions.paidAt, yesterday)))
    .all();
  const volume24h = paidTxns.reduce((sum, t) => sum + t.amountTotal, 0);

  return NextResponse.json({
    pending: pendingCount,
    paid24h: paidCount,
    expired24h: expiredCount,
    volume24h,
  });
}
