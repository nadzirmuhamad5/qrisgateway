import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const rows = db.select({
    id: schema.transactions.id,
    status: schema.transactions.status,
    amountTotal: schema.transactions.amountTotal,
    createdAt: schema.transactions.createdAt,
    expiresAt: schema.transactions.expiresAt,
    paidAt: schema.transactions.paidAt,
  }).from(schema.transactions).where(eq(schema.transactions.id, id)).limit(1).all();

  if (rows.length === 0) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }

  return Response.json(rows[0]);
}
