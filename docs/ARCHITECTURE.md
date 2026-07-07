# Architecture — QRIS Gateway

## Overview

```
┌─────────────┐     ┌──────────────────────────────┐     ┌───────────┐
│   Client    │────▶│   Next.js API (App Router)    │────▶│  SQLite   │
│  (curl/app) │     │   - REST API (/api/payment)   │     │ / Postgres│
└─────────────┘     │   - Admin API (/api/admin/*)  │     └───────────┘
                    │   - Cron (/api/cron/poll)     │
┌─────────────┐     │   - SSE (/api/admin/sse)      │     ┌───────────┐
│   Browser   │────▶│   - Proxy (security headers)  │────▶│  GoPay    │
│  (admin)    │     └──────────────────────────────┘     │  API      │
└─────────────┘                  │                       └───────────┘
                                 │
                                 ▼
                    ┌──────────────────────────────┐
                    │   Webhook Dispatcher          │
                    │   - HMAC-SHA256 signature     │
                    │   - Retry (1s, 4s, 16s, 64s)  │
                    │   - Max 5 attempts            │
                    └──────────────────────────────┘
```

## Tech Stack

| Component | Technology | Why |
|-----------|-----------|-----|
| Framework | Next.js 16 (App Router) | Serverless-ready, Turbopack, React 19 |
| Language | TypeScript 5 (strict) | Type safety |
| Database | Drizzle ORM | Type-safe, lightweight, SQLite + Postgres |
| Auth | Cookie session + scrypt + AES-256-GCM | Industry standard |
| Validation | Zod | Strict schemas, type inference |
| UI | Tailwind CSS 4 + shadcn/ui | Modern, accessible |
| Testing | Vitest | Fast, Jest-compatible |
| Excel | ExcelJS | Formatted .xlsx output |
| Real-time | Server-Sent Events | Simple, no WebSocket complexity |

## Database Schema (9 Tables)

```
admin_users (1) ─────< (N) api_keys
            │
            ├──────< (N) sessions
            ├──────< (N) audit_logs
            └──────< (N) settings (updated_by)

api_keys (1) ─────< (N) transactions
                       │
                       └────< (N) webhook_deliveries

gopay_tokens (1 record, encrypted)
rate_limit_buckets (optional, for distributed)
```

### Key Design Decisions

1. **Drizzle ORM (not Prisma)** — Lighter, better Edge runtime support, SQL-first
2. **SQLite for dev, Postgres for prod** — Easy local setup, production-ready
3. **Cookie session (not JWT)** — Revocable, IP binding, rotation
4. **Server-Sent Events (not WebSocket)** — Simpler, HTTP-compatible, auto-reconnect
5. **Vercel Cron (not always-on poller)** — Serverless-friendly, 1-min interval
6. **Audit log retention** — Auto-purge > 90 days via cron, prevent DB bloat

## Request Flow

### Create Transaction

```
Client → POST /api/payment
  → Proxy: rate limit + security headers
  → Auth: validate X-API-Key (SHA-256 hash lookup)
  → Validate: Zod schema (strict mode)
  → Business logic:
    1. Reserve unique code (server mode, atomic)
    2. Generate QRIS string (CRC16-CCITT)
    3. Insert transaction (status=pending)
  → Response: QRIS string + PNG URL
```

### Payment Detection (Cron)

```
Vercel Cron → POST /api/cron/poll (every minute)
  → Auth: Bearer CRON_SECRET
  → Tasks:
    1. Purge audit logs > 90 days
    2. Mark expired transactions → enqueue 'expired' webhook
    3. Poll GoPay mutations API
    4. Match mutations to pending transactions (amount + tolerance)
    5. Atomic update: status=pending → paid (prevent double-settle)
    6. Enqueue 'paid' webhook
    7. Retry failed webhook deliveries
```

### Webhook Delivery

```
Webhook Dispatcher:
  1. Build payload (event, transaction, settlement)
  2. Compute HMAC-SHA256 signature
  3. Create webhook_delivery record (status=pending)
  4. POST to webhook URL (10s timeout)
  5. If 2xx → mark success
  6. If non-2xx → schedule retry (backoff: 1s, 4s, 16s, 64s, 60s)
  7. After 5 failures → status=failed (admin can manual resend)
```

### SSE Real-Time

```
Browser → GET /api/admin/sse (EventSource)
  → Auth: session cookie
  → Stream:
    - event: connected (initial)
    - event: stats (every 5s: pending, paid24h, expired24h)
    - event: heartbeat (every 15s)
    - event: close (after 25s, Vercel limit)
  → Client auto-reconnect after 3s
```

## Security Architecture

8 layers, defense-in-depth:

```
Request → L1: Security Headers (CSP, HSTS, X-Frame)
       → L2: Zod Validation (strict, reject unknown fields)
       → L3: Rate Limiting (per IP + per API key)
       → L4: CSRF Protection (double-submit cookie)
       → L5: Session Security (rotation, IP binding)
       → L6: Audit Logging (all admin actions)
       → L7: SQL Injection Prevention (parameterized, whitelist)
       → L8: XSS Prevention (HTML strip, CSP)
       → Business Logic
```

See `docs/SECURITY.md` for details.
