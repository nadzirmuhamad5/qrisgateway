/**
 * Security Layer 3: Rate Limiting
 *
 * In-memory token bucket per identifier (IP or API key).
 * - API endpoints: 1000/min per API key (configurable)
 * - Admin login: 10 attempts per hour per IP, 5 per account before lockout
 * - Panel endpoints: 600/min per IP
 *
 * For distributed deployment (Vercel), use Upstash Redis instead.
 */

interface Bucket {
  tokens: number;
  lastRefill: number;
}

class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private maxTokens: number;
  private refillPerMs: number;

  constructor(maxTokensPerMinute: number) {
    this.maxTokens = maxTokensPerMinute;
    this.refillPerMs = maxTokensPerMinute / 60_000;
  }

  consume(key: string, tokens: number = 1): { allowed: boolean; remaining: number; resetMs: number } {
    const now = Date.now();
    const bucket = this.buckets.get(key);

    if (!bucket) {
      this.buckets.set(key, {
        tokens: Math.max(0, this.maxTokens - tokens),
        lastRefill: now,
      });
      return {
        allowed: tokens <= this.maxTokens,
        remaining: Math.max(0, this.maxTokens - tokens),
        resetMs: 60_000,
      };
    }

    // Refill based on elapsed time
    const elapsed = now - bucket.lastRefill;
    const refilled = elapsed * this.refillPerMs;
    bucket.tokens = Math.min(this.maxTokens, bucket.tokens + refilled);
    bucket.lastRefill = now;

    if (bucket.tokens < tokens) {
      const resetMs = Math.ceil((tokens - bucket.tokens) / this.refillPerMs);
      return { allowed: false, remaining: Math.floor(bucket.tokens), resetMs };
    }

    bucket.tokens -= tokens;
    return { allowed: true, remaining: Math.floor(bucket.tokens), resetMs: 60_000 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  clear(): void {
    this.buckets.clear();
  }
}

// Per-endpoint limiters
const apiLimiter = new RateLimiter(1000); // 1000/min per API key
const adminLoginIpLimiter = new RateLimiter(10); // 10/hour per IP — overridden below
const panelLimiter = new RateLimiter(600); // 600/min per IP

// Custom limiter for admin login: 10/hour = 1 every 6 seconds (slow refill)
class HourlyRateLimiter {
  private attempts = new Map<string, { count: number; windowStart: number }>();
  private maxPerHour: number;

  constructor(maxPerHour: number) {
    this.maxPerHour = maxPerHour;
  }

  consume(key: string): { allowed: boolean; remaining: number; resetMs: number } {
    const now = Date.now();
    const windowMs = 60 * 60 * 1000; // 1 hour
    const entry = this.attempts.get(key);

    if (!entry || now - entry.windowStart > windowMs) {
      this.attempts.set(key, { count: 1, windowStart: now });
      return { allowed: true, remaining: this.maxPerHour - 1, resetMs: windowMs };
    }

    entry.count++;
    if (entry.count > this.maxPerHour) {
      return {
        allowed: false,
        remaining: 0,
        resetMs: windowMs - (now - entry.windowStart),
      };
    }
    return {
      allowed: true,
      remaining: this.maxPerHour - entry.count,
      resetMs: windowMs - (now - entry.windowStart),
    };
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }
}

const adminLoginHourlyLimiter = new HourlyRateLimiter(10);

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function checkApiRateLimit(identifier: string) {
  return apiLimiter.consume(`api:${identifier}`);
}

export function checkAdminLoginRateLimit(ip: string) {
  return adminLoginHourlyLimiter.consume(`login:${ip}`);
}

export function checkPanelRateLimit(ip: string) {
  return panelLimiter.consume(`panel:${ip}`);
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIp = headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'unknown';
}

export function rateLimitResponse(remaining: number, resetMs: number) {
  return new Response(
    JSON.stringify({
      error: 'rate_limited',
      message: 'Rate limit exceeded. Retry later.',
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'X-RateLimit-Limit': '1000',
        'X-RateLimit-Remaining': remaining.toString(),
        'X-RateLimit-Reset': Math.floor((Date.now() + resetMs) / 1000).toString(),
        'Retry-After': Math.ceil(resetMs / 1000).toString(),
      },
    },
  );
}
