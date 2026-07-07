/**
 * Run migrations — create all tables if not exist.
 * Run: node scripts/migrate.cjs
 */

const Database = require('better-sqlite3');
const { existsSync, mkdirSync } = require('fs');
const { dirname } = require('path');

const dbPath = process.env.DB_PATH ? process.env.DB_PATH.replace(/^file:/, '') : './db/qris.db';
const dir = dirname(dbPath);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 5000');

// Helper: add column if not exists
function addColumnIfMissing(table, column, definition) {
  try {
    const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.find(c => c.name === column)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
      console.log(`  + Added column ${table}.${column}`);
    }
  } catch (e) {
    // Table might not exist yet
  }
}

// Phase 1: Create new tables (handles fresh DBs)
sqlite.exec(`
CREATE TABLE IF NOT EXISTS merchants (
  id text PRIMARY KEY NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  salt text NOT NULL,
  scrypt_n integer NOT NULL DEFAULT 131072,
  scrypt_r integer NOT NULL DEFAULT 8,
  scrypt_p integer NOT NULL DEFAULT 1,
  scrypt_dklen integer NOT NULL DEFAULT 64,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'trial',
  trial_ends_at integer,
  email_verified_at integer,
  last_login_at integer,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until integer,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_merchants_email ON merchants (email);

CREATE TABLE IF NOT EXISTS merchant_sessions (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  token_hash text NOT NULL,
  ip_address text,
  user_agent text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  expires_at integer NOT NULL,
  last_activity_at integer NOT NULL DEFAULT (unixepoch()),
  revoked_at integer,
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);
CREATE INDEX IF NOT EXISTS idx_merchant_sessions_merchant ON merchant_sessions (merchant_id);

CREATE TABLE IF NOT EXISTS merchant_qris_configs (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  provider text NOT NULL,
  encrypted_creds text,
  qris_template text NOT NULL,
  is_active integer NOT NULL DEFAULT 1,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_qris_configs_merchant ON merchant_qris_configs (merchant_id);

CREATE TABLE IF NOT EXISTS merchant_branding (
  merchant_id text PRIMARY KEY NOT NULL,
  logo_url text,
  primary_color text NOT NULL DEFAULT '#000000',
  custom_domain text,
  custom_domain_verified_at integer,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS merchant_webhook_configs (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  webhook_url text,
  webhook_secret text,
  is_active integer NOT NULL DEFAULT 1,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_configs_merchant ON merchant_webhook_configs (merchant_id);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id text PRIMARY KEY NOT NULL,
  name text NOT NULL,
  price integer NOT NULL,
  duration_days integer,
  is_active integer NOT NULL DEFAULT 1,
  created_at integer NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS merchant_subscriptions (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  plan_id text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  started_at integer NOT NULL DEFAULT (unixepoch()),
  expires_at integer,
  paid_at integer,
  payment_transaction_id text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade,
  FOREIGN KEY (plan_id) REFERENCES subscription_plans(id),
  FOREIGN KEY (payment_transaction_id) REFERENCES transactions(id)
);
CREATE INDEX IF NOT EXISTS idx_merchant_subs_merchant ON merchant_subscriptions (merchant_id);
CREATE INDEX IF NOT EXISTS idx_merchant_subs_status ON merchant_subscriptions (status);

CREATE TABLE IF NOT EXISTS admin_ip_whitelist (
  id text PRIMARY KEY NOT NULL,
  ip_address text NOT NULL,
  label text,
  created_by text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (created_by) REFERENCES admin_users(id)
);
CREATE INDEX IF NOT EXISTS idx_ip_whitelist_ip ON admin_ip_whitelist (ip_address);
`);

// Phase 2: Add new columns to existing tables (migrates existing DBs)
addColumnIfMissing('api_keys', 'merchant_id', 'merchant_id text REFERENCES merchants(id)');
addColumnIfMissing('transactions', 'merchant_id', 'merchant_id text REFERENCES merchants(id)');
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_merchant ON transactions (merchant_id, created_at);`);

// Phase 3: Original tables (unchanged)
sqlite.exec(`
CREATE TABLE IF NOT EXISTS admin_users (
  id text PRIMARY KEY NOT NULL,
  username text NOT NULL,
  password_hash text NOT NULL,
  salt text NOT NULL,
  scrypt_n integer NOT NULL DEFAULT 131072,
  scrypt_r integer NOT NULL DEFAULT 8,
  scrypt_p integer NOT NULL DEFAULT 1,
  scrypt_dklen integer NOT NULL DEFAULT 64,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until integer,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  last_login_at integer,
  updated_at integer NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_users_username ON admin_users (username);

CREATE TABLE IF NOT EXISTS api_keys (
  id text PRIMARY KEY NOT NULL,
  label text NOT NULL,
  merchant_id text,
  key_hash text NOT NULL,
  key_prefix text NOT NULL,
  scopes text NOT NULL DEFAULT 'payment',
  created_at integer NOT NULL DEFAULT (unixepoch()),
  revoked_at integer,
  last_used_at integer,
  created_by text NOT NULL,
  FOREIGN KEY (created_by) REFERENCES admin_users(id) ON DELETE restrict
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_api_keys_key_hash ON api_keys (key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys (key_hash, revoked_at);

CREATE TABLE IF NOT EXISTS gopay_tokens (
  id text PRIMARY KEY NOT NULL,
  token_type text NOT NULL,
  ciphertext blob NOT NULL,
  iv blob NOT NULL,
  tag blob NOT NULL,
  expires_at integer,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_gopay_tokens_token_type ON gopay_tokens (token_type);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY NOT NULL,
  value text NOT NULL,
  value_type text NOT NULL DEFAULT 'string',
  description text,
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  updated_by text,
  FOREIGN KEY (updated_by) REFERENCES admin_users(id) ON DELETE set null
);

CREATE TABLE IF NOT EXISTS transactions (
  id text PRIMARY KEY NOT NULL,
  api_key_id text NOT NULL,
  amount_base integer NOT NULL,
  unique_code integer,
  amount_total integer NOT NULL,
  mode text NOT NULL,
  qris_string text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  customer_ref text,
  metadata_json text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  expires_at integer NOT NULL,
  paid_at integer,
  expired_at integer,
  matched_mutation_id text,
  matched_amount integer,
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  merchant_id text,
  FOREIGN KEY (api_key_id) REFERENCES api_keys(id) ON DELETE restrict,
  FOREIGN KEY (merchant_id) REFERENCES merchants(id)
);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions (status);
CREATE INDEX IF NOT EXISTS idx_transactions_status_expires ON transactions (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_transactions_api_key ON transactions (api_key_id, created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_merchant ON transactions (merchant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_customer_ref ON transactions (customer_ref);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id text PRIMARY KEY NOT NULL,
  transaction_id text NOT NULL,
  event text NOT NULL,
  url text NOT NULL,
  attempt integer NOT NULL,
  is_manual integer NOT NULL DEFAULT 0,
  payload text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  status_code integer,
  response_body text,
  sent_at integer,
  next_retry_at integer,
  delivered_at integer,
  triggered_by text,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE cascade,
  FOREIGN KEY (triggered_by) REFERENCES admin_users(id) ON DELETE set null
);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_transaction ON webhook_deliveries (transaction_id, sent_at);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status_retry ON webhook_deliveries (status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_event ON webhook_deliveries (event);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY NOT NULL,
  admin_user_id text NOT NULL,
  ip_address text,
  user_agent text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  expires_at integer NOT NULL,
  last_activity_at integer NOT NULL DEFAULT (unixepoch()),
  revoked_at integer,
  rotated_from text,
  FOREIGN KEY (admin_user_id) REFERENCES admin_users(id) ON DELETE cascade
);
CREATE INDEX IF NOT EXISTS idx_sessions_admin ON sessions (admin_user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id text PRIMARY KEY NOT NULL,
  admin_user_id text,
  action text NOT NULL,
  target_type text,
  target_id text,
  details_json text,
  ip_address text,
  user_agent text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (admin_user_id) REFERENCES admin_users(id) ON DELETE set null
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_admin ON audit_logs (admin_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON audit_logs (target_type, target_id);

CREATE TABLE IF NOT EXISTS merchants (
  id text PRIMARY KEY NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  salt text NOT NULL,
  scrypt_n integer NOT NULL DEFAULT 131072,
  scrypt_r integer NOT NULL DEFAULT 8,
  scrypt_p integer NOT NULL DEFAULT 1,
  scrypt_dklen integer NOT NULL DEFAULT 64,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'trial',
  trial_ends_at integer,
  email_verified_at integer,
  last_login_at integer,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until integer,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_merchants_email ON merchants (email);

CREATE TABLE IF NOT EXISTS merchant_sessions (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  token_hash text NOT NULL,
  ip_address text,
  user_agent text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  expires_at integer NOT NULL,
  last_activity_at integer NOT NULL DEFAULT (unixepoch()),
  revoked_at integer,
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);
CREATE INDEX IF NOT EXISTS idx_merchant_sessions_merchant ON merchant_sessions (merchant_id);

CREATE TABLE IF NOT EXISTS merchant_qris_configs (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  provider text NOT NULL,
  encrypted_creds text,
  qris_template text NOT NULL,
  is_active integer NOT NULL DEFAULT 1,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_qris_configs_merchant ON merchant_qris_configs (merchant_id);

CREATE TABLE IF NOT EXISTS merchant_branding (
  merchant_id text PRIMARY KEY NOT NULL,
  logo_url text,
  primary_color text NOT NULL DEFAULT '#000000',
  custom_domain text,
  custom_domain_verified_at integer,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS merchant_webhook_configs (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  webhook_url text,
  webhook_secret text,
  is_active integer NOT NULL DEFAULT 1,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_configs_merchant ON merchant_webhook_configs (merchant_id);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id text PRIMARY KEY NOT NULL,
  name text NOT NULL,
  price integer NOT NULL,
  duration_days integer,
  is_active integer NOT NULL DEFAULT 1,
  created_at integer NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS merchant_subscriptions (
  id text PRIMARY KEY NOT NULL,
  merchant_id text NOT NULL,
  plan_id text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  started_at integer NOT NULL DEFAULT (unixepoch()),
  expires_at integer,
  paid_at integer,
  payment_transaction_id text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  updated_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE cascade,
  FOREIGN KEY (plan_id) REFERENCES subscription_plans(id),
  FOREIGN KEY (payment_transaction_id) REFERENCES transactions(id)
);
CREATE INDEX IF NOT EXISTS idx_merchant_subs_merchant ON merchant_subscriptions (merchant_id);
CREATE INDEX IF NOT EXISTS idx_merchant_subs_status ON merchant_subscriptions (status);

CREATE TABLE IF NOT EXISTS admin_ip_whitelist (
  id text PRIMARY KEY NOT NULL,
  ip_address text NOT NULL,
  label text,
  created_by text,
  created_at integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (created_by) REFERENCES admin_users(id)
);
CREATE INDEX IF NOT EXISTS idx_ip_whitelist_ip ON admin_ip_whitelist (ip_address);

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  key text PRIMARY KEY NOT NULL,
  tokens integer NOT NULL,
  last_refill integer NOT NULL DEFAULT (unixepoch())
);
`);

console.log('✓ Schema applied successfully');

const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
console.log(`✓ ${tables.length} tables:`);
for (const t of tables) {
  console.log(`  - ${t.name}`);
}

sqlite.close();
