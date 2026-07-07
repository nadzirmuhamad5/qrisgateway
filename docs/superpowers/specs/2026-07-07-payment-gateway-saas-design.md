# Payment Gateway SaaS — Design Document

> **Date:** 2026-07-07
> **Status:** Draft
> **Project:** QRIS Gateway → Multi-Tenant Payment Gateway

---

## 1. Overview

Transform the existing single-tenant QRIS Gateway into a **multi-tenant SaaS payment gateway**. Merchants sign up, configure their own QRIS (Dana Bisnis or GoBiz), integrate via REST API, and redirect customers to a hosted payment page. Revenue via monthly/lifetime subscription.

### Roles

| Role | Description |
|------|-------------|
| **Super Admin** | Manages system, merchants, settings via admin panel |
| **Merchant** | Customer who signs up, configures QRIS, integrates API |
| **Pembeli (Buyer)** | End-user who scans QRIS and pays |

---

## 2. Architecture

### Monorepo Structure

```
qris-gateway/
├── apps/
│   ├── core/                    # API + Admin + Payment Page
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── admin/       # Super admin panel
│   │   │   │   ├── pay/         # Public payment page
│   │   │   │   ├── api/
│   │   │   │   │   ├── payment/ # Public payment API (existing)
│   │   │   │   │   ├── merchant/# Merchant API (new)
│   │   │   │   │   └── admin/   # Admin API (existing)
│   │   │   └── lib/             # Core logic + DB schema
│   │   └── package.json
│   │
│   └── merchant/                # Merchant Portal (panggil API)
│       ├── src/app/
│       │   ├── login/
│       │   ├── register/
│       │   ├── forgot-password/
│       │   └── dashboard/
│       │       ├── page.tsx
│       │       ├── transactions/
│       │       ├── qris/
│       │       ├── api-keys/
│       │       ├── webhook/
│       │       ├── branding/
│       │       └── subscription/
│       ├── src/lib/
│       │   ├── api.ts           # HTTP client ke Core API
│       │   └── types.ts         # TypeScript types manual (copy dari core)
│       └── package.json
│
├── package.json                 # Root workspace (npm workspaces)
└── .gitignore
```

### Communication

```
Merchant Portal  ──HTTP──>  Core API  ──DB──>  SQLite/Postgres
                                  ^
                                  │
        Website Merchant ──HTTP──┘ (API Key)
```

- **Merchant Portal** calls Core API endpoints for all operations (no direct DB access)
- **Merchant's website** calls Core API with API Key (existing pattern)
- **Core App** owns the database exclusively — both schema + client hanya di core
- **Merchant Portal** define types sendiri sesuai response API (manual, TypeScript interface)

---

## 3. Database Schema (New + Modified Tables)

### New Tables

#### `merchants`
```sql
id              TEXT PRIMARY KEY          -- ULID
email           TEXT NOT NULL UNIQUE
password_hash   TEXT NOT NULL
salt            TEXT NOT NULL
scrypt_n        INTEGER NOT NULL DEFAULT 131072
scrypt_r        INTEGER NOT NULL DEFAULT 8
scrypt_p        INTEGER NOT NULL DEFAULT 1
scrypt_dklen    INTEGER NOT NULL DEFAULT 64
name            TEXT NOT NULL             -- Business/merchant name
status          TEXT NOT NULL DEFAULT 'trial'
              -- VALUES: trial | active | suspended | cancelled
trial_ends_at   INTEGER                   -- unix timestamp
email_verified_at INTEGER
last_login_at   INTEGER
failed_attempts INTEGER NOT NULL DEFAULT 0
locked_until    INTEGER
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
updated_at      INTEGER NOT NULL DEFAULT (unixepoch())
```

#### `merchant_sessions`
```sql
id              TEXT PRIMARY KEY          -- ULID
merchant_id     TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE
ip_address      TEXT
user_agent      TEXT
token_hash      TEXT NOT NULL             -- Hashed JWT/session token
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
expires_at      INTEGER NOT NULL
last_activity_at INTEGER NOT NULL DEFAULT (unixepoch())
revoked_at      INTEGER
```

#### `merchant_qris_configs`
```sql
id              TEXT PRIMARY KEY
merchant_id     TEXT NOT NULL UNIQUE REFERENCES merchants(id) ON DELETE CASCADE
provider        TEXT NOT NULL             -- 'dana_bisnis' | 'gopay'
encrypted_creds TEXT                     -- JSON encrypted at rest
qris_template   TEXT NOT NULL            -- Static QRIS template
is_active       INTEGER NOT NULL DEFAULT 1
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
updated_at      INTEGER NOT NULL DEFAULT (unixepoch())
```

#### `merchant_branding`
```sql
merchant_id     TEXT PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE
logo_url        TEXT
primary_color   TEXT NOT NULL DEFAULT '#000000'
custom_domain   TEXT
custom_domain_verified_at INTEGER
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
updated_at      INTEGER NOT NULL DEFAULT (unixepoch())
```

#### `merchant_webhook_configs`
```sql
id              TEXT PRIMARY KEY
merchant_id     TEXT NOT NULL UNIQUE REFERENCES merchants(id) ON DELETE CASCADE
webhook_url     TEXT
webhook_secret  TEXT                     -- Per-merchant secret
is_active       INTEGER NOT NULL DEFAULT 1
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
updated_at      INTEGER NOT NULL DEFAULT (unixepoch())
```

#### `subscription_plans`
```sql
id              TEXT PRIMARY KEY
name            TEXT NOT NULL             -- 'Monthly' | 'Lifetime'
price           INTEGER NOT NULL          -- IDR
duration_days   INTEGER                   -- 30 for monthly, NULL for lifetime
features_json   TEXT                      -- JSON: limits, features
is_active       INTEGER NOT NULL DEFAULT 1
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
```

#### `merchant_subscriptions`
```sql
id              TEXT PRIMARY KEY
merchant_id     TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE
plan_id         TEXT NOT NULL REFERENCES subscription_plans(id)
status          TEXT NOT NULL DEFAULT 'active'
              -- VALUES: active | expired | cancelled
started_at      INTEGER NOT NULL DEFAULT (unixepoch())
expires_at      INTEGER
paid_at         INTEGER
payment_transaction_id TEXT REFERENCES transactions(id)
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
updated_at      INTEGER NOT NULL DEFAULT (unixepoch())
```

#### `admin_ip_whitelist`
```sql
id              TEXT PRIMARY KEY
ip_address      TEXT NOT NULL
label           TEXT
created_by      TEXT REFERENCES admin_users(id)
created_at      INTEGER NOT NULL DEFAULT (unixepoch())
```

### Modified Existing Tables

#### `transactions` — add column
```sql
merchant_id     TEXT REFERENCES merchants(id)  -- NEW, nullable for backward compat
```

#### `api_keys` — add column
```sql
merchant_id     TEXT REFERENCES merchants(id)  -- NEW, nullable (NULL = admin key)
```

#### `settings` — new system keys
```sql
-- New settings keys:
merchant_trial_max_amount      -- Max amount per transaction during trial (default: 1000000)
merchant_trial_max_transactions -- Max total transactions during trial (default: 10)
merchant_trial_duration_hours  -- Trial duration in hours (default: 24)
subscription_monthly_price     -- Monthly subscription price (IDR)
subscription_lifetime_price    -- Lifetime subscription price (IDR)
admin_ip_whitelist_enabled     -- Enable IP whitelist for admin (true/false)
```

---

## 4. Core API — New Merchant Endpoints

Base path: `/api/merchant/*`. Authenticated via JWT Bearer token (except register/login).

### Auth

| Method | Route | Auth | Body | Response |
|--------|-------|------|------|----------|
| POST | `/api/merchant/auth/register` | - | `{email, password, name}` | `{merchant_id, email, name}` |
| POST | `/api/merchant/auth/login` | - | `{email, password}` | `{token, merchant: {id, email, name, status}}` |
| POST | `/api/merchant/auth/logout` | JWT | - | `{success: true}` |
| GET | `/api/merchant/auth/me` | JWT | - | Merchant profile object |

### Profile

| Method | Route | Auth | Body | Response |
|--------|-------|------|------|----------|
| PUT | `/api/merchant/profile` | JWT | `{name?, email?}` | Updated profile |
| PUT | `/api/merchant/profile/password` | JWT | `{current_password, new_password}` | `{success}` |

### QRIS Config

| Method | Route | Auth | Body | Response |
|--------|-------|------|------|----------|
| GET | `/api/merchant/qris-config` | JWT | - | Current QRIS config |
| PUT | `/api/merchant/qris-config` | JWT | `{provider, qris_template, credentials?}` | Updated config |
| POST | `/api/merchant/qris-config/test` | JWT | - | `{valid: bool, message}` |

### Branding

| Method | Route | Auth | Body | Response |
|--------|-------|------|------|----------|
| GET | `/api/merchant/branding` | JWT | - | Branding settings |
| PUT | `/api/merchant/branding` | JWT | `{logo_url?, primary_color?}` | Updated branding |

### Webhook

| Method | Route | Auth | Body | Response |
|--------|-------|------|------|----------|
| GET | `/api/merchant/webhook` | JWT | - | Webhook config |
| PUT | `/api/merchant/webhook` | JWT | `{url, secret?}` | Updated config |

### Transactions

| Method | Route | Auth | Query | Response |
|--------|-------|------|-------|----------|
| GET | `/api/merchant/transactions` | JWT | `{status?, limit?, offset?}` | Paginated list |
| GET | `/api/merchant/transactions/:id` | JWT | - | Transaction detail |
| GET | `/api/merchant/transactions/:id/webhooks` | JWT | - | Webhook deliveries |

### API Keys

| Method | Route | Auth | Body | Response |
|--------|-------|------|------|----------|
| GET | `/api/merchant/api-keys` | JWT | - | List of API keys |
| POST | `/api/merchant/api-keys` | JWT | `{label}` | `{key, key_preview}` |
| DELETE | `/api/merchant/api-keys/:id` | JWT | - | `{success}` |

### Subscription

| Method | Route | Auth | Body | Response |
|--------|-------|------|------|----------|
| GET | `/api/merchant/subscription` | JWT | - | Subscription status + plan info |
| POST | `/api/merchant/subscription/pay` | JWT | `{plan_id}` | Creates QRIS transaction for subscription |

### Dashboard

| Method | Route | Auth | Response |
|--------|-------|------|----------|
| GET | `/api/merchant/dashboard-stats` | JWT | `{total_transactions, total_amount, active_keys, subscription_status}` |

---

## 5. Payment Flow

### Create Transaction (Merchant Website → Core API)

```
POST /api/payment
Headers: X-API-Key: ak_xxx
Body: {
  "amount": 50000,
  "mode": "server",
  "customer_ref": "order_123",
  "redirect_url": "https://tokomerchant.com/order/123",
  "metadata": {"product": "Premium"}
}

Response: {
  "id": "01KWH3...",
  "amountTotal": 50000,
  "qrisPngUrl": "https://pay.domain/api/payment/01KWH3.../qris.png",
  "expiresAt": "...",
  "paymentPageUrl": "https://pay.domain/pay/01KWH3..."
}
```

Key additions vs existing:
- `paymentPageUrl` — direct URL to hosted payment page
- `redirect_url` — where to send buyer after payment
- Data isolation: transaction linked to merchant via API key's `merchant_id`
- **QRIS template per merchant:** Instead of using global `static_qris` setting, the API resolves the merchant from the API key, then uses `merchant_qris_configs.qris_template` for that merchant

### Payment Page (`/pay/[id]`)

**Flow:**
1. Buyer arrives at `/pay/[id]`
2. Server fetches transaction + merchant branding
3. Renders payment page with logo, colors, amount, QRIS
4. Client-side polling every 5s to check status
5. On `paid`: show success message + redirect button
6. On `expired`: show expired message
7. On redirect: go to `redirect_url` with `?payment_id=X&status=paid`

**Technical:**
- Route: `GET /pay/[id]` → Server Component fetch transaction
- Dynamic CSS variables from merchant branding
- No auth required (public page)
- Client component for polling (useEffect or SWR)

### Subscription Payment Flow

1. Merchant clicks "Bayar Subscription" in dashboard
2. POST `/api/merchant/subscription/pay` with plan_id
3. Creates a QRIS transaction (amount = plan price)
4. Merchant redirected to `/pay/[transaction_id]`
5. Merchant scans QRIS with Dana app
6. **Manual:** admin marks subscription paid (until auto-detection is ready)
7. Subscription activated on payment confirmation

---

## 6. Trial Limits

When a merchant in `trial` status creates a transaction:

| Check | Rule |
|-------|------|
| Max amount | amount <= `merchant_trial_max_amount` (default: 1,000,000 IDR) |
| Max transactions | Count of merchant's transactions < `merchant_trial_max_transactions` (default: 10) |
| Trial expiry | `now < merchant.trial_ends_at` (default: 24h from registration) |

If limit exceeded → return 403 with `trial_limit_exceeded` error.

---

## 7. Admin IP Whitelist

- Enabled via setting `admin_ip_whitelist_enabled`
- When enabled, all `/admin/*` routes check request IP against `admin_ip_whitelist` table
- IPs managed from Settings page (by existing admin)
- If not whitelisted → 403 Forbidden

---

## 8. Security

| Layer | Implementation |
|-------|----------------|
| Merchant passwords | Same scrypt as admin (existing crypto.ts) |
| QRIS credentials | AES-256-GCM encryption at rest (existing crypto.ts) |
| JWT auth | Signed with `ADMIN_SESSION_SECRET` or new `MERCHANT_JWT_SECRET` |
| API key auth | Same as existing (hash + match) |
| Rate limiting | Existing rate-limit.ts, extended to merchant routes |
| Input validation | Zod schemas (existing pattern) |
| Payment page | No auth, rate-limited by IP |

---

## 9. Future Considerations

- **Auto-payment detection:** Integrate Dana SNAP API / GoPay Merchant API to auto-detect payments
- **Custom domain verification:** Auto-provision SSL via Let's Encrypt for merchant custom domains
- **Multiple QRIS configs:** Merchant could have both Dana + GoBiz active
- **Transaction fee tracking:** Track platform fees per transaction
- **Automated subscription billing:** Auto-charge merchant's Dana/GoPay when subscription renews

---

## 10. Default Data

### Subscription Plans (Seed)
| Name | Price (IDR) | Duration | Per-Bulan | Description |
|------|-------------|----------|-----------|-------------|
| 1 Bulan | 99.000 | 30 days | Rp 99.000 | Full access |
| 3 Bulan | 250.000 | 90 days | Rp 83.300 | Hemat Rp 47.000 |
| 6 Bulan | 550.000 | 180 days | Rp 91.700 | Hemat Rp 44.000 |
| 12 Bulan | 999.000 | 360 days | Rp 83.250 | Hemat Rp 189.000 |

Note: Subscription model is the only practical option because merchants use their own QRIS. Money flows directly from buyer to merchant's bank account — we cannot deduct per-transaction fees. Subscription = predictable revenue, simple implementation.

### Settings Defaults (for trial)
| Key | Default Value |
|-----|---------------|
| merchant_trial_max_amount | 1000000 |
| merchant_trial_max_transactions | 10 |
| merchant_trial_duration_hours | 24 |

---

## 11. Decisions & Open Questions

### Decided

| # | Question | Decision |
|---|----------|----------|
| 1 | JWT library | `jose` — works in Node.js, no native bindings, supports Edge |
| 2 | Merchant Portal JWT storage | httpOnly cookie in merchant portal's own session (own `merchant_sessions` table) |
| 3 | Logo upload | Save to `apps/core/public/uploads/merchants/` for MVP. Return URL as `/uploads/merchants/filename` |
| 4 | Custom domain verification | MVP: just Domain header check. Merchant sets CNAME, we verify by checking request `Host` header matches `custom_domain` |
| 5 | IP whitelist check | Implemented as Next.js middleware checking `/admin/*` routes |
| 6 | Shared package? | **No.** Each app owns its own types. |
| 7 | Subscription prices | 1bln: Rp99.000, 3bln: Rp250.000, 6bln: Rp550.000, 12bln: Rp999.000 |
| 8 | Currency locale | IDR |
| 9 | Merchant Portal name | "QRIS Gateway" (default) |
