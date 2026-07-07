/**
 * GET /api/admin/transactions/export — Export transactions as CSV.
 * Up to 10,000 rows max.
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, and, like, gte, lte, or, desc } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { sanitizeSearch } from '@/lib/security/sql-safety';
import { csvDocument, csvResponse } from '@/lib/csv';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_EXPORT = 10_000;
const ALLOWED_STATUS = ['pending', 'paid', 'expired'] as const;

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const statusParam = url.searchParams.get('status') ?? 'all';
  const status = ALLOWED_STATUS.find((s) => s === statusParam);
  const customerRef = sanitizeSearch(url.searchParams.get('customerRef'));
  const minAmount = url.searchParams.get('minAmount');
  const maxAmount = url.searchParams.get('maxAmount');
  const startDate = url.searchParams.get('startDate');
  const endDate = url.searchParams.get('endDate');
  const search = sanitizeSearch(url.searchParams.get('search'));

  const conditions = [];
  if (status) conditions.push(eq(schema.transactions.status, status));
  if (customerRef) conditions.push(like(schema.transactions.customerRef, `%${customerRef}%`));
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
      expiredAt: schema.transactions.expiredAt,
      matchedMutationId: schema.transactions.matchedMutationId,
      matchedAmount: schema.transactions.matchedAmount,
      apiKeyLabel: schema.apiKeys.label,
    })
    .from(schema.transactions)
    .innerJoin(schema.apiKeys, eq(schema.transactions.apiKeyId, schema.apiKeys.id))
    .where(where)
    .orderBy(desc(schema.transactions.createdAt))
    .limit(MAX_EXPORT)
    .all();

  const headers = [
    'ID', 'Amount Base', 'Unique Code', 'Amount Total', 'Mode', 'Status',
    'Customer Ref', 'Created At', 'Expires At', 'Paid At', 'Expired At',
    'Matched Mutation ID', 'Matched Amount', 'API Key Label',
  ];

  const rows = items.map((t) => [
    t.id, t.amountBase, t.uniqueCode ?? '', t.amountTotal, t.mode, t.status,
    t.customerRef ?? '', t.createdAt.toISOString(), t.expiresAt.toISOString(),
    t.paidAt?.toISOString() ?? '', t.expiredAt?.toISOString() ?? '',
    t.matchedMutationId ?? '', t.matchedAmount ?? '', t.apiKeyLabel,
  ]);

  const csv = csvDocument(headers, rows);
  const dateStr = new Date().toISOString().slice(0, 10);
  return csvResponse(`transactions-${dateStr}.csv`, csv);
}
