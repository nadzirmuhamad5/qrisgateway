/**
 * GET /api/payment/[id]/qris.png — Download QRIS PNG.
 */

import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { apiError } from '@/lib/api-auth';
import { isValidId } from '@/lib/security/sql-safety';
import QRCode from 'qrcode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!isValidId(id)) {
    return apiError(400, 'invalid_id', 'Invalid transaction ID format');
  }

  const rows = db
    .select()
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return apiError(404, 'not_found', 'Transaction not found');
  }

  const tx = rows[0];

  if (tx.status === 'expired') {
    return apiError(409, 'expired', 'Transaction already expired, QRIS no longer valid');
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
