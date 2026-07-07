/**
 * Security Layer 5: Audit Logging
 *
 * Logs all admin actions for forensic analysis:
 * - login (success/failure)
 * - logout
 * - create_transaction
 * - resend_webhook
 * - create_api_key / revoke_api_key
 * - update_settings
 *
 * Stored in audit_logs table.
 */

import { db, schema } from '@/lib/db';
import { headers } from 'next/headers';

export interface AuditLogInput {
  adminUserId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: Record<string, unknown> | null;
}

export async function auditLog(input: AuditLogInput): Promise<void> {
  try {
    const h = await headers();
    const ipAddress = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    const userAgent = h.get('user-agent') ?? null;

    db.insert(schema.auditLogs)
      .values({
        id: 'log-' + Math.random().toString(36).slice(2),
        adminUserId: input.adminUserId ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        detailsJson: input.details ? JSON.stringify(input.details) : null,
        ipAddress,
        userAgent,
      })
      .run();
  } catch (err) {
    // Audit logging should never break the request
    console.error('[audit] Failed to log:', err);
  }
}

// Common audit actions
export const AUDIT_ACTIONS = {
  LOGIN_SUCCESS: 'login_success',
  LOGIN_FAILED: 'login_failed',
  LOGOUT: 'logout',
  CREATE_TRANSACTION: 'create_transaction',
  RESEND_WEBHOOK: 'resend_webhook',
  CREATE_API_KEY: 'create_api_key',
  REVOKE_API_KEY: 'revoke_api_key',
  UPDATE_SETTINGS: 'update_settings',
  SESSION_LOCKED: 'session_locked',
  CREATE_WHITELIST: 'create_whitelist',
  DELETE_WHITELIST: 'delete_whitelist',
  UPDATE_MERCHANT: 'update_merchant',
  SUSPEND_MERCHANT: 'suspend_merchant',
} as const;
