/**
 * GET /api/admin/transactions/[id]/qris.png — Download QRIS PNG (session auth).
 * For admin panel display — uses session cookie instead of API key.
 */

import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { isValidId } from '@/lib/security/sql-safety';
import QRCode from 'qrcode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const { id } = await params;

  if (!isValidId(id)) {
    return Response.json({ error: 'invalid_id', message: 'Invalid transaction ID format' }, { status: 400 });
  }

  const rows = db
    .select()
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ error: 'not_found', message: 'Transaction not found' }, { status: 404 });
  }

  const tx = rows[0];

  if (tx.status === 'expired') {
    return Response.json(
      { error: 'expired', message: 'Transaction already expired, QRIS no longer valid' },
      { status: 409 },
    );
  }

  const pngBuffer = await QRCode.toBuffer(tx.qrisString, {
    type: 'png',
    scale: 8,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  return new Response(pngBuffer as BodyInit, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store',
      'Content-Length': pngBuffer.length.toString(),
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
