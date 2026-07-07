/**
 * Admin IP Whitelist — restricts admin panel access to allowed IPs.
 *
 * Enabled via setting `admin_ip_whitelist_enabled` (true/false).
 * When enabled, every admin request IP is checked against the
 * `admin_ip_whitelist` table. Requests from non-whitelisted IPs
 * are rejected with 403.
 *
 * The whitelist does NOT apply in development mode.
 */

import { db, schema, eq, sql } from '@/lib/db';
import { getSetting } from '@/lib/settings';
import { getRequestIp } from '@/lib/auth';

/**
 * Check if IP whitelist is enabled in settings.
 */
async function isWhitelistEnabled(): Promise<boolean> {
  const value = await getSetting('admin_ip_whitelist_enabled');
  return value === 'true';
}

/**
 * Check if a given IP address is in the whitelist.
 */
export async function isIpWhitelisted(ip: string): Promise<boolean> {
  const rows = db
    .select({ count: sql<number>`count(*)` })
    .from(schema.adminIpWhitelist)
    .where(eq(schema.adminIpWhitelist.ipAddress, ip))
    .all();

  return (rows[0]?.count ?? 0) > 0;
}

/**
 * Require the requesting IP to be whitelisted.
 * Throws if whitelist is enabled and IP is not allowed.
 * No-op in development mode, or when whitelist is disabled.
 */
export async function requireIpWhitelisted(): Promise<void> {
  // Never block in dev
  if (process.env.NODE_ENV === 'development') return;

  const enabled = await isWhitelistEnabled();
  if (!enabled) return;

  const ip = await getRequestIp();
  if (!ip) {
    throw new Error('Forbidden: unable to determine request IP');
  }

  const allowed = await isIpWhitelisted(ip);
  if (!allowed) {
    throw new Error('Forbidden: IP is not whitelisted');
  }
}
