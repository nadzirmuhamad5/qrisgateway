# Deployment Guide — QRIS Gateway

## Option 1: Vercel (Recommended)

### Step 1: Prepare Repository

```bash
# Extract zip
unzip qris-gateway.zip -d qris-gateway
cd qris-gateway

# Init git
git init
git add .
git commit -m "init: QRIS Gateway"
git branch -M main

# Push to GitHub
git remote add origin https://github.com/USERNAME/qris-gateway.git
git push -u origin main
```

### Step 2: Create Supabase Postgres

1. Go to https://supabase.com → **New Project**
2. Set name, password, region
3. Wait for provisioning (~2 minutes)
4. Go to **Settings → Database → Connection string**
5. Copy: `postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres`

### Step 3: Switch Drizzle to Postgres

**Edit `db/schema.ts`:**
```typescript
// Replace these imports:
import { pgTable, text, integer, bytea, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// Replace all sqliteTable → pgTable
// Replace all blob → bytea
// Example:
export const adminUsers = pgTable('admin_users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  // ... (same as before, but bytea instead of blob for binary fields)
});
```

**Edit `db/index.ts`:**
```typescript
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const db = drizzle(pool, { schema });
export type Database = ReturnType<typeof drizzle<typeof schema>>;
```

**Install driver:**
```bash
bun add pg @types/pg
bun remove better-sqlite3 @types/better-sqlite3
```

**Edit `drizzle.config.js`:**
```javascript
module.exports = {
  schema: './db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',  // Changed from sqlite
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
};
```

### Step 4: Import to Vercel

1. Go to https://vercel.com/new
2. **Import** your GitHub repo
3. Framework Preset: **Next.js** (auto-detected)
4. Build Command: `next build` (default)
5. Output Directory: `.next` (default)
6. Click **Deploy**

### Step 5: Set Environment Variables

In Vercel dashboard → Project → **Settings → Environment Variables**:

| Variable | Value | How to generate |
|----------|-------|-----------------|
| `DATABASE_URL` | Supabase connection string | From Supabase dashboard |
| `GOPAY_ENCRYPTION_KEY` | base64 32-byte | `openssl rand -base64 32` |
| `ADMIN_SESSION_SECRET` | base64 32-byte | `openssl rand -base64 32` |
| `WEBHOOK_SECRET` | hex 32-byte | `openssl rand -hex 32` |
| `CRON_SECRET` | hex 16-byte | `openssl rand -hex 16` |
| `QRIS_STATIC_TEMPLATE` | QRIS string | From GoPay Merchant dashboard |
| `GOPAY_BASE_URL` | `https://api.merchant.gobiz.go.id` | (optional, default) |

**Important:** Set all as "Production" environment.

### Step 6: Redeploy

After setting env vars, trigger redeploy:
- Vercel dashboard → Deployments → **Redeploy**

### Step 7: Run Migration on Supabase

```bash
# Set DATABASE_URL to Supabase
export DATABASE_URL="postgresql://postgres:[PASS]@db.[PROJECT].supabase.co:5432/postgres"

# Push schema to Supabase
bun run drizzle-kit push
# OR: npx drizzle-kit push
```

Verify in Supabase dashboard → **Table Editor** — should see 9 tables.

### Step 8: Seed Admin User

```bash
export DATABASE_URL="postgresql://..."
export ADMIN_USERNAME="admin"
export ADMIN_PASSWORD="YourStrongPass123!"

node scripts/seed-admin.cjs
```

**Save the API key** from output (format: `ak_xxx`).

### Step 9: Verify Deployment

```bash
# Health check
curl https://your-app.vercel.app/api/health

# Should return:
# {"status":"ok","db":"ok","secrets_validated":true,...}

# Test login
curl -X POST https://your-app.vercel.app/api/admin/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"YourStrongPass123!"}'
```

### Step 10: Configure Cron Job

`vercel.json` already configures cron. Verify in Vercel dashboard:
- Project → **Settings → Cron Jobs**
- Should see: `* * * * *` → `/api/cron/poll`

**Note:** Vercel Hobby (free) = 1 cron job per day. For per-minute cron, upgrade to **Pro** ($20/month) or use [Upstash QStash](https://upstash.com/qstash).

---

## Option 2: VPS (DigitalOcean / Hetzner / AWS EC2)

### Prerequisites

- Ubuntu 22.04+ VPS
- Node.js 20+, Bun, PM2, Nginx

### Step 1: Clone & Install

```bash
# SSH to VPS
ssh root@your-vps

# Clone repo
git clone https://github.com/USERNAME/qris-gateway.git
cd qris-gateway

# Install
bun install
```

### Step 2: Setup Environment

```bash
cp .env.example .env
nano .env
# Set all required vars (see above)

# Migrate + seed
node scripts/migrate.cjs
node scripts/seed-admin.cjs
```

### Step 3: Build

```bash
bun run build
```

### Step 4: PM2

```bash
npm install -g pm2

# Create ecosystem.config.js
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [{
    name: 'qris-gateway',
    script: 'node_modules/.bin/next',
    args: 'start -p 3000',
    env: {
      NODE_ENV: 'production',
    },
    max_memory_restart: '500M',
  }],
};
EOF

pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### Step 5: Nginx Reverse Proxy

```bash
apt install nginx

cat > /etc/nginx/sites-available/qris << 'EOF'
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # SSE support
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 86400s;
    }
}
EOF

ln -s /etc/nginx/sites-available/qris /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

### Step 6: SSL (Let's Encrypt)

```bash
apt install certbot python3-certbot-nginx
certbot --nginx -d your-domain.com
```

### Step 7: Cron Job (Alternative to Vercel Cron)

```bash
crontab -e
# Add:
* * * * * curl -X POST https://your-domain.com/api/cron/poll \
  -H "Authorization: Bearer $CRON_SECRET" > /dev/null 2>&1
```

---

## Option 3: Docker

### Dockerfile

```dockerfile
FROM oven/bun:1.1 AS base
WORKDIR /app

# Install dependencies
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Copy source
COPY . .

# Build
RUN bun run build

# Expose port
EXPOSE 3000

# Start
CMD ["bun", "run", "start"]
```

### docker-compose.yml

```yaml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=file:./db/qris.db
      - GOPAY_ENCRYPTION_KEY=${GOPAY_ENCRYPTION_KEY}
      - ADMIN_SESSION_SECRET=${ADMIN_SESSION_SECRET}
      - WEBHOOK_SECRET=${WEBHOOK_SECRET}
      - CRON_SECRET=${CRON_SECRET}
      - QRIS_STATIC_TEMPLATE=${QRIS_STATIC_TEMPLATE}
    volumes:
      - ./db:/app/db
    restart: unless-stopped

  cron:
    build: .
    command: |
      sh -c 'while true; do
        curl -X POST http://app:3000/api/cron/poll \
          -H "Authorization: Bearer $$CRON_SECRET";
        sleep 60;
      done'
    environment:
      - CRON_SECRET=${CRON_SECRET}
    depends_on:
      - app
    restart: unless-stopped
```

### Build & Run

```bash
# Build
docker-compose build

# Start
docker-compose up -d

# Logs
docker-compose logs -f

# Stop
docker-compose down
```

---

## Post-Deployment Checklist

- [ ] Health check returns `secrets_validated: true`
- [ ] Login works with seeded admin
- [ ] Create test transaction via API
- [ ] QRIS PNG downloads correctly
- [ ] Webhook URL configured in Settings
- [ ] Test webhook delivery (use https://webhook.site)
- [ ] Cron job running (check Vercel dashboard or `pm2 logs`)
- [ ] Audit logs appearing after login
- [ ] CSV/Excel export works
- [ ] SSE indicator shows "Live" on dashboard
- [ ] Change admin password from default
- [ ] Set up monitoring (Vercel Analytics / Uptime Robot)

---

## Rollback

### Vercel
1. Go to Deployments
2. Find last stable deployment
3. Click "..." → **Instant Rollback**

### VPS (PM2)
```bash
git checkout <previous-commit>
bun install
bun run build
pm2 reload qris-gateway
```

### Database Rollback
```bash
# If migration broke something, restore from backup
sqlite3 db/qris.db ".restore backup.db"
# OR for Postgres:
psql $DATABASE_URL < backup.sql
```

---

## Monitoring

### Health Check
```bash
# Simple
curl https://your-app.vercel.app/api/health

# Uptime monitoring (Uptime Robot)
# - Monitor: https://your-app.vercel.app/api/health
# - Expected: HTTP 200 with "status":"ok"
```

### Logs
- **Vercel:** Dashboard → Project → Logs
- **VPS:** `pm2 logs qris-gateway`
- **Docker:** `docker-compose logs -f`

### Metrics
- `/api/health` returns `pending_count` and `uptime_seconds`
- Set up Prometheus/Grafana for advanced metrics (optional)

---

## Backup

### SQLite (dev)
```bash
# Backup
cp db/qris.db db/backup-$(date +%Y%m%d).db

# Restore
cp db/backup-20260702.db db/qris.db
```

### Postgres (prod)
```bash
# Backup
pg_dump $DATABASE_URL > backup-$(date +%Y%m%d).sql

# Restore
psql $DATABASE_URL < backup-20260702.sql

# Cron (daily backup)
echo "0 3 * * * pg_dump $DATABASE_URL > /backups/backup-$(date +\%Y\%m\%d).sql" | crontab -
```
