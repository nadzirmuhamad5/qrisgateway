/**
 * GET /api/admin/merchants — List all merchants for admin panel.
 */

import { db, schema, desc } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { apiError } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return apiError(401, 'unauthorized', 'Admin access required');
  }

  const merchants = db
    .select({
      id: schema.merchants.id,
      email: schema.merchants.email,
      name: schema.merchants.name,
      status: schema.merchants.status,
      trialEndsAt: schema.merchants.trialEndsAt,
      createdAt: schema.merchants.createdAt,
      lastLoginAt: schema.merchants.lastLoginAt,
    })
    .from(schema.merchants)
    .orderBy(desc(schema.merchants.createdAt))
    .all();

  return Response.json({ data: merchants });
}
