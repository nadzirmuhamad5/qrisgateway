/**
 * Unit tests for XSS prevention helpers.
 */

import { describe, it, expect } from 'vitest';
import { stripHtml, sanitizeMetadata, setJsonHeaders } from '../security/xss';

describe('xss', () => {
  describe('stripHtml', () => {
    it('should remove HTML tags', () => {
      expect(stripHtml('<script>alert(1)</script>')).toBe('alert(1)');
    });

    it('should remove nested tags', () => {
      expect(stripHtml('<div><p>hello</p></div>')).toBe('hello');
    });

    it('should remove javascript: URLs', () => {
      expect(stripHtml('javascript:alert(1)')).toBe('alert(1)');
    });

    it('should remove on* event handlers', () => {
      expect(stripHtml('onclick=alert(1)')).toBe('alert(1)');
    });

    it('should handle plain text', () => {
      expect(stripHtml('plain text')).toBe('plain text');
    });

    it('should handle empty string', () => {
      expect(stripHtml('')).toBe('');
    });
  });

  describe('sanitizeMetadata', () => {
    it('should strip HTML from string values', () => {
      const input = { name: '<script>alert(1)</script>John' };
      const result = sanitizeMetadata(input) as { name: string };
      expect(result.name).toBe('alert(1)John');
    });

    it('should sanitize nested objects', () => {
      const input = { outer: { inner: '<b>text</b>' } };
      const result = sanitizeMetadata(input) as { outer: { inner: string } };
      expect(result.outer.inner).toBe('text');
    });

    it('should sanitize arrays', () => {
      const input = { tags: ['<script>1</script>', 'safe'] };
      const result = sanitizeMetadata(input) as { tags: string[] };
      expect(result.tags[0]).toBe('1');
      expect(result.tags[1]).toBe('safe');
    });

    it('should prevent prototype pollution', () => {
      // Test with object that has __proto__ as own property (via Object.create(null))
      const input = Object.create(null);
      Object.defineProperty(input, '__proto__', {
        value: { polluted: true },
        enumerable: true,
        configurable: true,
        writable: true,
      });
      input.normal = 'value';

      const result = sanitizeMetadata(input) as Record<string, unknown>;

      // __proto__ should be skipped by our sanitization
      // Verify result doesn't have polluted property (would only exist if prototype pollution worked)
      expect(result.polluted).toBeUndefined();
      expect(result.normal).toBe('value');

      // Critical: verify global Object prototype wasn't polluted
      expect(({} as any).polluted).toBeUndefined();
    });

    it('should sanitize keys', () => {
      const input = { '<script>alert</script>': 'value' };
      const result = sanitizeMetadata(input) as Record<string, unknown>;
      expect(Object.keys(result)[0]).toBe('alert');
    });

    it('should limit key length', () => {
      const longKey = 'a'.repeat(100);
      const input = { [longKey]: 'value' };
      const result = sanitizeMetadata(input) as Record<string, unknown>;
      expect(Object.keys(result)[0].length).toBe(64);
    });

    it('should pass through numbers and booleans', () => {
      const input = { num: 42, bool: true };
      const result = sanitizeMetadata(input) as { num: number; bool: boolean };
      expect(result.num).toBe(42);
      expect(result.bool).toBe(true);
    });

    it('should handle null and undefined', () => {
      expect(sanitizeMetadata(null)).toBe(null);
      expect(sanitizeMetadata(undefined)).toBe(undefined);
    });

    it('should handle plain string input', () => {
      expect(sanitizeMetadata('<b>bold</b>')).toBe('bold');
    });
  });

  describe('setJsonHeaders', () => {
    it('should set JSON content type and security headers', () => {
      const response = new Response('{"ok":true}');
      const result = setJsonHeaders(response);
      expect(result.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
      expect(result.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(result.headers.get('Cache-Control')).toBe('no-store, no-cache, must-revalidate');
    });
  });
});
