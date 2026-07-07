import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/crypto';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { current_password?: string; new_password?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.current_password || !body.new_password) {
    return merchantError(400, 'missing_fields', 'current_password and new_password required');
  }
  if (body.new_password.length < 6) {
    return merchantError(400, 'weak_password', 'Password must be at least 6 characters');
  }

  const rows = db.select({
    passwordHash: schema.merchants.passwordHash,
    salt: schema.merchants.salt,
    scryptN: schema.merchants.scryptN,
    scryptR: schema.merchants.scryptR,
    scryptP: schema.merchants.scryptP,
    scryptDklen: schema.merchants.scryptDklen,
  }).from(schema.merchants)
    .where(eq(schema.merchants.id, merchantId))
    .limit(1)
    .all();

  const merchant = rows[0];
  const valid = verifyPassword(body.current_password, {
    hash: merchant.passwordHash,
    salt: merchant.salt,
    n: merchant.scryptN,
    r: merchant.scryptR,
    p: merchant.scryptP,
    dklen: merchant.scryptDklen,
  });

  if (!valid) {
    return merchantError(401, 'wrong_password', 'Current password is incorrect');
  }

  const hashed = hashPassword(body.new_password);

  db.update(schema.merchants)
    .set({
      passwordHash: hashed.hash,
      salt: hashed.salt,
      scryptN: hashed.n,
      scryptR: hashed.r,
      scryptP: hashed.p,
      scryptDklen: hashed.dklen,
      updatedAt: new Date(),
    })
    .where(eq(schema.merchants.id, merchantId))
    .run();

  return Response.json({ success: true });
}
