# QRIS Gateway

Self-hosted QRIS payment gateway untuk bisnis Indonesia. Satu endpoint API untuk menerima pembayaran QRIS dari semua e-wallet (DANA, GoPay, OVO, ShopeePay, dll).

## Arsitektur

```
qr is gateway/
├── apps/
│   ├── core/          # API + Admin panel (Next.js)
│   └── merchant/      # Merchant portal (Next.js)
├── docs/              # Dokumentasi
└── package.json       # Turborepo monorepo
```

## Quick Start

```bash
# Install dependencies
npm install

# Setup database
npm run -w apps/core db:migrate
npm run -w apps/core db:seed

# Start development
npm run dev
```

- **Core API**: http://localhost:3000
- **Merchant Portal**: http://localhost:3001
- **Admin Panel**: http://localhost:3000/login

## Integration Flow

1. **Buat API Key** dari dashboard merchant
2. **Call** `POST /api/payment` dengan `X-API-Key` header
3. **Redirect** customer ke `paymentPageUrl`
4. **Webhook** notifikasi saat pembayaran berhasil

Dokumentasi lengkap: `/docs` (merchant portal) atau `docs/API.md`

## Fitur

- ✅ Self-hosted — full kontrol data
- ✅ Statis QRIS → Dinamis QRIS (TLV parser robust)
- ✅ GoPay mutation polling untuk verifikasi pembayaran
- ✅ Webhook + SSE real-time notifications
- ✅ Merchant dashboard: QRIS config, branding, webhook, API keys
- ✅ Admin panel: merchants, transactions, audit logs, settings
- ✅ Trial system + subscription plans
- ✅ Rate limiting, IP whitelist, CSRF protection

## Teknologi

- **Framework**: Next.js (App Router)
- **Database**: SQLite (dev) / PostgreSQL (prod)
- **ORM**: Drizzle
- **Auth**: Scrypt + JWT
- **Monorepo**: Turborepo
