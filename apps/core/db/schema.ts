/**
 * Drizzle ORM schema — SQLite (dev) / PostgreSQL (prod via Supabase)
 */

import { sqliteTable, text, integer, blob, uniqueIndex, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// ---------------------------------------------------------------------------
// Admin Users
// ---------------------------------------------------------------------------
export const adminUsers = sqliteTable(
  'admin_users',
  {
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
  },
  (t) => ({
    usernameIdx: uniqueIndex('idx_admin_users_username').on(t.username),
  }),
);

// ---------------------------------------------------------------------------
// API Keys
// ---------------------------------------------------------------------------
export const apiKeys = sqliteTable(
  'api_keys',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    merchantId: text('merchant_id').references(() => merchants.id),
    keyHash: text('key_hash').notNull().unique(),
    keyPrefix: text('key_prefix').notNull(),
    scopes: text('scopes').notNull().default('payment'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    revokedAt: integer('revoked_at', { mode: 'timestamp' }),
    lastUsedAt: integer('last_used_at', { mode: 'timestamp' }),
    createdBy: text('created_by').notNull(),
  },
  (t) => ({
    hashIdx: index('idx_api_keys_hash').on(t.keyHash, t.revokedAt),
  }),
);

// ---------------------------------------------------------------------------
// GoPay Tokens (encrypted at rest)
// ---------------------------------------------------------------------------
export const goPayTokens = sqliteTable('gopay_tokens', {
  id: text('id').primaryKey(),
  tokenType: text('token_type').notNull(),
  ciphertext: blob('ciphertext').notNull(),
  iv: blob('iv').notNull(),
  tag: blob('tag').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  valueType: text('value_type').notNull().default('string'),
  description: text('description'),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedBy: text('updated_by').references(() => adminUsers.id, { onDelete: 'set null' }),
});

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------
export const transactions = sqliteTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    apiKeyId: text('api_key_id').notNull().references(() => apiKeys.id, { onDelete: 'restrict' }),
    merchantId: text('merchant_id').references(() => merchants.id),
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
  },
  (t) => ({
    statusIdx: index('idx_transactions_status').on(t.status),
    statusExpiresIdx: index('idx_transactions_status_expires').on(t.status, t.expiresAt),
    apiKeyIdx: index('idx_transactions_api_key').on(t.apiKeyId, t.createdAt),
    merchantIdx: index('idx_transactions_merchant').on(t.merchantId, t.createdAt),
    customerRefIdx: index('idx_transactions_customer_ref').on(t.customerRef),
  }),
);

// ---------------------------------------------------------------------------
// Webhook Deliveries
// ---------------------------------------------------------------------------
export const webhookDeliveries = sqliteTable(
  'webhook_deliveries',
  {
    id: text('id').primaryKey(),
    transactionId: text('transaction_id').notNull().references(() => transactions.id, { onDelete: 'cascade' }),
    event: text('event').notNull(),
    url: text('url').notNull(),
    attempt: integer('attempt').notNull(),
    isManual: integer('is_manual', { mode: 'boolean' }).notNull().default(false),
    payload: text('payload').notNull(),
    status: text('status').notNull().default('pending'),
    statusCode: integer('status_code'),
    responseBody: text('response_body'),
    sentAt: integer('sent_at', { mode: 'timestamp' }),
    nextRetryAt: integer('next_retry_at', { mode: 'timestamp' }),
    deliveredAt: integer('delivered_at', { mode: 'timestamp' }),
    triggeredBy: text('triggered_by').references(() => adminUsers.id, { onDelete: 'set null' }),
  },
  (t) => ({
    txIdx: index('idx_webhook_deliveries_transaction').on(t.transactionId, t.sentAt),
    statusRetryIdx: index('idx_webhook_deliveries_status_retry').on(t.status, t.nextRetryAt),
    eventIdx: index('idx_webhook_deliveries_event').on(t.event),
  }),
);

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    adminUserId: text('admin_user_id').notNull().references(() => adminUsers.id, { onDelete: 'cascade' }),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
    lastActivityAt: integer('last_activity_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    revokedAt: integer('revoked_at', { mode: 'timestamp' }),
    rotatedFrom: text('rotated_from'),
  },
  (t) => ({
    adminIdx: index('idx_sessions_admin').on(t.adminUserId),
    expiresIdx: index('idx_sessions_expires').on(t.expiresAt),
  }),
);

// ---------------------------------------------------------------------------
// Audit Logs
// ---------------------------------------------------------------------------
export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    adminUserId: text('admin_user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    detailsJson: text('details_json'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (t) => ({
    adminIdx: index('idx_audit_logs_admin').on(t.adminUserId, t.createdAt),
    actionIdx: index('idx_audit_logs_action').on(t.action, t.createdAt),
    targetIdx: index('idx_audit_logs_target').on(t.targetType, t.targetId),
  }),
);

// ====== NEW: Merchant Tables ======

export const merchants = sqliteTable(
  'merchants',
  {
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
  },
  (t) => ({
    emailIdx: uniqueIndex('idx_merchants_email').on(t.email),
  }),
);

export const merchantSessions = sqliteTable(
  'merchant_sessions',
  {
    id: text('id').primaryKey(),
    merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
    lastActivityAt: integer('last_activity_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    revokedAt: integer('revoked_at', { mode: 'timestamp' }),
  },
  (t) => ({
    merchantIdx: index('idx_merchant_sessions_merchant').on(t.merchantId),
  }),
);

export const merchantQrisConfigs = sqliteTable(
  'merchant_qris_configs',
  {
    id: text('id').primaryKey(),
    merchantId: text('merchant_id').notNull().unique().references(() => merchants.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    encryptedCreds: text('encrypted_creds'),
    qrisTemplate: text('qris_template').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (t) => ({
    merchantIdx: uniqueIndex('idx_qris_configs_merchant').on(t.merchantId),
  }),
);

export const merchantBranding = sqliteTable(
  'merchant_branding',
  {
    merchantId: text('merchant_id').primaryKey().references(() => merchants.id, { onDelete: 'cascade' }),
    logoUrl: text('logo_url'),
    primaryColor: text('primary_color').notNull().default('#000000'),
    customDomain: text('custom_domain'),
    customDomainVerifiedAt: integer('custom_domain_verified_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
);

export const merchantWebhookConfigs = sqliteTable(
  'merchant_webhook_configs',
  {
    id: text('id').primaryKey(),
    merchantId: text('merchant_id').notNull().unique().references(() => merchants.id, { onDelete: 'cascade' }),
    webhookUrl: text('webhook_url'),
    webhookSecret: text('webhook_secret'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (t) => ({
    merchantIdx: uniqueIndex('idx_webhook_configs_merchant').on(t.merchantId),
  }),
);

export const subscriptionPlans = sqliteTable(
  'subscription_plans',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    price: integer('price').notNull(),
    durationDays: integer('duration_days'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
);

export const merchantSubscriptions = sqliteTable(
  'merchant_subscriptions',
  {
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
  },
  (t) => ({
    merchantIdx: index('idx_merchant_subs_merchant').on(t.merchantId),
    statusIdx: index('idx_merchant_subs_status').on(t.status),
  }),
);

export const adminIpWhitelist = sqliteTable(
  'admin_ip_whitelist',
  {
    id: text('id').primaryKey(),
    ipAddress: text('ip_address').notNull(),
    label: text('label'),
    createdBy: text('created_by').references(() => adminUsers.id),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (t) => ({
    ipIdx: index('idx_ip_whitelist_ip').on(t.ipAddress),
  }),
);

// ---------------------------------------------------------------------------
// Rate Limit Buckets
// ---------------------------------------------------------------------------
export const rateLimitBuckets = sqliteTable('rate_limit_buckets', {
  key: text('key').primaryKey(),
  tokens: integer('tokens').notNull(),
  lastRefill: integer('last_refill', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

// ---------------------------------------------------------------------------
// Schema export — combined object for drizzle() constructor
// ---------------------------------------------------------------------------
export const schema = {
  adminUsers,
  apiKeys,
  goPayTokens,
  settings,
  transactions,
  webhookDeliveries,
  sessions,
  auditLogs,
  rateLimitBuckets,
  merchants,
  merchantSessions,
  merchantQrisConfigs,
  merchantBranding,
  merchantWebhookConfigs,
  subscriptionPlans,
  merchantSubscriptions,
  adminIpWhitelist,
};
