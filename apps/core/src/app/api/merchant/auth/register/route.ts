import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { hashPassword } from '@/lib/crypto';
import { signMerchantJwt } from '@/lib/merchant-jwt';
import { merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string; name?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON body');
  }

  const { email, password, name } = body;
  if (!email || !password || !name) {
    return merchantError(400, 'missing_fields', 'email, password, and name required');
  }
  if (password.length < 6) {
    return merchantError(400, 'weak_password', 'Password must be at least 6 characters');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return merchantError(400, 'invalid_email', 'Invalid email format');
  }

  // Check duplicate email
  const existing = db.select({ id: schema.merchants.id })
    .from(schema.merchants)
    .where(eq(schema.merchants.email, email.toLowerCase()))
    .limit(1)
    .all();

  if (existing.length > 0) {
    return merchantError(409, 'email_exists', 'Email already registered');
  }

  // Create merchant with trial
  const id = generateUlid();
  const hashed = hashPassword(password);
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  db.transaction((tx) => {
    tx.insert(schema.merchants).values({
      id,
      email: email.toLowerCase(),
      passwordHash: hashed.hash,
      salt: hashed.salt,
      scryptN: hashed.n,
      scryptR: hashed.r,
      scryptP: hashed.p,
      scryptDklen: hashed.dklen,
      name,
      trialEndsAt,
    }).run();

    tx.insert(schema.merchantBranding).values({
      merchantId: id,
    }).run();
  });

  const token = await signMerchantJwt({ sub: id, email: email.toLowerCase() });

  return Response.json({
    token,
    merchant: { id, email: email.toLowerCase(), name, status: 'trial' },
  }, { status: 201 });
}
