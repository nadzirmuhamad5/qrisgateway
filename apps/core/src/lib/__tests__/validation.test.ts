/**
 * Unit tests for Zod validation schemas.
 */

import { describe, it, expect } from 'vitest';
import {
  createPaymentSchema,
  listPaymentsSchema,
  loginSchema,
  createApiKeySchema,
  updateSettingsSchema,
  resendWebhookSchema,
  validate,
} from '../security/validation';

describe('validation', () => {
  describe('createPaymentSchema', () => {
    it('should accept valid input (camelCase)', () => {
      const input = {
        amount: 50000,
        mode: 'server',
        customerRef: 'cust_001',
        metadata: { product: 'Premium' },
      };
      const result = createPaymentSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.amount).toBe(50000);
        expect(result.data.customerRef).toBe('cust_001');
      }
    });

    it('should accept valid input (snake_case)', () => {
      const input = {
        amount: 50000,
        mode: 'server',
        customer_ref: 'cust_001',
      };
      const result = createPaymentSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.customerRef).toBe('cust_001');
      }
    });

    it('should reject amount below 1000', () => {
      const result = createPaymentSchema.safeParse({ amount: 999, mode: 'server' });
      expect(result.success).toBe(false);
    });

    it('should reject amount above 10,000,000', () => {
      const result = createPaymentSchema.safeParse({ amount: 10_000_001, mode: 'server' });
      expect(result.success).toBe(false);
    });

    it('should reject non-integer amount', () => {
      const result = createPaymentSchema.safeParse({ amount: 50000.5, mode: 'server' });
      expect(result.success).toBe(false);
    });

    it('should reject invalid mode', () => {
      const result = createPaymentSchema.safeParse({ amount: 50000, mode: 'invalid' });
      expect(result.success).toBe(false);
    });

    it('should reject customer_ref with special chars', () => {
      const result = createPaymentSchema.safeParse({
        amount: 50000,
        mode: 'server',
        customer_ref: 'cust@001',
      });
      expect(result.success).toBe(false);
    });

    it('should reject customer_ref longer than 64 chars', () => {
      const result = createPaymentSchema.safeParse({
        amount: 50000,
        mode: 'server',
        customer_ref: 'a'.repeat(65),
      });
      expect(result.success).toBe(false);
    });

    it('should reject unknown fields (strict mode)', () => {
      const result = createPaymentSchema.safeParse({
        amount: 50000,
        mode: 'server',
        hack: 'xss',
      });
      expect(result.success).toBe(false);
    });

    it('should accept optional expiresInSeconds in range', () => {
      const result = createPaymentSchema.safeParse({
        amount: 50000,
        mode: 'server',
        expiresInSeconds: 600,
      });
      expect(result.success).toBe(true);
    });

    it('should reject expiresInSeconds out of range', () => {
      const r1 = createPaymentSchema.safeParse({
        amount: 50000,
        mode: 'server',
        expiresInSeconds: 30,
      });
      expect(r1.success).toBe(false);

      const r2 = createPaymentSchema.safeParse({
        amount: 50000,
        mode: 'server',
        expiresInSeconds: 3601,
      });
      expect(r2.success).toBe(false);
    });
  });

  describe('listPaymentsSchema', () => {
    it('should accept valid pagination', () => {
      const result = listPaymentsSchema.safeParse({ limit: '50', offset: '0' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.limit).toBe(50);
        expect(result.data.offset).toBe(0);
      }
    });

    it('should apply defaults', () => {
      const result = listPaymentsSchema.safeParse({});
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.limit).toBe(50);
        expect(result.data.offset).toBe(0);
      }
    });

    it('should reject limit > 200', () => {
      const result = listPaymentsSchema.safeParse({ limit: '201' });
      expect(result.success).toBe(false);
    });

    it('should reject limit < 1', () => {
      const result = listPaymentsSchema.safeParse({ limit: '0' });
      expect(result.success).toBe(false);
    });

    it('should reject negative offset', () => {
      const result = listPaymentsSchema.safeParse({ offset: '-1' });
      expect(result.success).toBe(false);
    });
  });

  describe('loginSchema', () => {
    it('should accept valid input', () => {
      const result = loginSchema.safeParse({ username: 'admin', password: 'pass123' });
      expect(result.success).toBe(true);
    });

    it('should reject empty username', () => {
      const result = loginSchema.safeParse({ username: '', password: 'pass' });
      expect(result.success).toBe(false);
    });

    it('should reject missing password', () => {
      const result = loginSchema.safeParse({ username: 'admin' });
      expect(result.success).toBe(false);
    });

    it('should reject unknown fields', () => {
      const result = loginSchema.safeParse({ username: 'admin', password: 'pass', extra: 'x' });
      expect(result.success).toBe(false);
    });
  });

  describe('createApiKeySchema', () => {
    it('should accept valid label', () => {
      const result = createApiKeySchema.safeParse({ label: 'Production' });
      expect(result.success).toBe(true);
    });

    it('should reject empty label', () => {
      const result = createApiKeySchema.safeParse({ label: '' });
      expect(result.success).toBe(false);
    });

    it('should reject label > 128 chars', () => {
      const result = createApiKeySchema.safeParse({ label: 'a'.repeat(129) });
      expect(result.success).toBe(false);
    });
  });

  describe('updateSettingsSchema', () => {
    it('should accept valid settings', () => {
      const result = updateSettingsSchema.safeParse({
        poll_interval_ms: '60000',
        webhook_url: 'https://example.com/webhook',
        timezone: 'Asia/Jakarta',
      });
      expect(result.success).toBe(true);
    });

    it('should reject invalid webhook URL', () => {
      const result = updateSettingsSchema.safeParse({ webhook_url: 'not-a-url' });
      expect(result.success).toBe(false);
    });

    it('should accept empty webhook URL', () => {
      const result = updateSettingsSchema.safeParse({ webhook_url: '' });
      expect(result.success).toBe(true);
    });

    it('should reject invalid timezone', () => {
      const result = updateSettingsSchema.safeParse({ timezone: 'Asia/Jakarta_Fake' });
      expect(result.success).toBe(false);
    });

    it('should reject unknown keys', () => {
      const result = updateSettingsSchema.safeParse({ hack: 'xss' });
      expect(result.success).toBe(false);
    });
  });

  describe('resendWebhookSchema', () => {
    it('should accept valid input', () => {
      const result = resendWebhookSchema.safeParse({
        transactionId: '01ABCDEFGH',
        event: 'paid',
      });
      expect(result.success).toBe(true);
    });

    it('should reject invalid event', () => {
      const result = resendWebhookSchema.safeParse({
        transactionId: '01ABCDEFGH',
        event: 'invalid',
      });
      expect(result.success).toBe(false);
    });

    it('should reject empty transactionId', () => {
      const result = resendWebhookSchema.safeParse({
        transactionId: '',
        event: 'paid',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('validate helper', () => {
    it('should return success with parsed data', () => {
      const result = validate(loginSchema, { username: 'admin', password: 'pass' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.username).toBe('admin');
      }
    });

    it('should return failure with details', () => {
      const result = validate(loginSchema, { username: '' });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('validation_failed');
        expect(result.details).toBeDefined();
      }
    });
  });
});
