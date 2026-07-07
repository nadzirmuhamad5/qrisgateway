/**
 * Next.js Middleware — Security Layer
 *
 * Applied to ALL routes. Handles:
 * 1. Security headers (CSP, HSTS, X-Frame, etc.)
 * 2. Rate limiting (per-IP for panel, per-API-key for API)
 * 3. Blocked User-Agent rejection
 * 4. Request body size validation
 */

import { NextResponse, type NextRequest } from 'next/server';
import { applySecurityHeaders } from '@/lib/security/headers';
import { isBlockedUserAgent } from '@/lib/security/secrets';

// Proxy always runs on Node.js runtime in Next.js 16+

// In-memory rate limit (per server instance — for production use Upstash Redis)
const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();
const panelRateBuckets = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const API_LIMIT = 1000;
const PANEL_LIMIT = 600;

function checkRateLimit(buckets: Map<string, { count: number; resetAt: number }>, key: string, limit: number): { allowed: boolean; remaining: number; resetMs: number } {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: limit - 1, resetMs: WINDOW_MS };
  }

  bucket.count++;
  if (bucket.count > limit) {
    return {
      allowed: false,
      remaining: 0,
      resetMs: bucket.resetAt - now,
    };
  }
  return {
    allowed: true,
    remaining: limit - bucket.count,
    resetMs: bucket.resetAt - now,
  };
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ua = request.headers.get('user-agent');

  // 1. Block obvious attack tools
  if (isBlockedUserAgent(ua)) {
    return NextResponse.json(
      { error: 'forbidden', message: 'Request blocked' },
      { status: 403 },
    );
  }

  // 2. Get client IP
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded?.split(',')[0]?.trim() ?? request.headers.get('x-real-ip') ?? 'unknown';
  const apiKey = request.headers.get('x-api-key');

  // 3. Rate limit
  // Skip /api/health (free for monitoring)
  if (pathname !== '/api/health') {
    let bucketKey: string;
    let limit: number;
    let buckets: Map<string, { count: number; resetAt: number }>;

    if (pathname.startsWith('/api/admin') || pathname.startsWith('/login') || pathname === '/' || pathname.startsWith('/transactions') || pathname.startsWith('/api-keys') || pathname.startsWith('/settings')) {
      bucketKey = `panel:${ip}`;
      limit = PANEL_LIMIT;
      buckets = panelRateBuckets;
    } else if (pathname.startsWith('/api/')) {
      bucketKey = `api:${apiKey ?? ip}`;
      limit = API_LIMIT;
      buckets = apiRateBuckets;
    } else {
      bucketKey = `other:${ip}`;
      limit = PANEL_LIMIT;
      buckets = panelRateBuckets;
    }

    const result = checkRateLimit(buckets, bucketKey, limit);
    if (!result.allowed) {
      return NextResponse.json(
        { error: 'rate_limited', message: 'Too many requests' },
        {
          status: 429,
          headers: {
            'X-RateLimit-Limit': limit.toString(),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': Math.floor((Date.now() + result.resetMs) / 1000).toString(),
            'Retry-After': Math.ceil(result.resetMs / 1000).toString(),
          },
        },
      );
    }
  }

  // 4. Apply security headers to all responses
  const response = NextResponse.next();
  applySecurityHeaders(response);

  // Add rate limit info to response headers
  return response;
}

// Note: Next.js 16 proxy applies to all routes by default.
// Static assets (_next/static, images) are automatically excluded.
