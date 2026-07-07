/**
 * Settings helpers — read runtime config from DB with cache.
 * Now uses Drizzle ORM.
 */

import { db, schema, eq } from '@/lib/db';
import { cache } from 'react';

const DEFAULTS: Record<string, string> = {
  poll_interval_ms: '60000',
  webhook_url: '',
  webhook_secret: process.env.WEBHOOK_SECRET ?? '',
  webhook_max_attempts: '5',
  static_qris: process.env.QRIS_STATIC_TEMPLATE ?? '',
  amount_tolerance: '0',
  timezone: 'Asia/Jakarta',
  default_expires_sec: '900',
  sse_heartbeat_sec: '15',
  rate_limit_per_min: '1000',
};

// Cache for 5 seconds — react.cache dedupes within a single request
export const getSetting = cache(async (key: string): Promise<string> => {
  const rows = db.select().from(schema.settings).where(eq(schema.settings.key, key)).limit(1).all();
  return rows[0]?.value ?? DEFAULTS[key] ?? '';
});

export async function getSettingInt(key: string, defaultValue: number = 0): Promise<number> {
  const value = await getSetting(key);
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? defaultValue : parsed;
}

export async function setSetting(
  key: string,
  value: string,
  updatedBy?: string,
): Promise<void> {
  // SQLite UPSERT
  db.insert(schema.settings)
    .values({
      key,
      value,
      valueType: 'string',
      updatedBy: updatedBy ?? null,
    })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: { value, updatedBy: updatedBy ?? null, updatedAt: new Date() },
    })
    .run();
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = db.select().from(schema.settings).all();
  const map: Record<string, string> = { ...DEFAULTS };
  for (const s of rows) {
    map[s.key] = s.value;
  }
  return map;
}
