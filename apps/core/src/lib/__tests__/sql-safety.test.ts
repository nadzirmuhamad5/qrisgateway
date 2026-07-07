/**
 * Unit tests for SQL safety helpers.
 */

import { describe, it, expect } from 'vitest';
import {
  sanitizeSort,
  sanitizeSearch,
  isValidId,
  escapeLikePattern,
  ALLOWED_TRANSACTION_SORT,
} from '../security/sql-safety';

describe('sql-safety', () => {
  describe('sanitizeSort', () => {
    it('should return valid sort column', () => {
      const result = sanitizeSort('createdAt');
      expect(result.sort).toBe('createdAt');
    });

    it('should default to createdAt for invalid input', () => {
      const result = sanitizeSort('malicious; DROP TABLE');
      expect(result.sort).toBe('createdAt');
    });

    it('should default to createdAt for null', () => {
      const result = sanitizeSort(null);
      expect(result.sort).toBe('createdAt');
    });

    it('should default to createdAt for undefined', () => {
      const result = sanitizeSort(undefined);
      expect(result.sort).toBe('createdAt');
    });

    it('should accept all whitelisted sort columns', () => {
      for (const col of ALLOWED_TRANSACTION_SORT) {
        const result = sanitizeSort(col);
        expect(result.sort).toBe(col);
      }
    });

    it('should default to desc order', () => {
      const result = sanitizeSort('createdAt');
      expect(result.order).toBe('desc');
    });

    it('should accept asc order', () => {
      const result = sanitizeSort('asc');
      expect(result.order).toBe('asc');
    });
  });

  describe('sanitizeSearch', () => {
    it('should pass through alphanumeric input', () => {
      expect(sanitizeSearch('cust_001')).toBe('cust_001');
    });

    it('should strip SQL special chars', () => {
      // sanitizeSearch allows alphanumerics, dashes, underscores, spaces
      // So '; and ' DROP' becomes ' DROP', and -- (double-dash) becomes '--'
      // Single quote and semicolon are stripped
      const result = sanitizeSearch("'; DROP TABLE--");
      expect(result).not.toContain("'");
      expect(result).not.toContain(';');
      // dashes are allowed (per regex), so they remain
      expect(result).toContain('DROP');
      expect(result).toContain('TABLE');
    });

    it('should limit length to 64 chars', () => {
      const long = 'a'.repeat(100);
      const result = sanitizeSearch(long);
      expect(result.length).toBe(64);
    });

    it('should return empty for null/undefined', () => {
      expect(sanitizeSearch(null)).toBe('');
      expect(sanitizeSearch(undefined)).toBe('');
    });

    it('should allow spaces, dashes, underscores', () => {
      expect(sanitizeSearch('John Doe-001_test')).toBe('John Doe-001_test');
    });
  });

  describe('isValidId', () => {
    it('should accept ULID format', () => {
      expect(isValidId('01KWH3J0DYR6WFR3ZMJPKSSYYE')).toBe(true);
    });

    it('should accept cuid format', () => {
      expect(isValidId('ck1234567890123456789012')).toBe(true);
    });

    it('should reject too-short IDs', () => {
      expect(isValidId('short')).toBe(false);
    });

    it('should reject too-long IDs', () => {
      expect(isValidId('a'.repeat(40))).toBe(false);
    });

    it('should reject IDs with special chars', () => {
      expect(isValidId('01KWH3J0DYR6WFR3ZMJPKSSYYE!')).toBe(false);
    });

    it('should reject null/undefined', () => {
      expect(isValidId(null)).toBe(false);
      expect(isValidId(undefined)).toBe(false);
    });

    it('should reject empty string', () => {
      expect(isValidId('')).toBe(false);
    });
  });

  describe('escapeLikePattern', () => {
    it('should escape % wildcards', () => {
      expect(escapeLikePattern('100%')).toBe('100\\%');
    });

    it('should escape _ wildcards', () => {
      expect(escapeLikePattern('user_1')).toBe('user\\_1');
    });

    it('should escape backslashes', () => {
      expect(escapeLikePattern('path\\to')).toBe('path\\\\to');
    });

    it('should escape all special chars together', () => {
      expect(escapeLikePattern('50%_off\\deal')).toBe('50\\%\\_off\\\\deal');
    });

    it('should pass through plain text unchanged', () => {
      expect(escapeLikePattern('normal-text')).toBe('normal-text');
    });
  });
});
