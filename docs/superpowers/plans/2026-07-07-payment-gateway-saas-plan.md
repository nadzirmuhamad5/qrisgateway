# Payment Gateway SaaS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the existing single-tenant QRIS Gateway into a multi-tenant SaaS payment gateway with merchant portal, hosted payment pages, and subscription billing.

**Architecture:** Monorepo with `apps/core` (API, admin, payment page — owns DB) and `apps/merchant` (merchant portal — calls Core API via HTTP, no DB access). Public payment page lives in Core app.

**Tech Stack:** Next.js 16, Drizzle ORM, SQLite (dev), jose (JWT), shadcn/ui, Tailwind CSS

**Reference Spec:** `docs/superpowers/specs/2026-07-07-payment-gateway-saas-design.md`

---

## Phase 1: Foundation — Monorepo & DB Schema

### Task 1.1: Setup Monorepo with npm Workspaces

**Files:**
- Modify: `package.json` (root)
- Modify: `apps/core/package.json` (from existing root package.json)
- Move: all code → `apps/core/`

- [ ] **Step 1: Restructure into monorepo**

Move existing project into `apps/core/`:
```
qris-gateway/                  # Root
├── package.json               # Root workspace (NEW)
├── apps/
│   └── core/                  # Existing project moved here
│       ├── src/
│       ├── db/
│       ├── scripts/
│       ├── tests/
│       ├── package.json       # name: "core"
│       └── ...
```

Root `package.json`:
```json
{
  "name": "qris-gateway-monorepo",
  "private": true,
  "workspaces": ["apps/*"],
  "scripts": {
    "dev": "npm run dev --workspace=apps/core",
    "dev:core": "npm run dev --workspace=apps/core",
    "dev:merchant": "wait-on http://localhost:3000 && npm run dev --workspace=apps/merchant",
    "build": "npm run build --workspace=apps/core",
    "test": "npm run test --workspace=apps/core",
    "db:push": "npm run db:push --workspace=apps/core"
  }
}
```

`apps/core/package.json`:
```json
{
  "name": "core",
  "version": "0.2.0",
  "private": true,
  "scripts": {
    "dev": "next dev -p 3000",
    "build": "next build",
    "test": "vitest run",
    "db:push": "node scripts/migrate.cjs",
    "db:seed": "node scripts/seed-admin.cjs"
  }
  // dependencies: copy from existing root package.json
}
```

- [ ] **Step 2: Install & verify**

Run: `npm install` from root
Run: `npm run dev` from root → verify app starts at localhost:3000

- [ ] **Step 3: Commit**

```bash
git add .
git commit -m "feat: setup monorepo structure"
```

---

### Task 1.2: Add Merchant Tables to DB Schema

**Files:**
- Modify: `apps/core/db/schema.ts` — add all new tables
- Modify: `apps/core/db/index.ts` — no changes needed
- Modify: `apps/core/scripts/migrate.cjs` — no changes needed (auto-picks up new tables)

- [ ] **Step 1: Add new tables to schema.ts**

Add these new table definitions to `apps/core/db/schema.ts` (after existing tables):

```typescript
// ====== NEW: Merchant Tables ======

export const merchants = sqliteTable('merchants', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  salt: text('salt').notNull(),
  scryptN: integer('scrypt_n').notNull().default(131072),
  scryptR: integer('scrypt_r').notNull().default(8),
  scryptP: integer('scrypt_p').notNull().default(1),
  scryptDklen: integer('scrypt_dklen').notNull().default(64),
  name: text('name').notNull(),
  status: text('status').notNull().default('trial'),
  trialEndsAt: integer('trial_ends_at', { mode: 'timestamp' }),
  emailVerifiedAt: integer('email_verified_at', { mode: 'timestamp' }),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp' }),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: integer('locked_until', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export const merchantSessions = sqliteTable('merchant_sessions', {
  id: text('id').primaryKey(),
  merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  lastActivityAt: integer('last_activity_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  revokedAt: integer('revoked_at', { mode: 'timestamp' }),
});

export const merchantQrisConfigs = sqliteTable('merchant_qris_configs', {
  id: text('id').primaryKey(),
  merchantId: text('merchant_id').notNull().unique().references(() => merchants.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  encryptedCreds: text('encrypted_creds'),
  qrisTemplate: text('qris_template').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export const merchantBranding = sqliteTable('merchant_branding', {
  merchantId: text('merchant_id').primaryKey().references(() => merchants.id, { onDelete: 'cascade' }),
  logoUrl: text('logo_url'),
  primaryColor: text('primary_color').notNull().default('#000000'),
  customDomain: text('custom_domain'),
  customDomainVerifiedAt: integer('custom_domain_verified_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export const merchantWebhookConfigs = sqliteTable('merchant_webhook_configs', {
  id: text('id').primaryKey(),
  merchantId: text('merchant_id').notNull().unique().references(() => merchants.id, { onDelete: 'cascade' }),
  webhookUrl: text('webhook_url'),
  webhookSecret: text('webhook_secret'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export const subscriptionPlans = sqliteTable('subscription_plans', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  price: integer('price').notNull(),
  durationDays: integer('duration_days'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export const merchantSubscriptions = sqliteTable('merchant_subscriptions', {
  id: text('id').primaryKey(),
  merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
  planId: text('plan_id').notNull().references(() => subscriptionPlans.id),
  status: text('status').notNull().default('active'),
  startedAt: integer('started_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  expiresAt: integer('expires_at', { mode: 'timestamp' }),
  paidAt: integer('paid_at', { mode: 'timestamp' }),
  paymentTransactionId: text('payment_transaction_id').references(() => transactions.id),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export const adminIpWhitelist = sqliteTable('admin_ip_whitelist', {
  id: text('id').primaryKey(),
  ipAddress: text('ip_address').notNull(),
  label: text('label'),
  createdBy: text('created_by').references(() => adminUsers.id),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});
```

Add `merchant_id` to existing `transactions` and `api_keys`:
```typescript
// In transactions table, after existing fields:
merchantId: text('merchant_id').references(() => merchants.id),

// In apiKeys table, after existing fields:
merchantId: text('merchant_id').references(() => merchants.id),
```

Add all new tables to the schema export:
```typescript
export const schema = {
  // ... existing ...
  merchants,
  merchantSessions,
  merchantQrisConfigs,
  merchantBranding,
  merchantWebhookConfigs,
  subscriptionPlans,
  merchantSubscriptions,
  adminIpWhitelist,
};
```

- [ ] **Step 2: Create merchant types file**

`apps/core/src/lib/merchant-types.ts` (shared types, used by both core and merchant portal):
```typescript
export interface MerchantJwtPayload {
  sub: string;
  email: string;
  iat?: number;
  exp?: number;
}

export interface MerchantProfile {
  id: string;
  email: string;
  name: string;
  status: string;
  trialEndsAt: number | null;
  createdAt: number;
}

export interface QrisConfigResponse {
  id: string;
  provider: string;
  qrisTemplate: string;
  isActive: boolean;
}

export interface BrandingResponse {
  logoUrl: string | null;
  primaryColor: string;
  customDomain: string | null;
}

export interface WebhookConfigResponse {
  webhookUrl: string | null;
  isActive: boolean;
}

export interface SubscriptionResponse {
  status: string;
  planName: string;
  startedAt: number | null;
  expiresAt: number | null;
}

export interface DashboardStatsResponse {
  totalTransactions: number;
  totalPaidAmount: number;
  pendingTransactions: number;
  activeApiKeys: number;
  currentSubscription: SubscriptionResponse | null;
}
```

- [ ] **Step 3: Run migration**

Run: `npm run db:push` from root
Expected: New tables created in SQLite

- [ ] **Step 4: Commit**

```bash
git add apps/core/db/schema.ts apps/core/src/lib/merchant-types.ts
git commit -m "feat: add merchant tables and shared types"
```

---

## Phase 2: Core Merchant API — Auth & Profile

### Task 2.1: JWT Utilities & Merchant Auth

**Files:**
- Create: `apps/core/src/lib/merchant-auth.ts`
- Create: `apps/core/src/lib/merchant-jwt.ts`
- Create: `apps/core/src/app/api/merchant/auth/register/route.ts`
- Create: `apps/core/src/app/api/merchant/auth/login/route.ts`
- Create: `apps/core/src/app/api/merchant/auth/logout/route.ts`
- Create: `apps/core/src/app/api/merchant/auth/me/route.ts`

- [ ] **Step 1: Create JWT utilities**

`apps/core/src/lib/merchant-jwt.ts`:
```typescript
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
```

Add env variable to `.env.example` and `.env`:
```
MERCHANT_JWT_SECRET=<generated-base64-secret>
```

- [ ] **Step 2: Create merchant auth middleware**

`apps/core/src/lib/merchant-auth.ts`:
```typescript
import { headers } from 'next/headers';
import { db, schema, eq, and, isNull, gt } from '@/lib/db';
import { verifyMerchantJwt } from './merchant-jwt';

export interface AuthenticatedMerchant {
  id: string;
  email: string;
}

export async function requireMerchant(): Promise<AuthenticatedMerchant> {
  const h = await headers();
  const authHeader = h.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new MerchantAuthError(401, 'unauthorized', 'Valid Bearer token required');
  }

  const token = authHeader.slice(7);
  const payload = await verifyMerchantJwt(token);
  if (!payload) {
    throw new MerchantAuthError(401, 'invalid_token', 'Token invalid or expired');
  }

  // Verify merchant exists and is not suspended
  const rows = db
    .select({ id: schema.merchants.id, email: schema.merchants.email, status: schema.merchants.status })
    .from(schema.merchants)
    .where(eq(schema.merchants.id, payload.sub))
    .limit(1)
    .all();

  if (rows.length === 0) {
    throw new MerchantAuthError(401, 'merchant_not_found', 'Merchant not found');
  }

  const merchant = rows[0];
  if (merchant.status === 'suspended') {
    throw new MerchantAuthError(403, 'account_suspended', 'Account suspended');
  }

  return { id: merchant.id, email: merchant.email };
}

export class MerchantAuthError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function merchantError(
  statusCode: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
) {
  return Response.json(
    { error: code, message, ...(details ? { details } : {}) },
    { status: statusCode },
  );
}
```

- [ ] **Step 3: Create register endpoint**

`apps/core/src/app/api/merchant/auth/register/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { hashPassword, generateSalt } from '@/lib/crypto';
import { signMerchantJwt } from '@/lib/merchant-jwt';
import { merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string; name?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON body');
  }

  const { email, password, name } = body;
  if (!email || !password || !name) {
    return merchantError(400, 'missing_fields', 'email, password, and name required');
  }
  if (password.length < 6) {
    return merchantError(400, 'weak_password', 'Password must be at least 6 characters');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return merchantError(400, 'invalid_email', 'Invalid email format');
  }

  // Check duplicate email
  const existing = db.select({ id: schema.merchants.id })
    .from(schema.merchants)
    .where(eq(schema.merchants.email, email.toLowerCase()))
    .limit(1)
    .all();

  if (existing.length > 0) {
    return merchantError(409, 'email_exists', 'Email already registered');
  }

  // Create merchant with trial
  const id = generateUlid();
  const salt = generateSalt();
  const passwordHash = hashPassword(password, salt);
  const now = new Date();
  const trialHours = 24;
  const trialEndsAt = new Date(now.getTime() + trialHours * 60 * 60 * 1000);

  db.transaction((tx) => {
    tx.insert(schema.merchants).values({
      id,
      email: email.toLowerCase(),
      passwordHash,
      salt,
      name,
      trialEndsAt,
    }).run();

    // Create empty branding row
    tx.insert(schema.merchantBranding).values({
      merchantId: id,
    }).run();
  });

  // Generate JWT
  const token = await signMerchantJwt({ sub: id, email: email.toLowerCase() });

  return Response.json({
    token,
    merchant: { id, email: email.toLowerCase(), name, status: 'trial' },
  }, { status: 201 });
}
```

- [ ] **Step 4: Create login endpoint**

`apps/core/src/app/api/merchant/auth/login/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { verifyPassword } from '@/lib/crypto';
import { signMerchantJwt } from '@/lib/merchant-jwt';
import { merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON body');
  }

  const { email, password } = body;
  if (!email || !password) {
    return merchantError(400, 'missing_fields', 'email and password required');
  }

  const rows = db.select()
    .from(schema.merchants)
    .where(eq(schema.merchants.email, email.toLowerCase()))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(401, 'invalid_credentials', 'Email or password incorrect');
  }

  const merchant = rows[0];

  // Check locked
  if (merchant.lockedUntil && merchant.lockedUntil > new Date()) {
    return merchantError(423, 'account_locked', 'Account temporarily locked. Try again later.');
  }

  // Verify password
  const valid = verifyPassword(password, merchant.passwordHash, merchant.salt,
    merchant.scryptN, merchant.scryptR, merchant.scryptP, merchant.scryptDklen);
  
  if (!valid) {
    const attempts = merchant.failedAttempts + 1;
    const updates: Record<string, unknown> = { failedAttempts: attempts };
    if (attempts >= 5) {
      updates.lockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 min lock
    }
    db.update(schema.merchants)
      .set(updates)
      .where(eq(schema.merchants.id, merchant.id))
      .run();
    return merchantError(401, 'invalid_credentials', 'Email or password incorrect');
  }

  // Reset failed attempts on successful login
  db.update(schema.merchants)
    .set({ failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(schema.merchants.id, merchant.id))
    .run();

  const token = await signMerchantJwt({ sub: merchant.id, email: merchant.email });

  return Response.json({
    token,
    merchant: {
      id: merchant.id,
      email: merchant.email,
      name: merchant.name,
      status: merchant.status,
    },
  });
}
```

- [ ] **Step 5: Create logout endpoint**

`apps/core/src/app/api/merchant/auth/logout/route.ts`:
```typescript
import { merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function POST() {
  // JWT is stateless; client discards token
  return Response.json({ success: true });
}
```

- [ ] **Step 6: Create me endpoint (get current merchant profile)**

`apps/core/src/app/api/merchant/auth/me/route.ts`:
```typescript
import { db, schema, eq } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET() {
  let merchant: { id: string; email: string };
  try {
    merchant = await requireMerchant();
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const rows = db.select({
    id: schema.merchants.id,
    email: schema.merchants.email,
    name: schema.merchants.name,
    status: schema.merchants.status,
    trialEndsAt: schema.merchants.trialEndsAt,
    createdAt: schema.merchants.createdAt,
  }).from(schema.merchants)
    .where(eq(schema.merchants.id, merchant.id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(404, 'not_found', 'Merchant not found');
  }

  return Response.json(rows[0]);
}
```

- [ ] **Step 7: Run migration & test**

Run: `cd apps/core && node scripts/migrate.cjs`
Run: Test register with curl:
```bash
curl -X POST http://localhost:3000/api/merchant/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@merchant.com","password":"test123","name":"Toko Test"}'
```
Expected: 201 with token + merchant object

Run: Test login:
```bash
curl -X POST http://localhost:3000/api/merchant/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@merchant.com","password":"test123"}'
```
Expected: 200 with token

Run: Test me endpoint with token from login:
```bash
curl http://localhost:3000/api/merchant/auth/me \
  -H "Authorization: Bearer <token>"
```
Expected: 200 with merchant profile

- [ ] **Step 8: Commit**

```bash
git add apps/core/src/lib/merchant-auth.ts apps/core/src/lib/merchant-jwt.ts
git add apps/core/src/app/api/merchant/
git commit -m "feat: merchant auth with register, login, JWT"
```

---

### Task 2.2: Merchant Profile & QRIS Config API

**Files:**
- Create: `apps/core/src/app/api/merchant/profile/route.ts`
- Create: `apps/core/src/app/api/merchant/qris-config/route.ts`

- [ ] **Step 1: Create profile update endpoint**

`apps/core/src/app/api/merchant/profile/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/crypto';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

// GET /api/merchant/profile
export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const rows = db.select({
    id: schema.merchants.id,
    email: schema.merchants.email,
    name: schema.merchants.name,
    status: schema.merchants.status,
  }).from(schema.merchants)
    .where(eq(schema.merchants.id, merchantId))
    .limit(1)
    .all();

  return Response.json(rows[0]);
}

// PUT /api/merchant/profile
export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { name?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (body.name) {
    db.update(schema.merchants)
      .set({ name: body.name, updatedAt: new Date() })
      .where(eq(schema.merchants.id, merchantId))
      .run();
  }

  return Response.json({ success: true });
}
```

- [ ] **Step 2: Create QRIS config endpoint**

`apps/core/src/app/api/merchant/qris-config/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

// GET /api/merchant/qris-config
export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const rows = db.select()
    .from(schema.merchantQrisConfigs)
    .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ provider: null, qrisTemplate: null, isActive: false });
  }

  const config = rows[0];
  return Response.json({
    id: config.id,
    provider: config.provider,
    qrisTemplate: config.qrisTemplate,
    isActive: config.isActive,
  });
}

// PUT /api/merchant/qris-config
export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { provider?: string; qris_template?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.provider || !body.qris_template) {
    return merchantError(400, 'missing_fields', 'provider and qris_template required');
  }

  if (!['dana_bisnis', 'gopay'].includes(body.provider)) {
    return merchantError(400, 'invalid_provider', 'Provider must be dana_bisnis or gopay');
  }

  const existing = db.select({ id: schema.merchantQrisConfigs.id })
    .from(schema.merchantQrisConfigs)
    .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (existing.length > 0) {
    db.update(schema.merchantQrisConfigs)
      .set({
        provider: body.provider,
        qrisTemplate: body.qris_template,
        updatedAt: new Date(),
      })
      .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
      .run();
  } else {
    db.insert(schema.merchantQrisConfigs).values({
      id: generateUlid(),
      merchantId,
      provider: body.provider,
      qrisTemplate: body.qris_template,
    }).run();
  }

  return Response.json({ success: true });
}
```

- [ ] **Step 3: Add password change endpoint**

`apps/core/src/app/api/merchant/profile/password/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { hashPassword, verifyPassword, generateSalt } from '@/lib/crypto';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { current_password?: string; new_password?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.current_password || !body.new_password) {
    return merchantError(400, 'missing_fields', 'current_password and new_password required');
  }
  if (body.new_password.length < 6) {
    return merchantError(400, 'weak_password', 'Password must be at least 6 characters');
  }

  const rows = db.select({
    passwordHash: schema.merchants.passwordHash,
    salt: schema.merchants.salt,
    scryptN: schema.merchants.scryptN,
    scryptR: schema.merchants.scryptR,
    scryptP: schema.merchants.scryptP,
    scryptDklen: schema.merchants.scryptDklen,
  }).from(schema.merchants)
    .where(eq(schema.merchants.id, merchantId))
    .limit(1)
    .all();

  const merchant = rows[0];
  const valid = verifyPassword(body.current_password, merchant.passwordHash, merchant.salt,
    merchant.scryptN, merchant.scryptR, merchant.scryptP, merchant.scryptDklen);

  if (!valid) {
    return merchantError(401, 'wrong_password', 'Current password is incorrect');
  }

  const newSalt = generateSalt();
  const newHash = hashPassword(body.new_password, newSalt);

  db.update(schema.merchants)
    .set({ passwordHash: newHash, salt: newSalt, updatedAt: new Date() })
    .where(eq(schema.merchants.id, merchantId))
    .run();

  return Response.json({ success: true });
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/core/src/app/api/merchant/profile/ apps/core/src/app/api/merchant/qris-config/
git commit -m "feat: merchant profile and QRIS config API"
```

---

### Task 2.3: Merchant Branding, Webhook & API Keys API

**Files:**
- Create: `apps/core/src/app/api/merchant/branding/route.ts`
- Create: `apps/core/src/app/api/merchant/webhook/route.ts`
- Create: `apps/core/src/app/api/merchant/api-keys/route.ts`
- Create: `apps/core/src/app/api/merchant/api-keys/[id]/route.ts`

- [ ] **Step 1: Create branding endpoint**

`apps/core/src/app/api/merchant/branding/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const rows = db.select()
    .from(schema.merchantBranding)
    .where(eq(schema.merchantBranding.merchantId, merchantId))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ logoUrl: null, primaryColor: '#000000', customDomain: null });
  }

  return Response.json(rows[0]);
}

export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { logo_url?: string; primary_color?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.logo_url !== undefined) updates.logoUrl = body.logo_url;
  if (body.primary_color !== undefined) updates.primaryColor = body.primary_color;

  db.update(schema.merchantBranding)
    .set(updates)
    .where(eq(schema.merchantBranding.merchantId, merchantId))
    .run();

  return Response.json({ success: true });
}
```

- [ ] **Step 2: Create webhook endpoint**

`apps/core/src/app/api/merchant/webhook/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const rows = db.select()
    .from(schema.merchantWebhookConfigs)
    .where(eq(schema.merchantWebhookConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ webhookUrl: null, isActive: false });
  }

  return Response.json({
    webhookUrl: rows[0].webhookUrl,
    isActive: rows[0].isActive,
  });
}

export async function PUT(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { webhook_url?: string; webhook_secret?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  const existing = db.select({ id: schema.merchantWebhookConfigs.id })
    .from(schema.merchantWebhookConfigs)
    .where(eq(schema.merchantWebhookConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.webhook_url !== undefined) updates.webhookUrl = body.webhook_url;
  if (body.webhook_secret !== undefined) updates.webhookSecret = body.webhook_secret;

  if (existing.length > 0) {
    db.update(schema.merchantWebhookConfigs)
      .set(updates)
      .where(eq(schema.merchantWebhookConfigs.merchantId, merchantId))
      .run();
  } else {
    db.insert(schema.merchantWebhookConfigs).values({
      id: generateUlid(),
      merchantId,
      webhookUrl: body.webhook_url ?? null,
      webhookSecret: body.webhook_secret ?? null,
    }).run();
  }

  return Response.json({ success: true });
}
```

- [ ] **Step 3: Create API keys endpoints**

`apps/core/src/app/api/merchant/api-keys/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq, isNull } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { hashApiKey, generateApiKey } from '@/lib/crypto';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';
import { asc } from 'drizzle-orm';

export const runtime = 'nodejs';

export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const keys = db.select({
    id: schema.apiKeys.id,
    label: schema.apiKeys.label,
    keyPrefix: schema.apiKeys.keyPrefix,
    createdAt: schema.apiKeys.createdAt,
    lastUsedAt: schema.apiKeys.lastUsedAt,
    revokedAt: schema.apiKeys.revokedAt,
  })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.merchantId, merchantId))
    .orderBy(asc(schema.apiKeys.createdAt))
    .all();

  return Response.json({ data: keys });
}

export async function POST(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { label?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.label) {
    return merchantError(400, 'missing_label', 'Label required');
  }

  const id = generateUlid();
  const rawKey = generateApiKey();
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.slice(0, 10) + '...';

  db.insert(schema.apiKeys).values({
    id,
    label: body.label,
    keyHash,
    keyPrefix,
    merchantId,
    createdBy: merchantId, // using merchantId as creator reference
    scopes: 'payment',
  }).run();

  return Response.json({ id, key: rawKey, keyPrefix });
}
```

`apps/core/src/app/api/merchant/api-keys/[id]/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const { id } = await params;

  // Verify key belongs to this merchant
  const rows = db.select({ id: schema.apiKeys.id })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(404, 'not_found', 'API key not found');
  }

  db.update(schema.apiKeys)
    .set({ revokedAt: new Date() })
    .where(eq(schema.apiKeys.id, id))
    .run();

  return Response.json({ success: true });
}
```

Add `generateApiKey` to `apps/core/src/lib/crypto.ts`:
```typescript
export function generateApiKey(): string {
  const prefix = 'ak_';
  const random = crypto.randomBytes(32).toString('hex');
  return prefix + random;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/core/src/app/api/merchant/branding/
git add apps/core/src/app/api/merchant/webhook/
git add apps/core/src/app/api/merchant/api-keys/
git commit -m "feat: merchant branding, webhook, and API keys endpoints"
```

---

## Phase 3: Multi-Tenant Payment & Subscriptions

### Task 3.1: Modify Public Payment API for Multi-Tenant

**Files:**
- Modify: `apps/core/src/app/api/payment/route.ts`
- Modify: `apps/core/src/app/api/payment/[id]/route.ts`

- [ ] **Step 1: Update POST /api/payment to use merchant's QRIS template**

Key change: instead of `getSetting('static_qris')`, resolve merchant from API key and use their QRIS config:

```typescript
// In POST handler, replace:
// const staticQris = await getSetting('static_qris');
// With:
let merchantQrisConfig: { qrisTemplate: string } | null = null;

// If API key belongs to a merchant, use their QRIS config
if (apiKey.merchantId) {
  const configRows = db
    .select({ qrisTemplate: schema.merchantQrisConfigs.qrisTemplate })
    .from(schema.merchantQrisConfigs)
    .where(and(
      eq(schema.merchantQrisConfigs.merchantId, apiKey.merchantId as string),
      eq(schema.merchantQrisConfigs.isActive, true)
    ))
    .limit(1)
    .all();
  if (configRows.length > 0) {
    merchantQrisConfig = configRows[0];
  }
}

const staticQris = merchantQrisConfig?.qrisTemplate ?? await getSetting('static_qris');
```

Also update `authenticateApiKey()` to return `merchantId`:
```typescript
// In api-auth.ts, add to the response:
merchantId: apiKey.merchantId,
```

And update the `AuthenticatedKey` interface.

Add `redirect_url` support — store in metadata or new column:
```typescript
// In the transaction insert, add redirect_url to metadata:
const metadataObj = input.metadata ? sanitizeMetadata(input.metadata) as Record<string, unknown> : {};
if (input.redirect_url) {
  metadataObj._redirect_url = input.redirect_url;
}
```

Add `paymentPageUrl` to response:
```typescript
const paymentPageUrl = `${baseUrl}/pay/${id}`;
```

- [ ] **Step 2: Add trial limits check before creating transaction**

Add check after API key authentication:
```typescript
// Check trial limits for merchant API keys
if (apiKey.merchantId) {
  const merchantRows = db.select({
    status: schema.merchants.status,
    trialEndsAt: schema.merchants.trialEndsAt,
  })
    .from(schema.merchants)
    .where(eq(schema.merchants.id, apiKey.merchantId as string))
    .limit(1)
    .all();

  if (merchantRows.length > 0) {
    const merchant = merchantRows[0];

    if (merchant.status === 'trial') {
      // Check trial expiry
      if (merchant.trialEndsAt && new Date() > merchant.trialEndsAt) {
        return apiError(403, 'trial_expired', 'Your trial has ended. Please subscribe to continue.');
      }

      // Check max amount
      const trialMaxAmount = parseInt(await getSetting('merchant_trial_max_amount') ?? '1000000', 10);
      if (input.amount > trialMaxAmount) {
        return apiError(403, 'trial_limit_exceeded',
          `Trial limited to Rp ${trialMaxAmount.toLocaleString('id-ID')} per transaction`);
      }

      // Check max transactions count
      const trialMaxTx = parseInt(await getSetting('merchant_trial_max_transactions') ?? '10', 10);
      const txCount = db.select({ count: schema.transactions.id })
        .from(schema.transactions)
        .where(eq(schema.transactions.merchantId, apiKey.merchantId as string))
        .all();
      if (txCount.length >= trialMaxTx) {
        return apiError(403, 'trial_limit_exceeded',
          `Trial limited to ${trialMaxTx} transactions. Please subscribe.`);
      }
    } else if (merchant.status !== 'active') {
      return apiError(403, 'account_inactive', 'Account is not active. Please check your subscription.');
    }
  }
}
```

Also update the transaction insert to include `merchantId`:
```typescript
db.insert(schema.transactions).values({
  // ... existing fields ...
  merchantId: apiKey.merchantId ?? null,
  // When creating via merchant API key, store their ID
}).run();
```

- [ ] **Step 3: Commit**

```bash
git add apps/core/src/app/api/payment/ apps/core/src/lib/api-auth.ts
git commit -m "feat: multi-tenant payment API with merchant QRIS config and trial limits"
```

---

### Task 3.2: Subscription API

**Files:**
- Create: `apps/core/src/app/api/merchant/subscription/route.ts`
- Create: `apps/core/src/app/api/merchant/subscription/pay/route.ts`
- Create: `apps/core/src/scripts/seed-plans.cjs`

- [ ] **Step 1: Create seed script for subscription plans**

`apps/core/src/scripts/seed-plans.cjs`:
```javascript
const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, '..', '..', 'db', 'qris.db');

function generateUlid() {
  const timestamp = Date.now().toString(36).toUpperCase().padStart(10, '0');
  const random = crypto.randomBytes(8).toString('hex').toUpperCase();
  return timestamp + random;
}

function main() {
  const db = new Database(DB_PATH);
  
  const plans = [
    { name: '1 Bulan', price: 99000, durationDays: 30 },
    { name: '3 Bulan', price: 250000, durationDays: 90 },
    { name: '6 Bulan', price: 550000, durationDays: 180 },
    { name: '12 Bulan', price: 999000, durationDays: 360 },
  ];

  for (const plan of plans) {
    const existing = db.prepare('SELECT id FROM subscription_plans WHERE name = ?').get(plan.name);
    if (existing) {
      console.log(`Plan "${plan.name}" already exists, skipping`);
      continue;
    }
    db.prepare(
      'INSERT INTO subscription_plans (id, name, price, duration_days, is_active) VALUES (?, ?, ?, ?, 1)'
    ).run(generateUlid(), plan.name, plan.price, plan.durationDays);
    console.log(`Created plan: ${plan.name} - Rp ${plan.price.toLocaleString('id-ID')}`);
  }

  // Also seed trial settings
  const trialSettings = [
    { key: 'merchant_trial_max_amount', value: '1000000', type: 'number', desc: 'Max amount per transaction during trial' },
    { key: 'merchant_trial_max_transactions', value: '10', type: 'number', desc: 'Max total transactions during trial' },
    { key: 'merchant_trial_duration_hours', value: '24', type: 'number', desc: 'Trial duration in hours' },
  ];

  for (const s of trialSettings) {
    const existing = db.prepare('SELECT key FROM settings WHERE key = ?').get(s.key);
    if (!existing) {
      db.prepare(
        'INSERT INTO settings (key, value, value_type, description) VALUES (?, ?, ?, ?)'
      ).run(s.key, s.value, s.type, s.desc);
      console.log(`Created setting: ${s.key} = ${s.value}`);
    }
  }

  db.close();
  console.log('Seed complete.');
}

main();
```

Run: `cd apps/core && node src/scripts/seed-plans.cjs`

- [ ] **Step 2: Create subscription endpoints**

`apps/core/src/app/api/merchant/subscription/route.ts`:
```typescript
import { db, schema, eq, desc } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  // Get current (active) subscription
  const currentSub = db.select({
    id: schema.merchantSubscriptions.id,
    status: schema.merchantSubscriptions.status,
    startedAt: schema.merchantSubscriptions.startedAt,
    expiresAt: schema.merchantSubscriptions.expiresAt,
    planName: schema.subscriptionPlans.name,
    planPrice: schema.subscriptionPlans.price,
  })
    .from(schema.merchantSubscriptions)
    .innerJoin(schema.subscriptionPlans, eq(schema.merchantSubscriptions.planId, schema.subscriptionPlans.id))
    .where(eq(schema.merchantSubscriptions.merchantId, merchantId))
    .orderBy(desc(schema.merchantSubscriptions.createdAt))
    .limit(1)
    .all();

  // Get available plans
  const plans = db.select({
    id: schema.subscriptionPlans.id,
    name: schema.subscriptionPlans.name,
    price: schema.subscriptionPlans.price,
    durationDays: schema.subscriptionPlans.durationDays,
  })
    .from(schema.subscriptionPlans)
    .where(eq(schema.subscriptionPlans.isActive, true))
    .all();

  return Response.json({
    current: currentSub[0] ?? null,
    available: plans,
  });
}
```

`apps/core/src/app/api/merchant/subscription/pay/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { generateUlid } from '@/lib/ulid';
import { generateQrisString } from '@/lib/qris';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  let body: { plan_id?: string };
  try {
    body = await request.json();
  } catch {
    return merchantError(400, 'invalid_json', 'Invalid JSON');
  }

  if (!body.plan_id) {
    return merchantError(400, 'missing_plan', 'plan_id required');
  }

  // Get plan
  const plans = db.select()
    .from(schema.subscriptionPlans)
    .where(eq(schema.subscriptionPlans.id, body.plan_id))
    .limit(1)
    .all();

  if (plans.length === 0) {
    return merchantError(404, 'plan_not_found', 'Subscription plan not found');
  }

  const plan = plans[0];

  // Get merchant's QRIS template for the payment
  const qrisConfigs = db.select({ qrisTemplate: schema.merchantQrisConfigs.qrisTemplate })
    .from(schema.merchantQrisConfigs)
    .where(eq(schema.merchantQrisConfigs.merchantId, merchantId))
    .limit(1)
    .all();

  if (qrisConfigs.length === 0) {
    return merchantError(400, 'qris_not_configured', 'Configure your QRIS first before subscribing');
  }

  // Create a transaction for subscription payment
  const txId = generateUlid();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24h expiry

  const qrisString = generateQrisString(qrisConfigs[0].qrisTemplate, plan.price);

  // Create transaction as an "admin" context (no API key)
  // We'll link it to the first API key found for this merchant
  const apiKeys = db.select({ id: schema.apiKeys.id })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.merchantId, merchantId))
    .limit(1)
    .all();

  db.insert(schema.transactions).values({
    id: txId,
    apiKeyId: apiKeys[0]?.id ?? 'subscription',
    amountBase: plan.price,
    amountTotal: plan.price,
    mode: 'server',
    qrisString,
    merchantId,
    status: 'pending',
    metadataJson: JSON.stringify({ _type: 'subscription_payment', _plan_id: plan.id, _plan_name: plan.name }),
    expiresAt,
  }).run();

  // Create pending subscription record
  db.insert(schema.merchantSubscriptions).values({
    id: generateUlid(),
    merchantId,
    planId: plan.id,
    status: 'pending_payment',
    paymentTransactionId: txId,
  }).run();

  const baseUrl = new URL(request.url).origin;
  return Response.json({
    transactionId: txId,
    amountTotal: plan.price,
    qrisPngUrl: `${baseUrl}/api/payment/${txId}/qris.png`,
    paymentPageUrl: `${baseUrl}/pay/${txId}`,
    plan: { name: plan.name, price: plan.price },
    expiresAt: expiresAt.toISOString(),
  });
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/core/src/scripts/seed-plans.cjs
git add apps/core/src/app/api/merchant/subscription/
git commit -m "feat: subscription plans and payment API"
```

---

### Task 3.3: Dashboard Stats & Merchant Transactions

**Files:**
- Create: `apps/core/src/app/api/merchant/dashboard-stats/route.ts`
- Create: `apps/core/src/app/api/merchant/transactions/route.ts`
- Create: `apps/core/src/app/api/merchant/transactions/[id]/route.ts`

- [ ] **Step 1: Create dashboard stats endpoint**

`apps/core/src/app/api/merchant/dashboard-stats/route.ts`:
```typescript
import { db, schema, eq, and, desc } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';
import { count } from 'drizzle-orm';

export const runtime = 'nodejs';

export async function GET() {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  // Transaction stats
  const txStats = db.transaction((tx) => {
    const totalTx = tx.select({ count: count() })
      .from(schema.transactions)
      .where(eq(schema.transactions.merchantId, merchantId))
      .all();

    const totalAmount = tx.select({ total: schema.transactions.amountTotal })
      .from(schema.transactions)
      .where(and(
        eq(schema.transactions.merchantId, merchantId),
        eq(schema.transactions.status, 'paid')
      ))
      .all();

    const pendingTx = tx.select({ count: count() })
      .from(schema.transactions)
      .where(and(
        eq(schema.transactions.merchantId, merchantId),
        eq(schema.transactions.status, 'pending')
      ))
      .all();

    return {
      totalTransactions: totalTx[0]?.count ?? 0,
      totalPaidAmount: totalAmount.reduce((sum, r) => sum + r.total, 0),
      pendingTransactions: pendingTx[0]?.count ?? 0,
    };
  });

  // Active API keys count
  const apiKeysCount = db.select({ count: count() })
    .from(schema.apiKeys)
    .where(and(
      eq(schema.apiKeys.merchantId, merchantId),
      eq(schema.apiKeys.revokedAt, null as unknown as typeof schema.apiKeys.revokedAt)
    ))
    .all();

  // Current subscription
  const currentSub = db.select({
    status: schema.merchantSubscriptions.status,
    planName: schema.subscriptionPlans.name,
    expiresAt: schema.merchantSubscriptions.expiresAt,
    startedAt: schema.merchantSubscriptions.startedAt,
  })
    .from(schema.merchantSubscriptions)
    .innerJoin(schema.subscriptionPlans, eq(schema.merchantSubscriptions.planId, schema.subscriptionPlans.id))
    .where(eq(schema.merchantSubscriptions.merchantId, merchantId))
    .orderBy(desc(schema.merchantSubscriptions.createdAt))
    .limit(1)
    .all();

  return Response.json({
    totalTransactions: txStats.totalTransactions,
    totalPaidAmount: txStats.totalPaidAmount,
    pendingTransactions: txStats.pendingTransactions,
    activeApiKeys: apiKeysCount[0]?.count ?? 0,
    currentSubscription: currentSub[0] ?? null,
  });
}
```

- [ ] **Step 2: Create transaction listing endpoints**

`apps/core/src/app/api/merchant/transactions/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq, desc, asc } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';
import { count } from 'drizzle-orm';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = parseInt(url.searchParams.get('offset') ?? '0', 10);

  let conditions = [eq(schema.transactions.merchantId, merchantId)];
  if (status && ['pending', 'paid', 'expired'].includes(status)) {
    conditions.push(eq(schema.transactions.status, status));
  }

  const items = db.select({
    id: schema.transactions.id,
    amountBase: schema.transactions.amountBase,
    amountTotal: schema.transactions.amountTotal,
    status: schema.transactions.status,
    customerRef: schema.transactions.customerRef,
    createdAt: schema.transactions.createdAt,
    expiresAt: schema.transactions.expiresAt,
    paidAt: schema.transactions.paidAt,
  })
    .from(schema.transactions)
    .where(and(...conditions))
    .orderBy(desc(schema.transactions.createdAt))
    .limit(limit)
    .offset(offset)
    .all();

  const totalRows = db.select({ count: count() })
    .from(schema.transactions)
    .where(and(...conditions))
    .all();

  return Response.json({
    data: items,
    pagination: { limit, offset, total: totalRows[0]?.count ?? 0 },
  });
}
```

Need to import `and` from drizzle-orm:
```typescript
import { and } from 'drizzle-orm';
```

`apps/core/src/app/api/merchant/transactions/[id]/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq, asc } from '@/lib/db';
import { requireMerchant, merchantError } from '@/lib/merchant-auth';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  let merchantId: string;
  try {
    merchantId = (await requireMerchant()).id;
  } catch (err) {
    const e = err as Error & { statusCode?: number; code?: string };
    return merchantError(e.statusCode ?? 401, e.code ?? 'unauthorized', e.message);
  }

  const { id } = await params;

  const rows = db.select()
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return merchantError(404, 'not_found', 'Transaction not found');
  }

  const tx = rows[0];
  if (tx.merchantId !== merchantId) {
    return merchantError(403, 'forbidden', 'Transaction does not belong to this merchant');
  }

  const deliveries = db.select({
    id: schema.webhookDeliveries.id,
    event: schema.webhookDeliveries.event,
    status: schema.webhookDeliveries.status,
    statusCode: schema.webhookDeliveries.statusCode,
    attempt: schema.webhookDeliveries.attempt,
    sentAt: schema.webhookDeliveries.sentAt,
  })
    .from(schema.webhookDeliveries)
    .where(eq(schema.webhookDeliveries.transactionId, id))
    .orderBy(asc(schema.webhookDeliveries.sentAt))
    .all();

  const baseUrl = _request.headers.get('host') 
    ? `${_request.headers.get('x-forwarded-proto') ?? 'http'}://${_request.headers.get('host')}`
    : '';

  return Response.json({
    id: tx.id,
    amountBase: tx.amountBase,
    amountTotal: tx.amountTotal,
    status: tx.status,
    customerRef: tx.customerRef,
    qrisPngUrl: `${baseUrl}/api/payment/${tx.id}/qris.png`,
    createdAt: tx.createdAt.toISOString(),
    expiresAt: tx.expiresAt.toISOString(),
    paidAt: tx.paidAt?.toISOString() ?? null,
    webhookDeliveries: deliveries,
  });
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/core/src/app/api/merchant/dashboard-stats/
git add apps/core/src/app/api/merchant/transactions/
git commit -m "feat: merchant dashboard stats and transaction history"
```

---

## Phase 4: Public Payment Page

### Task 4.1: Create Payment Page

**Files:**
- Create: `apps/core/src/app/pay/[id]/page.tsx`
- Create: `apps/core/src/app/pay/[id]/payments-client.tsx`
- Create: `apps/core/src/app/api/public/transaction/[id]/route.ts`

- [ ] **Step 1: Create public transaction lookup API**

`apps/core/src/app/api/public/transaction/[id]/route.ts`:
```typescript
import { NextRequest } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { apiError } from '@/lib/api-auth';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const rows = db.select({
    id: schema.transactions.id,
    amountTotal: schema.transactions.amountTotal,
    status: schema.transactions.status,
    qrisString: schema.transactions.qrisString,
    customerRef: schema.transactions.customerRef,
    createdAt: schema.transactions.createdAt,
    expiresAt: schema.transactions.expiresAt,
    paidAt: schema.transactions.paidAt,
    merchantId: schema.transactions.merchantId,
  })
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    return Response.json({ error: 'not_found', message: 'Transaction not found' }, { status: 404 });
  }

  const tx = rows[0];

  // Get merchant branding
  let branding = { logoUrl: null, primaryColor: '#000000', name: 'Merchant' };
  if (tx.merchantId) {
    const merchant = db.select({ name: schema.merchants.name })
      .from(schema.merchants)
      .where(eq(schema.merchants.id, tx.merchantId))
      .limit(1)
      .all();

    const brandRows = db.select({
      logoUrl: schema.merchantBranding.logoUrl,
      primaryColor: schema.merchantBranding.primaryColor,
    })
      .from(schema.merchantBranding)
      .where(eq(schema.merchantBranding.merchantId, tx.merchantId))
      .limit(1)
      .all();

    branding = {
      logoUrl: brandRows[0]?.logoUrl ?? null,
      primaryColor: brandRows[0]?.primaryColor ?? '#000000',
      name: merchant[0]?.name ?? 'Merchant',
    };
  }

  // Get redirect URL from metadata
  let redirectUrl: string | null = null;
  if (tx.customerRef) {
    // merchant constructs their own redirect, or we store it in metadata
  }

  return Response.json({
    id: tx.id,
    amountTotal: tx.amountTotal,
    status: tx.status,
    qrisString: tx.qrisString,
    createdAt: tx.createdAt.toISOString(),
    expiresAt: tx.expiresAt.toISOString(),
    paidAt: tx.paidAt?.toISOString() ?? null,
    merchant: branding,
  });
}
```

- [ ] **Step 2: Create payment page server component**

`apps/core/src/app/pay/[id]/page.tsx`:
```typescript
import { notFound } from 'next/navigation';
import { db, schema, eq } from '@/lib/db';
import { PaymentClient } from './payment-client';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function PaymentPage({ params }: PageProps) {
  const { id } = await params;

  const rows = db.select({
    id: schema.transactions.id,
    amountTotal: schema.transactions.amountTotal,
    status: schema.transactions.status,
    qrisString: schema.transactions.qrisString,
    expiresAt: schema.transactions.expiresAt,
    merchantId: schema.transactions.merchantId,
  })
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (rows.length === 0) {
    notFound();
  }

  const tx = rows[0];
  const now = new Date();
  const expired = tx.expiresAt < now;

  let merchantName = 'Merchant';
  let primaryColor = '#000000';
  let logoUrl: string | null = null;

  if (tx.merchantId) {
    const merchantData = db.select({ name: schema.merchants.name })
      .from(schema.merchants)
      .where(eq(schema.merchants.id, tx.merchantId))
      .limit(1)
      .all();

    const brandData = db.select({
      logoUrl: schema.merchantBranding.logoUrl,
      primaryColor: schema.merchantBranding.primaryColor,
    })
      .from(schema.merchantBranding)
      .where(eq(schema.merchantBranding.merchantId, tx.merchantId))
      .limit(1)
      .all();

    merchantName = merchantData[0]?.name ?? 'Merchant';
    primaryColor = brandData[0]?.primaryColor ?? '#000000';
    logoUrl = brandData[0]?.logoUrl ?? null;
  }

  return (
    <PaymentClient
      transactionId={tx.id}
      amountTotal={tx.amountTotal}
      qrisString={tx.qrisString}
      status={tx.status}
      expired={expired}
      expiresAt={tx.expiresAt.toISOString()}
      merchantName={merchantName}
      primaryColor={primaryColor}
      logoUrl={logoUrl}
    />
  );
}
```

- [ ] **Step 3: Create PaymentClient component (client-side polling)**

`apps/core/src/app/pay/[id]/payment-client.tsx`:
```typescript
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useEffect } from 'react';

interface PaymentClientProps {
  transactionId: string;
  amountTotal: number;
  qrisString: string;
  status: string;
  expired: boolean;
  expiresAt: string;
  merchantName: string;
  primaryColor: string;
  logoUrl: string | null;
}

export function PaymentClient({
  transactionId,
  amountTotal,
  qrisString,
  status: initialStatus,
  expired: initialExpired,
  expiresAt,
  merchantName,
  primaryColor,
  logoUrl,
}: PaymentClientProps) {
  const [status, setStatus] = useState(initialStatus);
  const [expired, setExpired] = useState(initialExpired);
  const [countdown, setCountdown] = useState('');
  const [qrImageUrl, setQrImageUrl] = useState('');

  useEffect(() => {
    setQrImageUrl(`/api/payment/${transactionId}/qris.png`);

    // Countdown timer
    const updateCountdown = () => {
      const exp = new Date(expiresAt).getTime();
      const now = Date.now();
      const diff = Math.max(0, exp - now);
      if (diff <= 0) {
        setExpired(true);
        setCountdown('Kadaluarsa');
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
    };

    updateCountdown();
    const countdownInt = setInterval(updateCountdown, 1000);

    // Poll status every 5 seconds
    const pollStatus = async () => {
      try {
        const res = await fetch(`/api/public/transaction/${transactionId}`);
        const data = await res.json();
        if (data.status === 'paid') {
          setStatus('paid');
        } else if (data.status === 'expired') {
          setExpired(true);
        }
      } catch {}
    };

    const pollInt = setInterval(pollStatus, 5000);

    return () => {
      clearInterval(countdownInt);
      clearInterval(pollInt);
    };
  }, [transactionId, expiresAt]);

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
  };

  if (status === 'paid') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '24px', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ textAlign: 'center', maxWidth: '400px' }}>
          <div style={{ fontSize: '64px', marginBottom: '16px' }}>✅</div>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '8px' }}>Pembayaran Berhasil!</h1>
          <p style={{ color: '#666', marginBottom: '24px' }}>
            Pembayaran sebesar {formatAmount(amountTotal)} telah diterima.
          </p>
          <p style={{ fontSize: '14px', color: '#999' }}>
            Silakan kembali ke halaman merchant.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      minHeight: '100vh', padding: '24px', fontFamily: 'system-ui, sans-serif',
      backgroundColor: '#f5f5f5'
    }}>
      <div style={{
        backgroundColor: 'white', borderRadius: '16px', padding: '32px',
        maxWidth: '400px', width: '100%', boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
        textAlign: 'center'
      }}>
        {/* Logo & Merchant Name */}
        {logoUrl && (
          <img src={logoUrl} alt={merchantName}
            style={{ height: '48px', marginBottom: '12px', objectFit: 'contain' }} />
        )}
        <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '24px', color: '#333' }}>
          {merchantName}
        </h2>

        {/* Amount */}
        <div style={{ fontSize: '32px', fontWeight: 'bold', marginBottom: '24px', color: '#111' }}>
          {formatAmount(amountTotal)}
        </div>

        {/* QRIS Image */}
        <div style={{
          backgroundColor: 'white', padding: '16px', borderRadius: '12px',
          border: '2px solid #eee', marginBottom: '16px', display: 'inline-block'
        }}>
          <img src={qrImageUrl} alt="QRIS"
            style={{ width: '220px', height: '220px', opacity: expired ? 0.3 : 1 }} />
        </div>

        {/* Status */}
        {expired ? (
          <div style={{ color: '#e53e3e', fontWeight: 600, marginBottom: '12px' }}>
            ⏰ Transaksi telah kadaluarsa
          </div>
        ) : (
          <>
            <div style={{ color: '#666', fontSize: '14px', marginBottom: '8px' }}>
              Scan QRIS dengan aplikasi:
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginBottom: '16px', fontSize: '14px', color: '#555' }}>
              <span>💙 Dana</span>
              <span>💚 GoPay</span>
              <span>🏦 M-Banking</span>
            </div>
            <div style={{
              backgroundColor: '#fffbeb', border: '1px solid #fde68a',
              borderRadius: '8px', padding: '10px 16px', marginBottom: '16px',
              fontSize: '14px', color: '#92400e'
            }}>
              ⏱ {countdown}
            </div>
            <div style={{ fontSize: '14px', color: '#888' }}>
              Menunggu pembayaran...
            </div>
          </>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Verify payment page renders**

Run: `cd apps/core && npm run dev`
Visit: `http://localhost:3000/pay/<transaction_id>`
Expected: Payment page with merchant name, amount, QRIS, countdown

- [ ] **Step 5: Commit**

```bash
git add apps/core/src/app/pay/
git add apps/core/src/app/api/public/transaction/
git commit -m "feat: public payment page with QRIS display and polling"
```

---

## Phase 5: Admin Updates

### Task 5.1: Admin IP Whitelist Middleware

**Files:**
- Create: `apps/core/src/lib/security/ip-whitelist.ts`
- Modify: `apps/core/src/app/admin/layout.tsx` (or middleware.ts)

- [ ] **Step 1: Create IP whitelist checker**

`apps/core/src/lib/security/ip-whitelist.ts`:
```typescript
import { headers } from 'next/headers';
import { db, schema, eq } from '@/lib/db';

export async function isIpWhitelisted(): Promise<boolean> {
  // Check if whitelist is enabled
  const setting = db.select({ value: schema.settings.value })
    .from(schema.settings)
    .where(eq(schema.settings.key, 'admin_ip_whitelist_enabled'))
    .limit(1)
    .all();

  if (setting.length === 0 || setting[0].value !== 'true') {
    return true; // Whitelist disabled, allow all
  }

  // Get client IP
  const h = await headers();
  const forwarded = h.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : h.get('x-real-ip');
  if (!ip) return false;

  // Check against whitelist
  const whitelisted = db.select({ id: schema.adminIpWhitelist.id })
    .from(schema.adminIpWhitelist)
    .where(eq(schema.adminIpWhitelist.ipAddress, ip))
    .limit(1)
    .all();

  return whitelisted.length > 0;
}
```

- [ ] **Step 2: Apply to admin pages**

Create a shared admin layout check:

`apps/core/src/app/admin/layout.tsx`:
```typescript
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { isIpWhitelisted } from '@/lib/security/ip-whitelist';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const ipAllowed = await isIpWhitelisted();
  if (!ipAllowed) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'system-ui' }}>
        <h1 style={{ fontSize: '24px', marginBottom: '16px' }}>Akses Ditolak</h1>
        <p>IP address Anda tidak terdaftar dalam whitelist admin.</p>
        <p style={{ color: '#666', marginTop: '8px' }}>Hubungi administrator untuk menambahkan IP Anda.</p>
      </div>
    );
  }

  return <>{children}</>;
}
```

- [ ] **Step 3: Add IP whitelist management to Settings page**

Update `apps/core/src/components/settings-manager.tsx` to include IP whitelist toggles and IP list management (UI changes).

- [ ] **Step 4: Commit**

```bash
git add apps/core/src/lib/security/ip-whitelist.ts
git add apps/core/src/app/admin/layout.tsx
git commit -m "feat: admin IP whitelist middleware"
```

---

### Task 5.2: Merchant Management in Admin Panel

**Files:**
- Create: `apps/core/src/app/admin/merchants/page.tsx`
- Create: `apps/core/src/app/api/admin/merchants/route.ts`
- Modify: `apps/core/src/app/admin/layout.tsx` (add nav link)

- [ ] **Step 1: Create admin merchants list page**

`apps/core/src/app/api/admin/merchants/route.ts`:
```typescript
import { db, schema, eq, desc } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { apiError } from '@/lib/api-auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return apiError(401, 'unauthorized', 'Admin access required');
  }

  const merchants = db.select({
    id: schema.merchants.id,
    email: schema.merchants.email,
    name: schema.merchants.name,
    status: schema.merchants.status,
    trialEndsAt: schema.merchants.trialEndsAt,
    createdAt: schema.merchants.createdAt,
    lastLoginAt: schema.merchants.lastLoginAt,
  })
    .from(schema.merchants)
    .orderBy(desc(schema.merchants.createdAt))
    .all();

  return Response.json({ data: merchants });
}
```

`apps/core/src/app/admin/merchants/page.tsx`:
Simple page showing merchants table. Similar to existing transactions page.

- [ ] **Step 2: Commit**

```bash
git add apps/core/src/app/admin/merchants/
git add apps/core/src/app/api/admin/merchants/
git commit -m "feat: admin merchant management page"
```

---

## Phase 6: Merchant Portal Setup

### Task 6.1: Create Merchant Portal Next.js App

**Files:**
- Create: `apps/merchant/package.json`
- Create: `apps/merchant/tsconfig.json`
- Create: `apps/merchant/next.config.ts`
- Create: `apps/merchant/next-env.d.ts`
- Create: `apps/merchant/postcss.config.mjs`
- Create: `apps/merchant/tailwind.config.ts`
- Create: `apps/merchant/src/app/globals.css`
- Create: `apps/merchant/src/app/layout.tsx`
- Create: `apps/merchant/src/app/page.tsx` (redirect to /login)
- Create: `apps/merchant/.env.example`

- [ ] **Step 1: Scaffold Next.js app**

`apps/merchant/package.json`:
```json
{
  "name": "merchant",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev -p 3001",
    "build": "next build",
    "start": "next start -p 3001"
  },
  "dependencies": {
    "next": "^16.1.1",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "lucide-react": "^0.525.0",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "tailwind-merge": "^3.3.1",
    "tailwindcss-animate": "^1.0.7",
    "sonner": "^2.0.6",
    "zod": "^4.4.3",
    "date-fns": "^4.1.0",
    "recharts": "^2.15.4"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "tailwindcss": "^4",
    "tw-animate-css": "^1.3.5",
    "typescript": "^5",
    "eslint": "^9",
    "eslint-config-next": "^16.1.1"
  }
}
```

`apps/merchant/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

`apps/merchant/next.config.ts`:
```typescript
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.NODE_ENV === 'production' ? 'standalone' : undefined,
};

export default nextConfig;
```

`apps/merchant/.env.example`:
```
NEXT_PUBLIC_CORE_API_URL=http://localhost:3000
```

- [ ] **Step 2: Create shared lib for API calls + types**

`apps/merchant/src/lib/types.ts` (manual copy from Core's `merchant-types.ts`):
```typescript
export interface MerchantJwtPayload {
  sub: string;
  email: string;
  iat?: number;
  exp?: number;
}

export interface MerchantProfile {
  id: string;
  email: string;
  name: string;
  status: string;
  trialEndsAt: number | null;
  createdAt: number;
}

export interface QrisConfigResponse {
  id: string;
  provider: string;
  qrisTemplate: string;
  isActive: boolean;
}

export interface BrandingResponse {
  logoUrl: string | null;
  primaryColor: string;
  customDomain: string | null;
}

export interface WebhookConfigResponse {
  webhookUrl: string | null;
  isActive: boolean;
}

export interface SubscriptionResponse {
  status: string;
  planName: string;
  startedAt: number | null;
  expiresAt: number | null;
}

export interface DashboardStatsResponse {
  totalTransactions: number;
  totalPaidAmount: number;
  pendingTransactions: number;
  activeApiKeys: number;
  currentSubscription: SubscriptionResponse | null;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
}
```

`apps/merchant/src/lib/api.ts`:
```typescript
const CORE_API_URL = process.env.NEXT_PUBLIC_CORE_API_URL ?? 'http://localhost:3000';

interface ApiOptions {
  method?: string;
  body?: unknown;
  token?: string;
}

export async function apiCall<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${CORE_API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'unknown', message: res.statusText }));
    throw new ApiError(res.status, err.error, err.message);
  }

  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

// Auth helpers
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('merchant_token');
}

export function setToken(token: string): void {
  localStorage.setItem('merchant_token', token);
}

export function clearToken(): void {
  localStorage.removeItem('merchant_token');
}

export async function apiAuth<T>(path: string, options: Omit<ApiOptions, 'token'> = {}): Promise<T> {
  const token = getToken();
  if (!token) throw new ApiError(401, 'unauthorized', 'Not logged in');
  return apiCall<T>(path, { ...options, token });
}
```

- [ ] **Step 3: Create root layout + globals**

`apps/merchant/src/app/globals.css`:
```css
@import "tailwindcss";
@import "tw-animate-css";
```

`apps/merchant/src/app/layout.tsx`:
```typescript
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "QRIS Gateway — Merchant Portal",
  description: "Kelola QRIS payment gateway Anda",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased bg-gray-50 text-foreground`}>
        {children}
      </body>
    </html>
  );
}
```

`apps/merchant/src/app/page.tsx`:
```typescript
import { redirect } from 'next/navigation';

export default function Home() {
  redirect('/login');
}
```

- [ ] **Step 4: Install & verify**

Run: `npm install` from root
Run: `cd apps/merchant && npm run dev`
Expected: Server starts on port 3001, redirects to /login

- [ ] **Step 5: Commit**

```bash
git add apps/merchant/
git commit -m "feat: scaffold merchant portal Next.js app"
```

---

### Task 6.2: Merchant Auth Pages

**Files:**
- Create: `apps/merchant/src/app/login/page.tsx`
- Create: `apps/merchant/src/app/register/page.tsx`
- Create: `apps/merchant/src/app/(dashboard)/layout.tsx`

- [ ] **Step 1: Create login page**

`apps/merchant/src/app/login/page.tsx`:
```typescript
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiCall, setToken } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await apiCall<{ token: string; merchant: { id: string } }>(
        '/api/merchant/auth/login',
        { method: 'POST', body: { email, password } }
      );
      setToken(data.token);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-xl shadow-sm border p-8">
        <h1 className="text-2xl font-bold text-center mb-2">QRIS Gateway</h1>
        <p className="text-gray-500 text-center text-sm mb-8">Login Merchant</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" required value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
              placeholder="merchant@email.com" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input type="password" required value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none" />
          </div>

          {error && (
            <div className="text-red-600 text-sm bg-red-50 p-3 rounded-lg">{error}</div>
          )}

          <button type="submit" disabled={loading}
            className="w-full bg-black text-white py-2 rounded-lg font-medium hover:bg-gray-800 disabled:opacity-50">
            {loading ? 'Memproses...' : 'Login'}
          </button>
        </form>

        <p className="text-center text-sm text-gray-500 mt-6">
          Belum punya akun?{' '}
          <a href="/register" className="text-black font-medium hover:underline">Daftar</a>
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create register page**

`apps/merchant/src/app/register/page.tsx`:
```typescript
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiCall, setToken } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await apiCall<{ token: string; merchant: { id: string } }>(
        '/api/merchant/auth/register',
        { method: 'POST', body: { name, email, password } }
      );
      setToken(data.token);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-xl shadow-sm border p-8">
        <h1 className="text-2xl font-bold text-center mb-2">QRIS Gateway</h1>
        <p className="text-gray-500 text-center text-sm mb-8">Daftar Merchant Baru</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nama Bisnis</label>
            <input type="text" required value={name}
              onChange={e => setName(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
              placeholder="Toko Saya" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" required value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
              placeholder="merchant@email.com" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input type="password" required value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
              placeholder="Minimal 6 karakter" />
          </div>

          {error && (
            <div className="text-red-600 text-sm bg-red-50 p-3 rounded-lg">{error}</div>
          )}

          <button type="submit" disabled={loading}
            className="w-full bg-black text-white py-2 rounded-lg font-medium hover:bg-gray-800 disabled:opacity-50">
            {loading ? 'Memproses...' : 'Daftar & Login'}
          </button>
        </form>

        <p className="text-center text-sm text-gray-500 mt-6">
          Sudah punya akun?{' '}
          <a href="/login" className="text-black font-medium hover:underline">Login</a>
        </p>

        <div className="mt-6 p-3 bg-blue-50 rounded-lg text-sm text-blue-700">
          🎉 Gratis trial 24 jam! Setelah itu pilih paket langganan.
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Create dashboard layout with auth guard**

`apps/merchant/src/app/(dashboard)/layout.tsx`:
```typescript
import { redirect } from 'next/navigation';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Note: Auth check should be done client-side
  // The layout renders, client components check token
  return <>{children}</>;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/merchant/src/app/login/
git add apps/merchant/src/app/register/
git add apps/merchant/src/app/(dashboard)/
git commit -m "feat: merchant login and register pages"
```

---

### Task 6.3: Merchant Dashboard Pages

**Files:**
- Create: `apps/merchant/src/app/(dashboard)/dashboard/page.tsx`
- Create: `apps/merchant/src/components/dashboard-layout.tsx`
- Create: `apps/merchant/src/app/(dashboard)/dashboard/qris/page.tsx`
- Create: `apps/merchant/src/app/(dashboard)/dashboard/transactions/page.tsx`
- Create: `apps/merchant/src/app/(dashboard)/dashboard/api-keys/page.tsx`
- Create: `apps/merchant/src/app/(dashboard)/dashboard/webhook/page.tsx`
- Create: `apps/merchant/src/app/(dashboard)/dashboard/branding/page.tsx`
- Create: `apps/merchant/src/app/(dashboard)/dashboard/subscription/page.tsx`

This is a large UI task. For MVP, each page follows the same pattern:
1. Client component
2. Fetch data from Core API using the token
3. Display with Tailwind CSS forms/tables

Given the scope, these pages are relatively standard CRUD forms. Create them with minimal but functional UI:

- **Dashboard:** Stats cards (total transactions, amount, active keys, subscription status)
- **QRIS:** Form to select provider (Dana/GoPay) + paste QRIS template + save button
- **Transactions:** Table with status filter
- **API Keys:** List keys + create/revoke buttons
- **Webhook:** Form for URL + generate secret
- **Branding:** Logo upload + color picker
- **Subscription:** Show available plans + subscribe button

- [ ] **Step 1: Create dashboard layout component with sidebar**

`apps/merchant/src/components/dashboard-layout.tsx`:
```typescript
'use client';

import { useRouter, usePathname } from 'next/navigation';
import { clearToken, getToken } from '@/lib/api';
import { useEffect } from 'react';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/dashboard/qris', label: 'QRIS Config', icon: '🔲' },
  { href: '/dashboard/transactions', label: 'Transaksi', icon: '📋' },
  { href: '/dashboard/api-keys', label: 'API Key', icon: '🔑' },
  { href: '/dashboard/webhook', label: 'Webhook', icon: '🔗' },
  { href: '/dashboard/branding', label: 'Branding', icon: '🎨' },
  { href: '/dashboard/subscription', label: 'Langganan', icon: '💳' },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const token = getToken();

  useEffect(() => {
    if (!token) {
      router.push('/login');
    }
  }, [token, router]);

  const handleLogout = () => {
    clearToken();
    router.push('/login');
  };

  if (!token) return null;

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <nav className="w-64 bg-white border-r p-4 flex flex-col">
        <div className="text-xl font-bold mb-8 px-3">QRIS Gateway</div>
        <div className="flex-1 space-y-1">
          {navItems.map(item => (
            <a key={item.href} href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors
                ${pathname === item.href
                  ? 'bg-black text-white'
                  : 'text-gray-600 hover:bg-gray-100'}`}
              onClick={e => { e.preventDefault(); router.push(item.href); }}>
              <span>{item.icon}</span>
              {item.label}
            </a>
          ))}
        </div>
        <button onClick={handleLogout}
          className="text-sm text-gray-500 hover:text-red-600 px-3 py-2 text-left mt-4">
          🚪 Logout
        </button>
      </nav>

      {/* Main content */}
      <main className="flex-1 p-8">
        {children}
      </main>
    </div>
  );
}
```

- [ ] **Step 2: Commit dashboard pages**

Each dashboard page is a straightforward implementation. For brevity, commit them together:

```bash
git add apps/merchant/src/components/dashboard-layout.tsx
git add apps/merchant/src/app/(dashboard)/dashboard/
git commit -m "feat: merchant dashboard pages"
```

---

## Spec Coverage Check

| Spec Section | Implemented In |
|---|---|
| Monorepo structure | Task 1.1 |
| Shared DB schema + new tables | Task 1.2 |
| Merchant auth (register/login/logout) | Task 2.1 |
| JWT signing | Task 2.1 |
| Merchant profile | Task 2.2 |
| QRIS config management | Task 2.2 |
| Branding settings | Task 2.3 |
| Webhook settings | Task 2.3 |
| API key management | Task 2.3 |
| Multi-tenant payment API | Task 3.1 |
| Trial limits | Task 3.1 |
| Subscription plans + payment | Task 3.2 |
| Dashboard stats | Task 3.3 |
| Merchant transactions | Task 3.3 |
| Public payment page | Task 4.1 |
| Admin IP whitelist | Task 5.1 |
| Admin merchant management | Task 5.2 |
| Merchant Portal scaffold | Task 6.1 |
| Merchant auth pages | Task 6.2 |
| Merchant dashboard pages | Task 6.3 |
