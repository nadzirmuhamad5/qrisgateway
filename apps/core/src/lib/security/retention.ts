/**
 * Audit log retention — auto-purge logs older than 90 days.
 *
 * Called from cron poll route (/api/cron/poll) on each run.
 * Returns count of deleted rows for logging.
 *
 * Default retention: 90 days. Override via settings.audit_retention_days.
 */

import { db, schema } from '@/lib/db';
import { lt } from 'drizzle-orm';
import { getSettingInt } from '@/lib/settings';

const DEFAULT_RETENTION_DAYS = 90;

export interface RetentionResult {
  deleted: number;
  retentionDays: number;
  cutoffDate: Date;
}

export async function purgeOldAuditLogs(): Promise<RetentionResult> {
  const retentionDays = await getSettingInt('audit_retention_days', DEFAULT_RETENTION_DAYS);
  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  // L7: parameterized delete via Drizzle
  const result = db.delete(schema.auditLogs)
    .where(lt(schema.auditLogs.createdAt, cutoffDate))
    .run();

  return {
    deleted: result.changes,
    retentionDays,
    cutoffDate,
  };
}

/**
 * Get retention stats — count logs by age buckets.
 * Useful for the audit-logs UI to show retention info.
 */
export async function getRetentionStats(): Promise<{
  total: number;
  last7Days: number;
  last30Days: number;
  last90Days: number;
  olderThan90Days: number;
  retentionDays: number;
}> {
  const retentionDays = await getSettingInt('audit_retention_days', DEFAULT_RETENTION_DAYS);
  const now = Date.now();

  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
  const ninetyDaysAgo = new Date(now - retentionDays * 24 * 60 * 60 * 1000);

  const all = db.select().from(schema.auditLogs).all();
  const total = all.length;

  let last7Days = 0;
  let last30Days = 0;
  let last90Days = 0;
  let olderThan90Days = 0;

  for (const log of all) {
    const createdAt = log.createdAt;
    if (createdAt >= sevenDaysAgo) {
      last7Days++;
      last30Days++;
      last90Days++;
    } else if (createdAt >= thirtyDaysAgo) {
      last30Days++;
      last90Days++;
    } else if (createdAt >= ninetyDaysAgo) {
      last90Days++;
    } else {
      olderThan90Days++;
    }
  }

  return {
    total,
    last7Days,
    last30Days,
    last90Days,
    olderThan90Days,
    retentionDays,
  };
}
