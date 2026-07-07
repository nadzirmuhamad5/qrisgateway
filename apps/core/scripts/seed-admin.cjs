/**
 * Seed admin user + initial API key + sample transactions.
 * Inline schema (no TS import).
 * Run: node scripts/seed-admin.cjs
 */

const { drizzle } = require('drizzle-orm/better-sqlite3');
const Database = require('better-sqlite3');
const { sqliteTable, text, integer, blob } = require('drizzle-orm/sqlite-core');
const { sql } = require('drizzle-orm');
const { scryptSync, randomBytes, createHash } = require('crypto');
const { existsSync, mkdirSync, readFileSync } = require('fs');
const { dirname, resolve } = require('path');
const { eq, isNull } = require('drizzle-orm');

// Load .env file (simple parser)
try {
  const envPath = resolve(process.cwd(), '.env');
  const content = readFileSync(envPath, 'utf-8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
} catch {
  // .env not present
}

// Schema inline (mirror of db/schema.ts)
const adminUsers = sqliteTable('admin_users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  salt: text('salt').notNull(),
  scryptN: integer('scrypt_n').notNull().default(131072),
  scryptR: integer('scrypt_r').notNull().default(8),
  scryptP: integer('scrypt_p').notNull().default(1),
  scryptDklen: integer('scrypt_dklen').notNull().default(64),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: integer('locked_until', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

const apiKeys = sqliteTable('api_keys', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  keyPrefix: text('key_prefix').notNull(),
  scopes: text('scopes').notNull().default('payment'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  revokedAt: integer('revoked_at', { mode: 'timestamp' }),
  lastUsedAt: integer('last_used_at', { mode: 'timestamp' }),
  createdBy: text('created_by').notNull(),
});

const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  valueType: text('value_type').notNull().default('string'),
  description: text('description'),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedBy: text('updated_by'),
});

const transactions = sqliteTable('transactions', {
  id: text('id').primaryKey(),
  apiKeyId: text('api_key_id').notNull(),
  amountBase: integer('amount_base').notNull(),
  uniqueCode: integer('unique_code'),
  amountTotal: integer('amount_total').notNull(),
  mode: text('mode').notNull(),
  qrisString: text('qris_string').notNull(),
  status: text('status').notNull().default('pending'),
  customerRef: text('customer_ref'),
  metadataJson: text('metadata_json'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  paidAt: integer('paid_at', { mode: 'timestamp' }),
  expiredAt: integer('expired_at', { mode: 'timestamp' }),
  matchedMutationId: text('matched_mutation_id'),
  matchedAmount: integer('matched_amount'),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

const schema = { adminUsers, apiKeys, settings, transactions };

const dbPath = './db/qris.db';
if (!existsSync(dirname(dbPath))) mkdirSync(dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 5000');

const db = drizzle(sqlite, { schema });

function main() {
  console.log('Seeding...\n');

  const username = process.env.ADMIN_USERNAME ?? 'admin';
  const password = process.env.ADMIN_PASSWORD ?? 'Preview123!';

  const existing = db.select().from(adminUsers).where(eq(adminUsers.username, username)).all();
  if (existing.length > 0) {
    console.log(`✓ Admin "${username}" already exists (skipping)`);
  } else {
    const salt = randomBytes(32);
    const N = 131072, r = 8, p = 1, dklen = 64;
    const hash = scryptSync(password, salt, dklen, { N, r, p, maxmem: 128 * N * r * 2 });

    const adminId = 'admin-' + randomBytes(8).toString('hex');
    db.insert(adminUsers).values({
      id: adminId,
      username,
      passwordHash: hash.toString('hex'),
      salt: salt.toString('hex'),
      scryptN: N, scryptR: r, scryptP: p, scryptDklen: dklen,
    }).run();
    console.log(`✓ Admin "${username}" created (id: ${adminId})`);
    console.log(`  Password: ${password}`);
  }

  const apiKeyRaw = 'ak_' + randomBytes(16).toString('hex');
  const apiKeyHash = createHash('sha256').update(apiKeyRaw).digest('hex');
  const apiKeyPrefix = apiKeyRaw.slice(0, 8);

  const adminRows = db.select().from(adminUsers).where(eq(adminUsers.username, username)).all();
  const admin = adminRows[0];
  if (!admin) throw new Error('Admin not found');

  const existingKeys = db.select().from(apiKeys).where(isNull(apiKeys.revokedAt)).limit(1).all();
  let finalApiKey = apiKeyRaw;
  if (existingKeys.length > 0) {
    console.log(`✓ API key already exists (skipping): ${existingKeys[0].keyPrefix}...`);
    finalApiKey = '(use existing)';
  } else {
    const keyId = 'key-' + randomBytes(8).toString('hex');
    db.insert(apiKeys).values({
      id: keyId,
      label: 'Initial Key',
      keyHash: apiKeyHash,
      keyPrefix: apiKeyPrefix,
      scopes: 'payment',
      createdBy: admin.id,
    }).run();
    console.log(`\n✓ API key created (id: ${keyId})`);
    console.log(`  Prefix: ${apiKeyPrefix}...`);
    console.log(`  FULL KEY: ${apiKeyRaw}\n`);
  }

  const settingsList = [
    { key: 'poll_interval_ms', value: '60000', valueType: 'integer', description: 'Poller interval in ms' },
    { key: 'webhook_url', value: '', valueType: 'string', description: 'Webhook URL' },
    { key: 'webhook_secret', value: process.env.WEBHOOK_SECRET ?? randomBytes(32).toString('hex'), valueType: 'string', description: 'Webhook HMAC secret' },
    { key: 'webhook_max_attempts', value: '5', valueType: 'integer', description: 'Max webhook attempts' },
    { key: 'static_qris', value: process.env.QRIS_STATIC_TEMPLATE ?? '', valueType: 'string', description: 'Static QRIS template' },
    { key: 'amount_tolerance', value: '0', valueType: 'integer', description: 'Amount tolerance' },
    { key: 'timezone', value: 'Asia/Jakarta', valueType: 'string', description: 'Display timezone' },
    { key: 'default_expires_sec', value: '900', valueType: 'integer', description: 'Default expiry seconds' },
    { key: 'sse_heartbeat_sec', value: '15', valueType: 'integer', description: 'SSE heartbeat' },
    { key: 'rate_limit_per_min', value: '1000', valueType: 'integer', description: 'Rate limit per min' },
  ];

  for (const s of settingsList) {
    const existing = db.select().from(settings).where(eq(settings.key, s.key)).all();
    if (existing.length === 0) {
      db.insert(settings).values(s).run();
    } else {
      db.update(settings).set({ description: s.description, valueType: s.valueType }).where(eq(settings.key, s.key)).run();
    }
  }
  console.log(`✓ ${settingsList.length} settings seeded`);

  const staticQris = process.env.QRIS_STATIC_TEMPLATE ?? settingsList.find((s) => s.key === 'static_qris').value;
  if (!staticQris) {
    console.log('⚠️  QRIS_STATIC_TEMPLATE not set, skipping sample transactions');
  } else {
    const apiKeyRows = db.select().from(apiKeys).where(isNull(apiKeys.revokedAt)).limit(1).all();
    if (apiKeyRows.length > 0) {
      const apiKey = apiKeyRows[0];
      const txCount = db.select().from(transactions).all().length;
      if (txCount === 0) {
        const samples = [
          { amountBase: 50000, uniqueCode: 0, amountTotal: 50000, customerRef: 'DEMO-001' },
          { amountBase: 100000, uniqueCode: null, amountTotal: 100000, customerRef: 'DEMO-002' },
          { amountBase: 75000, uniqueCode: 1, amountTotal: 75001, customerRef: 'DEMO-003' },
        ];

        for (const s of samples) {
          const id = '01' + randomBytes(12).toString('hex').toUpperCase();
          const qrisString = `00020101021226670016ID.CO.QRIS.WWW01189360092800123456780215ID10234567890110303UMI55303360540${s.amountTotal.toString().padStart(6, '0')}5802ID5911MockMerchant6007Jakarta610512340630${randomBytes(2).toString('hex').toUpperCase()}`;

          db.insert(transactions).values({
            id,
            apiKeyId: apiKey.id,
            amountBase: s.amountBase,
            uniqueCode: s.uniqueCode,
            amountTotal: s.amountTotal,
            mode: s.uniqueCode !== null ? 'server' : 'client',
            qrisString,
            customerRef: s.customerRef,
            metadataJson: JSON.stringify({ product: 'Demo Product' }),
            expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          }).run();
          console.log(`✓ Sample tx created: ${s.customerRef} (Rp ${s.amountTotal.toLocaleString('id-ID')})`);
        }
      } else {
        console.log(`✓ ${txCount} existing transactions (skipping sample seed)`);
      }
    }
  }

  console.log('\n=== Login credentials ===');
  console.log(`  URL: http://localhost:3000/login`);
  console.log(`  Username: ${username}`);
  console.log(`  Password: ${password}`);
  console.log(`  API key: ${finalApiKey}`);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
} finally {
  sqlite.close();
}
