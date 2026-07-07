# Security — QRIS Gateway (8 Layers)

## Overview

Defense-in-depth strategy with 8 independent security layers. Each layer can fail without compromising the others.

```
Request → L1 → L2 → L3 → L4 → L5 → L6 → L7 → L8 → Business Logic
```

---

## Layer 1: Security Headers

**File:** `src/lib/security/headers.ts` + `src/proxy.ts`

Applied to ALL responses via Next.js proxy.

| Header | Value | Purpose |
|--------|-------|---------|
| `Content-Security-Policy` | `default-src 'self'; frame-ancestors 'none'; object-src 'none'; ...` | Prevent XSS, clickjacking |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` | Force HTTPS |
| `X-Frame-Options` | `DENY` | No iframes |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limit referrer leakage |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), ...` | Disable unused APIs |
| `Cross-Origin-Opener-Policy` | `same-origin` | Isolate browsing context |
| `Cross-Origin-Resource-Policy` | `same-origin` | Restrict cross-origin loads |
| `Cross-Origin-Embedder-Policy` | `require-corp` | Cross-origin isolation |
| `X-DNS-Prefetch-Control` | `off` | Disable DNS prefetch |
| `Cache-Control` | `no-store, no-cache, must-revalidate` | No caching for API |

---

## Layer 2: Zod Input Validation

**File:** `src/lib/security/validation.ts`

All API inputs validated with strict Zod schemas.

**Features:**
- `.strict()` mode — reject unknown fields (prevent mass assignment)
- Type coercion for query params (string → number)
- Regex validation (customer_ref: `[a-zA-Z0-9_-]+`)
- Range validation (amount: 1000–10,000,000)
- URL validation (webhook_url)
- Enum validation (timezone, status, mode)

**Schemas:**
- `createPaymentSchema` — POST /api/payment
- `listPaymentsSchema` — GET /api/payments
- `loginSchema` — POST /api/admin/login
- `createApiKeySchema` — POST /api/admin/api-keys
- `updateSettingsSchema` — POST /api/admin/settings
- `resendWebhookSchema` — POST /api/admin/webhook/resend

---

## Layer 3: Rate Limiting

**File:** `src/lib/security/rate-limit.ts` + `src/proxy.ts`

Token bucket algorithm, in-memory per server instance.

| Endpoint | Limit | Window |
|----------|-------|--------|
| `/api/*` (public API) | 1000 req | per minute per API key |
| `/` `/transactions` `/audit-logs` etc. (panel) | 600 req | per minute per IP |
| `/api/admin/login` | 10 attempts | per hour per IP |

**Response headers:**
```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1751359200
Retry-After: 60
```

**Note:** In-memory doesn't persist across Vercel serverless instances. For production, use Upstash Redis (`@upstash/ratelimit`).

---

## Layer 4: CSRF Protection

**File:** `src/lib/security/csrf.ts`

Double-submit cookie pattern for admin POST/PUT/DELETE.

**Flow:**
1. On login, issue CSRF token (32 bytes random, base64url)
2. Set as cookie `qris_csrf` (non-httpOnly, readable by JS)
3. Frontend reads cookie, sends as `X-CSRF-Token` header
4. Server compares cookie vs header (constant-time)

**Exemptions:**
- GET/HEAD/OPTIONS requests
- Requests with `X-API-Key` header (API auth, not cookie)
- Requests with `Authorization: Bearer` (cron)

---

## Layer 5: Session Security

**File:** `src/lib/auth.ts`

| Feature | Implementation |
|---------|---------------|
| Cookie | `httpOnly` + `Secure` (prod) + `SameSite=Strict` |
| Expiry | 8 hours, sliding window (touch lastActivityAt) |
| Rotation | New session ID every 30 minutes (old revoked) |
| IP Binding | Session bound to IP (production only, auto-revoke on mismatch) |
| Storage | DB `sessions` table (revocable, not stateless JWT) |

**Session hijack detection:**
If session created from IP A, but request comes from IP B → revoke immediately + log to audit.

---

## Layer 6: Audit Logging

**File:** `src/lib/security/audit.ts`

All admin actions logged to `audit_logs` table.

**Logged actions:**
- `login_success` / `login_failed`
- `logout`
- `create_transaction`
- `resend_webhook`
- `create_api_key` / `revoke_api_key`
- `update_settings`
- `session_locked`
- `purge_audit_logs`

**Fields:** adminUserId, action, targetType, targetId, detailsJson, ipAddress, userAgent, createdAt

**Retention:** Auto-purge > 90 days via cron job.

---

## Layer 7: SQL Injection Prevention

**File:** `src/lib/security/sql-safety.ts`

**Drizzle ORM** uses parameterized queries by default — every query is a prepared statement with bound parameters.

**Additional protections:**
- `sanitizeSort()` — whitelist allowed sort columns
- `sanitizeSearch()` — strip non-alphanumeric chars (limit 64 chars)
- `isValidId()` — validate ULID/cuid format
- `escapeLikePattern()` — escape `%`, `_`, `\` in LIKE queries

**Example safe query:**
```typescript
// SAFE — parameterized via Drizzle
db.select().from(schema.transactions)
  .where(eq(schema.transactions.id, id))  // bound parameter
  .limit(1)
  .all();

// SAFE — whitelist sort
const { sort } = sanitizeSort(userInput); // returns only whitelisted value
.orderBy(sort === 'createdAt' ? desc(schema.transactions.createdAt) : ...)
```

---

## Layer 8: XSS Prevention

**File:** `src/lib/security/xss.ts`

**stripHtml():**
- Remove `<script>` tags
- Remove `javascript:` URLs
- Remove `on*` event handlers (`onclick=`, `onerror=`, etc.)

**sanitizeMetadata():**
- Recursive — sanitize all string values in nested objects/arrays
- Skip prototype pollution keys (`__proto__`, `constructor`, `prototype`)
- Sanitize keys (strip HTML, limit 64 chars)

**CSP header:**
- `default-src 'self'` — only same-origin
- `script-src 'self'` — no inline scripts (production)
- `object-src 'none'` — no Flash/Java
- `frame-ancestors 'none'` — no iframes

---

## Bonus: Secret Management

**File:** `src/lib/security/secrets.ts`

**Startup validation:**
- All required env vars present (GOPAY_ENCRYPTION_KEY, ADMIN_SESSION_SECRET, WEBHOOK_SECRET, CRON_SECRET)
- Pattern matching (base64 32-byte, hex 64-char, etc.)
- `secrets_validated: true/false` in `/api/health` response

**Blocked User-Agents:**
- sqlmap, nikto, nmap, masscan, hydra, dirbuster, wpscan, acunetix
- Returns 403 immediately

**Request body size limit:**
- Max 16KB per request
- Returns 413 if exceeded

---

## Crypto Stack

| Purpose | Algorithm | Parameters |
|---------|-----------|------------|
| Admin password | scrypt | N=2^17, r=8, p=1, dklen=64, salt=32 bytes |
| API key hashing | SHA-256 | — |
| GoPay token encryption | AES-256-GCM | 12-byte IV, 16-byte tag |
| Webhook signature | HMAC-SHA256 | — |
| Session ID | crypto.randomBytes(32) | base64url |
| CSRF token | crypto.randomBytes(32) | base64url |
| API key | crypto.randomBytes(16) | `ak_` + hex |

---

## Security Checklist for Production

- [ ] Set all 6 env vars (DATABASE_URL, GOPAY_ENCRYPTION_KEY, ADMIN_SESSION_SECRET, WEBHOOK_SECRET, CRON_SECRET, QRIS_STATIC_TEMPLATE)
- [ ] Change admin password from default (`Preview123!`)
- [ ] Set `NODE_ENV=production`
- [ ] Remove `unsafe-inline` from CSP (use nonce/hash instead)
- [ ] Enable HSTS preload
- [ ] Use Upstash Redis for rate limiting (distributed)
- [ ] Set up log monitoring (Vercel Logs / Datadog)
- [ ] Regular security audits (`npm audit`)
- [ ] Rotate secrets every 6 months
