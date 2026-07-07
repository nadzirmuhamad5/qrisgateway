import { headers } from 'next/headers';
import { db, schema, eq } from '@/lib/db';
import { verifyMerchantJwt } from './merchant-jwt';

export interface AuthenticatedMerchant {
  id: string;
  email: string;
}

export async function requireMerchant(): Promise<AuthenticatedMerchant> {
  const h = await headers();
  const authHeader = h.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new MerchantAuthError(401, 'unauthorized', 'Valid Bearer token required');
  }

  const token = authHeader.slice(7);
  const payload = await verifyMerchantJwt(token);
  if (!payload) {
    throw new MerchantAuthError(401, 'invalid_token', 'Token invalid or expired');
  }

  // Verify merchant exists and is not suspended
  const rows = db
    .select({ id: schema.merchants.id, email: schema.merchants.email, status: schema.merchants.status })
    .from(schema.merchants)
    .where(eq(schema.merchants.id, payload.sub))
    .limit(1)
    .all();

  if (rows.length === 0) {
    throw new MerchantAuthError(401, 'merchant_not_found', 'Merchant not found');
  }

  const merchant = rows[0];
  if (merchant.status === 'suspended') {
    throw new MerchantAuthError(403, 'account_suspended', 'Account suspended');
  }

  return { id: merchant.id, email: merchant.email };
}

export class MerchantAuthError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function merchantError(
  statusCode: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
) {
  return Response.json(
    { error: code, message, ...(details ? { details } : {}) },
    { status: statusCode },
  );
}
