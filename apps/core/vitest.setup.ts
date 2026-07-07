/**
 * Vitest setup — runs before each test file.
 * Mocks Next.js request-scoped APIs (headers, cookies) for unit testing.
 */

import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

// Use a separate test DB to avoid polluting dev data
const TEST_DB_DIR = path.resolve(process.cwd(), 'db');
const TEST_DB_PATH = path.join(TEST_DB_DIR, 'test.db');

// Clean test DB before each run
beforeAll(() => {
  // Set env vars for tests
  process.env.DATABASE_URL = `file:${TEST_DB_PATH}`;
  process.env.NODE_ENV = 'test';
  process.env.GOPAY_ENCRYPTION_KEY ??= 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
  process.env.ADMIN_SESSION_SECRET ??= 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=';
  process.env.WEBHOOK_SECRET ??= 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc';
  process.env.CRON_SECRET ??= 'dddddddddddddddddddddddddddddddd';

  // Remove old test DB
  try {
    rmSync(TEST_DB_PATH, { force: true });
    rmSync(`${TEST_DB_PATH}-wal`, { force: true });
    rmSync(`${TEST_DB_PATH}-shm`, { force: true });
  } catch {
    // ignore
  }

  // Create schema
  mkdirSync(TEST_DB_DIR, { recursive: true });
  const Database = require('better-sqlite3');
  const sqlite = new Database(TEST_DB_PATH);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('foreign_keys = ON');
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
      key_hash text NOT NULL,
      key_prefix text NOT NULL,
      scopes text NOT NULL DEFAULT 'payment',
      created_at integer NOT NULL DEFAULT (unixepoch()),
      revoked_at integer,
      last_used_at integer,
      created_by text NOT NULL,
      FOREIGN KEY (created_by) REFERENCES admin_users(id) ON DELETE restrict
    );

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

    CREATE TABLE IF NOT EXISTS settings (
      key text PRIMARY KEY NOT NULL,
      value text NOT NULL,
      value_type text NOT NULL DEFAULT 'string',
      description text,
      updated_at integer NOT NULL DEFAULT (unixepoch()),
      updated_by text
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
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id) ON DELETE restrict
    );
    CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions (status);
    CREATE INDEX IF NOT EXISTS idx_transactions_status_expires ON transactions (status, expires_at);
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
  `);
  sqlite.close();

  // Reset module cache so db client picks up new env
  const globalForDb = globalThis as unknown as { drizzleDb: unknown };
  globalForDb.drizzleDb = undefined;
});

afterAll(() => {
  try {
    rmSync(TEST_DB_PATH, { force: true });
    rmSync(`${TEST_DB_PATH}-wal`, { force: true });
    rmSync(`${TEST_DB_PATH}-shm`, { force: true });
  } catch {
    // ignore
  }
});

// ---------------------------------------------------------------------------
// Mock Next.js request-scoped APIs (headers, cookies)
// ---------------------------------------------------------------------------

// In-memory store for mock headers and cookies per test
const mockHeaders = new Map<string, string>();
const mockCookies = new Map<string, { value: string; options?: Record<string, unknown> }>();

// Polyfill Response.headers.json() if missing (Node 18-)
if (typeof Response !== 'undefined' && !Response.prototype.json) {
  // already exists, no-op
}

// Mock next/headers
const nextHeadersModule = require('next/headers');
const originalHeaders = nextHeadersModule.headers;
const originalCookies = nextHeadersModule.cookies;

nextHeadersModule.headers = () => {
  return {
    get: (name: string) => mockHeaders.get(name.toLowerCase()) ?? null,
    set: (name: string, value: string) => mockHeaders.set(name.toLowerCase(), value),
    has: (name: string) => mockHeaders.has(name.toLowerCase()),
    entries: () => mockHeaders.entries(),
    forEach: (cb: (value: string, key: string) => void) => mockHeaders.forEach((v, k) => cb(v, k)),
  };
};

nextHeadersModule.cookies = () => {
  return {
    get: (name: string) => {
      const c = mockCookies.get(name);
      return c ? { name, value: c.value } : undefined;
    },
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      mockCookies.set(name, { value, options });
    },
    delete: (name: string) => {
      mockCookies.delete(name);
    },
    getAll: () => Array.from(mockCookies.entries()).map(([name, c]) => ({ name, value: c.value })),
  };
};

// Helper to set mock headers/cookies for a specific test
globalThis.__setMockHeader = (name: string, value: string) => {
  const lowerName = name.toLowerCase();
  mockHeaders.set(lowerName, value);

  // If setting Cookie header, parse it and populate mockCookies too
  if (lowerName === 'cookie') {
    // Clear existing cookies first
    mockCookies.clear();
    // Parse "name1=val1; name2=val2" format
    for (const part of value.split(';')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim();
      mockCookies.set(k, { value: v });
    }
  }
};

globalThis.__clearMockHeaders = () => {
  mockHeaders.clear();
  mockCookies.clear();
};

// Reset mock state before each test
beforeEach(() => {
  mockHeaders.clear();
  mockCookies.clear();
});
