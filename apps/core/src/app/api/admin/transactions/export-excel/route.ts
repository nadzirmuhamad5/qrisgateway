/**
 * GET /api/admin/transactions/export-excel — Export transactions as .xlsx.
 * Same filters as /transactions + /transactions/export (CSV).
 */

import { NextRequest } from 'next/server';
import { db, schema, eq, and, like, gte, lte, or, desc } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { sanitizeSearch } from '@/lib/security/sql-safety';
import { buildExcelWorkbook, excelResponse, type ExcelColumn } from '@/lib/excel';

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

  const columns: ExcelColumn[] = [
    { header: 'ID', key: 'id', width: 28 },
    { header: 'Amount Base', key: 'amountBase', width: 14, format: '#,##0' },
    { header: 'Unique Code', key: 'uniqueCode', width: 12 },
    { header: 'Amount Total', key: 'amountTotal', width: 14, format: '#,##0' },
    { header: 'Mode', key: 'mode', width: 10 },
    { header: 'Status', key: 'status', width: 10 },
    { header: 'Customer Ref', key: 'customerRef', width: 18 },
    { header: 'Created At', key: 'createdAt', width: 22 },
    { header: 'Expires At', key: 'expiresAt', width: 22 },
    { header: 'Paid At', key: 'paidAt', width: 22 },
    { header: 'Expired At', key: 'expiredAt', width: 22 },
    { header: 'Matched Mutation ID', key: 'matchedMutationId', width: 24 },
    { header: 'Matched Amount', key: 'matchedAmount', width: 14, format: '#,##0' },
    { header: 'API Key Label', key: 'apiKeyLabel', width: 18 },
  ];

  const rows = items.map((t) => ({
    id: t.id,
    amountBase: t.amountBase,
    uniqueCode: t.uniqueCode ?? '',
    amountTotal: t.amountTotal,
    mode: t.mode,
    status: t.status,
    customerRef: t.customerRef ?? '',
    createdAt: t.createdAt.toISOString(),
    expiresAt: t.expiresAt.toISOString(),
    paidAt: t.paidAt?.toISOString() ?? '',
    expiredAt: t.expiredAt?.toISOString() ?? '',
    matchedMutationId: t.matchedMutationId ?? '',
    matchedAmount: t.matchedAmount ?? '',
    apiKeyLabel: t.apiKeyLabel,
  }));

  const buffer = await buildExcelWorkbook([{ name: 'Transactions', columns, rows }]);
  const dateStr = new Date().toISOString().slice(0, 10);
  return excelResponse(`transactions-${dateStr}.xlsx`, buffer);
}
