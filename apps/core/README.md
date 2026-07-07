# QRIS Gateway — Self-Hosted Payment Gateway

> **Next.js 16 + Drizzle ORM + 8-Layer Security + Vercel-Ready**
>
> Self-hosted QRIS payment gateway via GoPay Merchant. REST API + admin panel + audit logging + CSV/Excel export + real-time SSE + webhook with retry.

---

## 📑 Table of Contents

1. [Quick Start (Local)](#-quick-start-local)
2. [Default Credentials](#-default-credentials)
3. [Project Structure](#-project-structure)
4. [Features](#-features)
5. [API Reference](#-api-reference)
6. [Security (8 Layers)](#-security-8-layers)
7. [Deploy to Vercel](#-deploy-to-vercel)
8. [Testing](#-testing)
9. [Troubleshooting](#-troubleshooting)

---

## 🚀 Quick Start (Local)

### Prerequisites

- **Node.js 20+** — [Download](https://nodejs.org/)
- **Bun** (recommended) — `npm install -g bun`
- **Git** — [Download](https://git-scm.com/)

### Step-by-Step

```bash
# 1. Extract zip
unzip qris-gateway.zip -d qris-gateway
cd qris-gateway

# 2. Install dependencies
bun install
# OR: npm install

# 3. Setup environment
cp .env.example .env
```

Edit `.env` — generate secrets:

```bash
# Generate on Linux/Mac:
openssl rand -base64 32  # → GOPAY_ENCRYPTION_KEY
openssl rand -base64 32  # → ADMIN_SESSION_SECRET
openssl rand -hex 32     # → WEBHOOK_SECRET
openssl rand -hex 16     # → CRON_SECRET

# Or on Node.js:
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

Set in `.env`:
```bash
DATABASE_URL="file:./db/qris.db"
GOPAY_ENCRYPTION_KEY=<generated>
ADMIN_SESSION_SECRET=<generated>
WEBHOOK_SECRET=<generated>
CRON_SECRET=<generated>
QRIS_STATIC_TEMPLATE=00020101021226670016ID.CO.QRIS.WWW01189360092800123456780215ID10234567890110303UMI51440014ID.CO.QRIS.WWW0215202401011000000000IDR5204599953033605802ID5911MockMerchant6007Jakarta61051234063AABB
```

```bash
# 4. Initialize database (SQLite for dev)
node scripts/migrate.cjs

# 5. Seed admin user + API key + sample data
node scripts/seed-admin.cjs

# 6. Start dev server
bun run dev
# OR: npm run dev

# Open http://localhost:3000
```

---

## 🔐 Default Credentials

After running `seed-admin.cjs`:

| Item | Value |
|------|-------|
| **Login URL** | `http://localhost:3000/login` |
| **Username** | `admin` |
| **Password** | `Preview123!` |
| **API Key** | (shown in seed output, format: `ak_xxx`) |

⚠️ **Change password immediately in production** via Settings page.

---

## 📁 Project Structure

```
qris-gateway/
├── db/                              # Drizzle ORM
│   ├── schema.ts                    # 9 tables (admin_users, api_keys, etc.)
│   └── index.ts                     # DB client (SQLite/Postgres)
├── src/
│   ├── app/                         # Next.js App Router
│   │   ├── api/                     # API routes
│   │   │   ├── payment/             # POST /api/payment
│   │   │   ├── payments/            # GET /api/payments
│   │   │   ├── health/              # GET /api/health
│   │   │   ├── cron/poll/           # Cron job (every minute)
│   │   │   └── admin/               # Admin API
│   │   │       ├── login/
│   │   │       ├── logout/
│   │   │       ├── dashboard-stats/
│   │   │       ├── transactions/
│   │   │       │   ├── export/          # CSV
│   │   │       │   └── export-excel/    # XLSX
│   │   │       ├── api-keys/
│   │   │       ├── settings/
│   │   │       ├── audit-logs/
│   │   │       │   ├── export/          # CSV
│   │   │       │   ├── export-excel/    # XLSX
│   │   │       │   └── retention/       # Stats + purge
│   │   │       ├── webhook/resend/
│   │   │       └── sse/                 # Real-time SSE
│   │   ├── login/                   # Login page
│   │   ├── transactions/            # Transactions list + detail
│   │   ├── audit-logs/              # Audit log viewer
│   │   ├── api-keys/                # API key management
│   │   ├── settings/                # Settings page
│   │   ├── layout.tsx
│   │   └── page.tsx                 # Dashboard
│   ├── components/                  # React components
│   │   ├── dashboard.tsx
│   │   ├── transactions-list.tsx
│   │   ├── transaction-detail.tsx
│   │   ├── audit-logs-viewer.tsx
│   │   ├── api-keys-manager.tsx
│   │   ├── settings-manager.tsx
│   │   └── login-form.tsx
│   ├── lib/
│   │   ├── crypto.ts                # scrypt, AES-GCM, HMAC, SHA-256
│   │   ├── qris.ts                  # QRIS string generator (CRC16-CCITT)
│   │   ├── gopay.ts                 # GoPay API client
│   │   ├── auth.ts                  # Session + cookie + IP binding
│   │   ├── api-auth.ts              # API key auth
│   │   ├── settings.ts              # Settings DAL
│   │   ├── csv.ts                   # CSV utilities
│   │   ├── excel.ts                 # Excel (ExcelJS) utilities
│   │   ├── ulid.ts                  # ULID generator
│   │   └── security/                # 8 security layers
│   │       ├── headers.ts           # L1: CSP, HSTS, X-Frame, etc.
│   │       ├── validation.ts        # L2: Zod schemas
│   │       ├── rate-limit.ts        # L3: Rate limiting
│   │       ├── csrf.ts              # L4: CSRF protection
│   │       ├── audit.ts             # L5: Audit logging
│   │       ├── retention.ts         # Audit log retention (90 days)
│   │       ├── sql-safety.ts        # L7: SQL injection prevention
│   │       ├── xss.ts               # L8: XSS prevention
│   │       └── secrets.ts           # Env validation + UA blocking
│   └── proxy.ts                     # Next.js 16 proxy (formerly middleware)
├── tests/
│   └── integration/
│       ├── api.test.ts              # 23 tests (public API)
│       └── admin-routes.test.ts     # 33 tests (admin API)
├── scripts/
│   ├── migrate.cjs                  # DB migration
│   ├── seed-admin.cjs               # Seed admin + API key + sample data
│   ├── auto-dev.sh                  # Auto-restart dev server
│   ├── e2e-test.cjs                 # E2E test script
│   └── screenshot-v3.cjs            # Screenshot script
├── docs/                            # Documentation
│   ├── API.md                       # API reference
│   ├── ARCHITECTURE.md              # Architecture overview
│   ├── SECURITY.md                  # Security layers
│   └── DEPLOYMENT.md                # Vercel deployment guide
├── .env.example
├── .gitignore
├── vercel.json                      # Vercel cron config
├── drizzle.config.js
├── vitest.config.ts
├── vitest.setup.ts
├── tsconfig.json
├── eslint.config.mjs
├── tailwind.config.ts
├── postcss.config.mjs
├── package.json
└── README.md
```

---

## ✨ Features

### REST API (for client integration)
- `POST /api/payment` — Create transaction + QRIS
- `GET /api/payment/:id` — Transaction detail
- `GET /api/payment/:id/qris.png` — QRIS PNG download
- `GET /api/payments` — List pending transactions
- `GET /api/health` — Health check

### Admin Panel (web UI)
- `/` — Dashboard with real-time SSE stats
- `/transactions` — Search + filter + CSV/Excel export
- `/transactions/:id` — Detail + enhanced webhook history
- `/audit-logs` — Filter + retention stats + CSV/Excel export + purge
- `/api-keys` — Create + revoke
- `/settings` — Runtime configuration

### Admin API
- `POST /api/admin/login` — Login with rate limit + audit log
- `POST /api/admin/logout`
- `GET /api/admin/dashboard-stats`
- `GET/POST /api/admin/transactions`
- `GET /api/admin/transactions/export` — CSV
- `GET /api/admin/transactions/export-excel` — XLSX
- `GET /api/admin/transactions/:id/webhooks` — Webhook history
- `GET/POST/DELETE /api/admin/api-keys`
- `GET/POST /api/admin/settings`
- `POST /api/admin/webhook/resend`
- `GET /api/admin/audit-logs`
- `GET /api/admin/audit-logs/export` — CSV
- `GET /api/admin/audit-logs/export-excel` — XLSX
- `GET/POST /api/admin/audit-logs/retention`
- `GET /api/admin/sse` — Server-Sent Events

### Cron Job
- `POST /api/cron/poll` — Every minute:
  - Purge audit logs > 90 days
  - Detect expired transactions
  - Poll GoPay mutations
  - Retry failed webhooks

---

## 🔧 API Reference

### Create Transaction

```bash
curl -X POST http://localhost:3000/api/payment \
  -H "X-API-Key: ak_xxx" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 50000,
    "mode": "server",
    "customer_ref": "cust_001",
    "metadata": {"product": "Premium"}
  }'
```

**Response:**
```json
{
  "id": "01KWH3J0DYR6WFR3ZMJPKSSYYE",
  "amountBase": 50000,
  "uniqueCode": 0,
  "amountTotal": 50000,
  "mode": "server",
  "status": "pending",
  "qrisString": "0002010102122667...",
  "qrisPngUrl": "http://localhost:3000/api/payment/01KWH3J0.../qris.png",
  "createdAt": "2026-07-02T10:00:00.000Z",
  "expiresAt": "2026-07-02T10:15:00.000Z"
}
```

### Get Transaction Status

```bash
curl http://localhost:3000/api/payment/01KWH3J0... \
  -H "X-API-Key: ak_xxx"
```

### Download QRIS PNG

```bash
curl http://localhost:3000/api/payment/01KWH3J0.../qris.png \
  -H "X-API-Key: ak_xxx" \
  -o qris.png
```

### List Pending Transactions

```bash
curl "http://localhost:3000/api/payments?limit=50&offset=0" \
  -H "X-API-Key: ak_xxx"
```

### Webhook Payload (sent to your webhook URL)

**Event: paid**
```json
{
  "event": "paid",
  "transaction_id": "01KWH3J0...",
  "amount_base": 50000,
  "unique_code": 0,
  "amount_total": 50000,
  "mode": "server",
  "customer_ref": "cust_001",
  "paid_at": "2026-07-02T10:05:00.000Z",
  "settlement": {
    "mutation_id": "MUT-987654",
    "matched_amount": 50000
  },
  "delivery_id": "WD-001",
  "attempt": 1
}
```

**Headers:**
```
X-Event: paid
X-Signature: <hex HMAC-SHA256>
X-Delivery-Id: <ULID>
X-Attempt: 1
Content-Type: application/json
```

**Verify signature (Node.js):**
```javascript
const crypto = require('crypto');
const expected = crypto
  .createHmac('sha256', process.env.WEBHOOK_SECRET)
  .update(rawBody)
  .digest('hex');
// Compare with X-Signature header
```

Full API reference: `docs/API.md`

---

## 🛡️ Security (8 Layers)

| Layer | File | What it does |
|-------|------|--------------|
| 1. Security Headers | `src/lib/security/headers.ts` | CSP, HSTS, X-Frame-Options, Permissions-Policy, COOP, CORP |
| 2. Zod Validation | `src/lib/security/validation.ts` | Strict input validation, reject unknown fields |
| 3. Rate Limiting | `src/lib/security/rate-limit.ts` | API 1000/min, Panel 600/min, Login 10/hour |
| 4. CSRF Protection | `src/lib/security/csrf.ts` | Double-submit cookie pattern |
| 5. Session Security | `src/lib/auth.ts` | Rotation every 30 min, IP binding |
| 6. Audit Logging | `src/lib/security/audit.ts` | All admin actions logged |
| 7. SQL Injection Prevention | `src/lib/security/sql-safety.ts` | Parameterized queries, sort whitelist |
| 8. XSS Prevention | `src/lib/security/xss.ts` | HTML strip, prototype pollution protection |

**Bonus:** Audit log retention (auto-purge > 90 days via cron)

Full details: `docs/SECURITY.md`

---

## ☁️ Deploy to Vercel

### Step 1: Push to GitHub
```bash
git init
git add .
git commit -m "init: QRIS Gateway"
git remote add origin https://github.com/USERNAME/qris-gateway.git
git push -u origin main
```

### Step 2: Create Supabase Postgres
1. Go to https://supabase.com → New Project
2. Get connection string: `postgresql://postgres:[PASS]@db.[PROJECT].supabase.co:5432/postgres`

### Step 3: Switch Drizzle to Postgres

Edit `db/schema.ts`:
```typescript
import { pgTable, text, integer, bytea, uniqueIndex, index } from 'drizzle-orm/pg-core';
// Replace all sqliteTable → pgTable
// Replace blob → bytea
```

Edit `db/index.ts`:
```typescript
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool, { schema });
```

Install driver:
```bash
bun add pg @types/pg
bun remove better-sqlite3 @types/better-sqlite3
```

### Step 4: Import to Vercel
1. Go to https://vercel.com/new
2. Import GitHub repo
3. Framework: Next.js (auto-detected)

### Step 5: Set Environment Variables

| Variable | Value |
|----------|-------|
| `DATABASE_URL` | Supabase connection string |
| `GOPAY_ENCRYPTION_KEY` | `openssl rand -base64 32` |
| `ADMIN_SESSION_SECRET` | `openssl rand -base64 32` |
| `WEBHOOK_SECRET` | `openssl rand -hex 32` |
| `CRON_SECRET` | `openssl rand -hex 16` |
| `QRIS_STATIC_TEMPLATE` | From GoPay Merchant dashboard |

### Step 6: Deploy
Click Deploy. App live at `https://qris-gateway.vercel.app`.

### Step 7: Run Migration on Supabase
```bash
DATABASE_URL="postgresql://..." bun run drizzle-kit push
```

### Step 8: Seed Admin
```bash
DATABASE_URL="postgresql://..." \
ADMIN_USERNAME=admin \
ADMIN_PASSWORD='YourStrongPass123!' \
node scripts/seed-admin.cjs
```

Full guide: `docs/DEPLOYMENT.md`

---

## 🧪 Testing

```bash
# Run all tests (184 tests, ~4 seconds)
bun run test

# Run with coverage
bun run test:coverage

# Run only unit tests
bun run test:unit

# Run only integration tests
bun run test:integration

# Watch mode
bun run test:watch
```

**Test coverage:**
- Unit tests: 128 tests (crypto, qris, validation, sql-safety, xss, security)
- Integration tests: 56 tests (API routes end-to-end)
- Total: 184 tests, all pass

---

## 🛠️ Troubleshooting

### Server won't start

```bash
# Clear cache
rm -rf .next node_modules/.cache

# Reinstall dependencies
rm -rf node_modules
bun install

# Restart
bun run dev
```

### Database errors

```bash
# Reset database
rm -f db/qris.db db/qris.db-wal db/qris.db-shm
node scripts/migrate.cjs
node scripts/seed-admin.cjs
```

### Port 3000 already in use

```bash
# Find process
lsof -i :3000
# Kill it
kill -9 <PID>

# Or use different port
PORT=3001 bun run dev
```

### Login fails

- Check admin user exists: `node scripts/seed-admin.cjs`
- Default credentials: `admin` / `Preview123!`
- Check `.env` has all required secrets

### QRIS not generating

- Check `QRIS_STATIC_TEMPLATE` in `.env` is set
- Get real template from GoPay Merchant dashboard

### Tests fail

```bash
# Clean test DB
rm -f db/test.db*

# Re-run
bun run test
```

---

## 📄 License

MIT — see LICENSE file.

## 🤝 Contributing

1. Fork repo
2. Create branch: `git checkout -b feature/xxx`
3. Commit: `git commit -m 'Add xxx'`
4. Push: `git push origin feature/xxx`
5. Open Pull Request

---

**Built with:** Next.js 16, Drizzle ORM, TypeScript, Tailwind CSS, shadcn/ui, Vitest, ExcelJS
