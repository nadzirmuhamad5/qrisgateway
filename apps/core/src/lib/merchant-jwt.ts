import { SignJWT, jwtVerify } from 'jose';
import type { MerchantJwtPayload } from '@/lib/merchant-types';

const secret = new TextEncoder().encode(
  process.env.MERCHANT_JWT_SECRET || process.env.ADMIN_SESSION_SECRET || 'dev-secret-change-in-prod'
);

export async function signMerchantJwt(payload: MerchantJwtPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret);
}

export async function verifyMerchantJwt(token: string): Promise<MerchantJwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as unknown as MerchantJwtPayload;
  } catch {
    return null;
  }
}
