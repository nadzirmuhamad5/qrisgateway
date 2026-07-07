/**
 * Security Layer 4: CSRF Protection
 *
 * Double-submit cookie pattern for admin POST/PUT/DELETE requests.
 * - GET requests: no CSRF check (idempotent)
 * - State-changing requests: require X-CSRF-Token header matching csrf cookie
 *
 * API endpoints with X-API-Key auth are exempt (CSRF is for cookie-based auth).
 */

import { cookies, headers } from 'next/headers';
import { randomBytes, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

const CSRF_COOKIE_NAME = 'qris_csrf';
const CSRF_HEADER_NAME = 'x-csrf-token';
const TOKEN_BYTES = 32;

/**
 * Issue a CSRF token to the client (set as cookie, non-httpOnly so JS can read it).
 * Called after successful login.
 */
export async function issueCsrfToken(): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  const store = await cookies();
  store.set(CSRF_COOKIE_NAME, token, {
    path: '/',
    httpOnly: false, // must be readable by JS
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 8 * 3600, // 8 hours (matches session)
  });
  return token;
}

/**
 * Validate CSRF token for state-changing requests.
 * Returns true if valid, false if missing/mismatched.
 */
export async function validateCsrfToken(request: NextRequest): Promise<boolean> {
  // Only check state-changing methods
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  // Skip if request has X-API-Key (API auth, not cookie auth)
  if (request.headers.has('x-api-key')) {
    return true;
  }

  // Skip cron (Bearer auth)
  if (request.headers.has('authorization')) {
    return true;
  }

  const store = await cookies();
  const cookieToken = store.get(CSRF_COOKIE_NAME)?.value;
  const headerToken = request.headers.get(CSRF_HEADER_NAME);

  if (!cookieToken || !headerToken) {
    return false;
  }

  // Constant-time comparison
  const cookieBuf = Buffer.from(cookieToken);
  const headerBuf = Buffer.from(headerToken);

  if (cookieBuf.length !== headerBuf.length) return false;
  return timingSafeEqual(cookieBuf, headerBuf);
}

/**
 * CSRF check as NextResponse error.
 */
export function csrfFailedResponse(): NextResponse {
  return NextResponse.json(
    { error: 'csrf_failed', message: 'CSRF token missing or invalid' },
    { status: 403 },
  );
}
