/**
 * Crypto utilities — scrypt, SHA-256, AES-256-GCM, HMAC-SHA256
 */

import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
  createHmac,
  createCipheriv,
  createDecipheriv,
} from 'crypto';

export interface ScryptHash {
  hash: string;
  salt: string;
  n: number;
  r: number;
  p: number;
  dklen: number;
}

const SCRYPT_N = 131072;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_DKLEN = 64;
const SCRYPT_SALT_BYTES = 32;
const AES_KEY_BYTES = 32;
const AES_IV_BYTES = 12;

export function hashPassword(
  password: string,
  options?: { n?: number; r?: number; p?: number; dklen?: number },
): ScryptHash {
  const n = options?.n ?? SCRYPT_N;
  const r = options?.r ?? SCRYPT_R;
  const p = options?.p ?? SCRYPT_P;
  const dklen = options?.dklen ?? SCRYPT_DKLEN;
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const maxmem = 128 * n * r * 2;
  const hash = scryptSync(password, salt, dklen, { N: n, r, p, maxmem });

  return {
    hash: hash.toString('hex'),
    salt: salt.toString('hex'),
    n,
    r,
    p,
    dklen,
  };
}

export function verifyPassword(password: string, stored: ScryptHash): boolean {
  const storedHash = Buffer.from(stored.hash, 'hex');
  const salt = Buffer.from(stored.salt, 'hex');
  const maxmem = 128 * stored.n * stored.r * 2;
  const candidate = scryptSync(password, salt, stored.dklen, {
    N: stored.n,
    r: stored.r,
    p: stored.p,
    maxmem,
  });
  if (candidate.length !== storedHash.length) return false;
  return timingSafeEqual(candidate, storedHash);
}

export function generateApiKey(): string {
  const bytes = randomBytes(16);
  return `ak_${bytes.toString('hex')}`;
}

export function hashApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex');
}

export interface AesEncrypted {
  ciphertext: Buffer;
  iv: Buffer;
  tag: Buffer;
}

export function aesEncrypt(plaintext: string, key: Buffer): AesEncrypted {
  if (key.length !== AES_KEY_BYTES) {
    throw new Error(`AES key must be ${AES_KEY_BYTES} bytes, got ${key.length}`);
  }
  const iv = randomBytes(AES_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { ciphertext, iv, tag };
}

export function aesDecrypt(encrypted: AesEncrypted, key: Buffer): string {
  if (key.length !== AES_KEY_BYTES) {
    throw new Error(`AES key must be ${AES_KEY_BYTES} bytes, got ${key.length}`);
  }
  const decipher = createDecipheriv('aes-256-gcm', key, encrypted.iv);
  decipher.setAuthTag(encrypted.tag);
  const plaintext = Buffer.concat([
    decipher.update(encrypted.ciphertext),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}

export function computeHmac(secret: string, body: string | Buffer): string {
  const bodyBuf = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
  return createHmac('sha256', secret).update(bodyBuf).digest('hex');
}

export function verifyHmac(
  secret: string,
  body: string | Buffer,
  signature: string,
): boolean {
  const expected = computeHmac(secret, body);
  const bufExpected = Buffer.from(expected, 'hex');
  const bufActual = Buffer.from(signature, 'hex');
  if (bufExpected.length !== bufActual.length) return false;
  return timingSafeEqual(bufExpected, bufActual);
}

export function generateSessionId(): string {
  return randomBytes(32).toString('base64url');
}

export function generateWebhookSecret(): string {
  return randomBytes(32).toString('hex');
}

export function getGoPayEncryptionKey(): Buffer {
  const b64 = process.env.GOPAY_ENCRYPTION_KEY;
  if (!b64) throw new Error('GOPAY_ENCRYPTION_KEY env not set');
  const key = Buffer.from(b64, 'base64');
  if (key.length !== 32) {
    throw new Error(`GOPAY_ENCRYPTION_KEY must decode to 32 bytes, got ${key.length}`);
  }
  return key;
}
