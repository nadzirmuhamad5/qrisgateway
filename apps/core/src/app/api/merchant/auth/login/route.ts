import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { verifyPassword } from '@/lib/crypto';
import { signMerchantJwt } from '@/lib/merchant-jwt';
import { merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON body');
  }

  const { email, password } = body;
  if (!email || !password) {
    return merchantError(400, 'missing_fields', 'email and password required');
  }

  const rows = db.select()
    .from(schema.merchants)
    .where(eq(schema.merchants.email, email.toLowerCase()))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(401, 'invalid_credentials', 'Email or password incorrect');
  }

  const merchant = rows[0];

  // Check locked
  if (merchant.lockedUntil && merchant.lockedUntil > new Date()) {
    return merchantError(423, 'account_locked', 'Account temporarily locked. Try again later.');
  }

  // Verify password
  const valid = verifyPassword(password, {
    hash: merchant.passwordHash,
    salt: merchant.salt,
    n: merchant.scryptN,
    r: merchant.scryptR,
    p: merchant.scryptP,
    dklen: merchant.scryptDklen,
  });

  if (!valid) {
    const attempts = merchant.failedAttempts + 1;
    const updates: Record<string, unknown> = { failedAttempts: attempts };
    if (attempts >= 5) {
      updates.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
    }
    db.update(schema.merchants)
      .set(updates)
      .where(eq(schema.merchants.id, merchant.id))
      .run();
    return merchantError(401, 'invalid_credentials', 'Email or password incorrect');
  }

  // Reset failed attempts on successful login
  db.update(schema.merchants)
    .set({ failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(schema.merchants.id, merchant.id))
    .run();

  const token = await signMerchantJwt({ sub: merchant.id, email: merchant.email });

  return Response.json({
    token,
    merchant: {
      id: merchant.id,
      email: merchant.email,
      name: merchant.name,
      status: merchant.status,
    },
  });
}
