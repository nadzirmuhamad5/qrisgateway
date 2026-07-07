/**
 * GET /api/health — Health check (no auth).
 */

import { db, schema, count } from '@/lib/db';
import { validateSecrets } from '@/lib/security/secrets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const totalRows = db
      .select({ count: count() })
      .from(schema.transactions)
      .where(eq(schema.transactions.status, 'pending'))
      .all();
    const pendingCount = totalRows[0]?.count ?? 0;

    return Response.json({
      status: 'ok',
      db: 'ok',
      pending_count: pendingCount,
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      secrets_validated: validateSecrets().ok,
    });
  } catch (err) {
    return Response.json(
      {
        status: 'error',
        db: 'error',
        message: err instanceof Error ? err.message : 'Unknown error',
      },
      { status: 503 },
    );
  }
}

import { eq } from 'drizzle-orm';
