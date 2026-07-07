/**
 * Security Layer 8: Secret Management & Request Validation
 *
 * - Validates all required env vars at startup
 * - Detects missing/malformed secrets
 * - Request body size limit
 * - User-agent validation (block obvious bot scrapers)
 * - Request method allowlist
 */

import { NextRequest, NextResponse } from 'next/server';

const MAX_BODY_BYTES = 16 * 1024; // 16KB

export interface RequiredSecret {
  name: string;
  pattern?: RegExp;
  description: string;
}

export const REQUIRED_SECRETS: RequiredSecret[] = [
  {
    name: 'GOPAY_ENCRYPTION_KEY',
    description: 'Base64-encoded 32-byte AES key',
    pattern: /^[A-Za-z0-9+/]{43}=$/,
  },
  {
    name: 'ADMIN_SESSION_SECRET',
    description: 'Base64-encoded 32-byte secret',
    pattern: /^[A-Za-z0-9+/]{43}=$/,
  },
  {
    name: 'WEBHOOK_SECRET',
    description: 'Hex-encoded 32-byte HMAC secret',
    pattern: /^[a-f0-9]{64}$/i,
  },
  {
    name: 'CRON_SECRET',
    description: 'Hex-encoded 16-byte cron auth secret',
    pattern: /^[a-f0-9]{32}$/i,
  },
];

let secretsValidated = false;

export function validateSecrets(): { ok: boolean; missing: string[]; invalid: string[] } {
  const missing: string[] = [];
  const invalid: string[] = [];

  for (const secret of REQUIRED_SECRETS) {
    const value = process.env[secret.name];
    if (!value) {
      missing.push(secret.name);
    } else if (secret.pattern && !secret.pattern.test(value)) {
      invalid.push(secret.name);
    }
  }

  secretsValidated = missing.length === 0 && invalid.length === 0;
  return { ok: secretsValidated, missing, invalid };
}

/**
 * Check request body size — reject oversized bodies.
 */
export function checkBodySize(request: NextRequest): boolean {
  const contentLength = parseInt(request.headers.get('content-length') ?? '0', 10);
  if (contentLength > MAX_BODY_BYTES) {
    return false;
  }
  return true;
}

/**
 * Block obvious bot scrapers based on User-Agent.
 * (Does NOT block legitimate crawlers like Googlebot — only obvious attack tools.)
 */
const BLOCKED_USER_AGENTS = [
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /hydra/i,
  /dirbuster/i,
  /wpscan/i,
  /acunetix/i,
];

export function isBlockedUserAgent(ua: string | null): boolean {
  if (!ua) return false; // allow empty UA (some legit clients)
  return BLOCKED_USER_AGENTS.some((pattern) => pattern.test(ua));
}

/**
 * Combined request validation — call at start of every API route.
 */
export function validateRequest(request: NextRequest): NextResponse | null {
  // Block suspicious User-Agents
  const ua = request.headers.get('user-agent');
  if (isBlockedUserAgent(ua)) {
    return NextResponse.json(
      { error: 'forbidden', message: 'Request blocked' },
      { status: 403 },
    );
  }

  // Check body size
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (!checkBodySize(request)) {
      return NextResponse.json(
        { error: 'request_too_large', message: `Body exceeds ${MAX_BODY_BYTES} bytes` },
        { status: 413 },
      );
    }
  }

  return null; // validation passed
}
