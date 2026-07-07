/**
 * Security Layer 2: Zod Input Validation
 *
 * Strict schemas for all API inputs — validates before reaching business logic.
 * Rejects: malformed JSON, oversized payloads, unexpected fields, type mismatches.
 */

import { z } from 'zod';

// ---------------------------------------------------------------------------
// Payment schemas
// ---------------------------------------------------------------------------

export const createPaymentSchema = z.object({
  amount: z.number().int().min(1000).max(10_000_000),
  mode: z.enum(['client', 'server']),
  // Accept both camelCase and snake_case for client flexibility
  customerRef: z
    .string()
    .regex(/^[a-zA-Z0-9_-]+$/)
    .max(64)
    .optional()
    .nullable(),
  customer_ref: z
    .string()
    .regex(/^[a-zA-Z0-9_-]+$/)
    .max(64)
    .optional()
    .nullable(),
  metadata: z.record(z.unknown()).optional().nullable(),
  expiresInSeconds: z.number().int().min(60).max(3600).optional(),
  expires_in_seconds: z.number().int().min(60).max(3600).optional(),
  redirectUrl: z.string().url().max(2048).optional().nullable(),
  redirect_url: z.string().url().max(2048).optional().nullable(),
}).strict().transform((data) => ({
  amount: data.amount,
  mode: data.mode,
  customerRef: data.customerRef ?? data.customer_ref ?? null,
  metadata: data.metadata ?? null,
  expiresInSeconds: data.expiresInSeconds ?? data.expires_in_seconds,
  redirectUrl: data.redirectUrl ?? data.redirect_url ?? null,
}));

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const listPaymentsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// ---------------------------------------------------------------------------
// Admin schemas
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
}).strict();

export const createApiKeySchema = z.object({
  label: z.string().min(1).max(128),
}).strict();

export const updateSettingsSchema = z.object({
  poll_interval_ms: z.string().optional(),
  webhook_url: z.string().url().or(z.literal('')).optional(),
  webhook_secret: z.string().max(256).optional(),
  webhook_max_attempts: z.string().optional(),
  static_qris: z.string().max(2048).optional(),
  amount_tolerance: z.string().optional(),
  timezone: z.enum(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC']).optional(),
  default_expires_sec: z.string().optional(),
  sse_heartbeat_sec: z.string().optional(),
  rate_limit_per_min: z.string().optional(),
}).strict();

export const resendWebhookSchema = z.object({
  transactionId: z.string().min(1).max(64),
  event: z.enum(['paid', 'expired']),
}).strict();

export const addIpWhitelistSchema = z.object({
  ipAddress: z.string().min(1).max(45).regex(/^[\d.:a-fA-F]+$/, 'Invalid IP format'),
  label: z.string().max(128).optional().nullable(),
}).strict();

export const removeIpWhitelistSchema = z.object({
  id: z.string().min(1).max(64),
}).strict();

// ---------------------------------------------------------------------------
// Validation helper
// ---------------------------------------------------------------------------

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; details?: unknown };

export function validate<T>(schema: z.ZodSchema<T>, input: unknown): ValidationResult<T> {
  try {
    const data = schema.parse(input);
    return { success: true, data };
  } catch (err) {
    if (err instanceof z.ZodError) {
      return {
        success: false,
        error: 'validation_failed',
        details: err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      };
    }
    return { success: false, error: 'invalid_input' };
  }
}
