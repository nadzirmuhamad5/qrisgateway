/**
 * Drizzle ORM client — better-sqlite3 (dev) / node-postgres (prod)
 * Singleton pattern with global cache for Next.js HMR.
 */

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as schema from './schema';

export type Database = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as {
  drizzleDb: Database | undefined;
};

function resolveDbPath(): string {
  // Use DB_PATH if set explicitly, else parse DATABASE_URL (strip "file:" prefix),
  // else default to ./db/qris.db.
  // Note: we override DATABASE_URL if it points to custom.db (legacy Prisma path)
  let url = process.env.DATABASE_URL ?? 'file:./db/qris.db';

  // If DATABASE_URL points to custom.db (old Prisma default), redirect to qris.db (Drizzle)
  if (url.includes('custom.db')) {
    url = 'file:./db/qris.db';
  }

  // Strip "file:" prefix if present
  if (url.startsWith('file:')) {
    return url.slice(5);
  }
  return url;
}

function createDb(): Database {
  const dbPath = resolveDbPath();

  // Ensure parent directory exists
  if (dbPath !== ':memory:') {
    try {
      const dir = dirname(dbPath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    } catch {
      // ignore
    }
  }

  const sqlite = new Database(dbPath);
  // Performance & safety pragmas (dev only — for Postgres prod, set in connection URL)
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');

  return drizzle(sqlite, { schema });
}

export const db = globalForDb.drizzleDb ?? createDb();

if (process.env.NODE_ENV !== 'production') {
  globalForDb.drizzleDb = db;
}

export { schema };
