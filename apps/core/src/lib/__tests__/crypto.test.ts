/**
 * Unit tests for crypto utilities.
 */

import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  generateApiKey,
  hashApiKey,
  aesEncrypt,
  aesDecrypt,
  computeHmac,
  verifyHmac,
  generateSessionId,
  generateWebhookSecret,
} from '../crypto';

describe('crypto', () => {
  describe('hashPassword / verifyPassword', () => {
    it('should hash and verify a password', () => {
      const password = 'mySecret123!';
      const hash = hashPassword(password);

      expect(hash.hash).toMatch(/^[a-f0-9]+$/);
      expect(hash.salt).toMatch(/^[a-f0-9]+$/);
      expect(hash.n).toBe(131072);
      expect(hash.r).toBe(8);
      expect(hash.p).toBe(1);
      expect(hash.dklen).toBe(64);

      expect(verifyPassword(password, hash)).toBe(true);
    });

    it('should reject wrong password', () => {
      const hash = hashPassword('correct');
      expect(verifyPassword('wrong', hash)).toBe(false);
    });

    it('should produce different salts for same password', () => {
      const h1 = hashPassword('same');
      const h2 = hashPassword('same');
      expect(h1.salt).not.toBe(h2.salt);
      expect(h1.hash).not.toBe(h2.hash);
    });

    it('should accept custom scrypt params', () => {
      const hash = hashPassword('test', { n: 16384, r: 8, p: 1, dklen: 32 });
      expect(hash.n).toBe(16384);
      expect(hash.dklen).toBe(32);
      expect(verifyPassword('test', hash)).toBe(true);
    });
  });

  describe('generateApiKey / hashApiKey', () => {
    it('should generate API key with ak_ prefix', () => {
      const key = generateApiKey();
      expect(key).toMatch(/^ak_[a-f0-9]{32}$/);
    });

    it('should produce unique keys', () => {
      const k1 = generateApiKey();
      const k2 = generateApiKey();
      expect(k1).not.toBe(k2);
    });

    it('should hash API key with SHA-256', () => {
      const key = 'ak_abc123def456';
      const hash = hashApiKey(key);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
      // Same input → same hash
      expect(hashApiKey(key)).toBe(hash);
    });

    it('should produce different hashes for different keys', () => {
      expect(hashApiKey('ak_a')).not.toBe(hashApiKey('ak_b'));
    });
  });

  describe('aesEncrypt / aesDecrypt', () => {
    it('should encrypt and decrypt text', () => {
      const key = Buffer.alloc(32, 0xab);
      const plaintext = 'my-secret-token-123';

      const encrypted = aesEncrypt(plaintext, key);
      expect(encrypted.ciphertext).toBeInstanceOf(Buffer);
      expect(encrypted.iv).toBeInstanceOf(Buffer);
      expect(encrypted.iv.length).toBe(12);
      expect(encrypted.tag).toBeInstanceOf(Buffer);
      expect(encrypted.tag.length).toBe(16);

      const decrypted = aesDecrypt(encrypted, key);
      expect(decrypted).toBe(plaintext);
    });

    it('should fail with wrong key (auth tag mismatch)', () => {
      const key = Buffer.alloc(32, 0xab);
      const wrongKey = Buffer.alloc(32, 0xcd);
      const encrypted = aesEncrypt('secret', key);

      expect(() => aesDecrypt(encrypted, wrongKey)).toThrow();
    });

    it('should produce different ciphertexts for same plaintext (random IV)', () => {
      const key = Buffer.alloc(32, 0xab);
      const e1 = aesEncrypt('same', key);
      const e2 = aesEncrypt('same', key);
      expect(e1.ciphertext).not.toEqual(e2.ciphertext);
      expect(e1.iv).not.toEqual(e2.iv);
    });

    it('should reject key with wrong size', () => {
      const badKey = Buffer.alloc(16);
      expect(() => aesEncrypt('test', badKey)).toThrow(/32 bytes/);
    });
  });

  describe('computeHmac / verifyHmac', () => {
    it('should compute HMAC-SHA256 hex', () => {
      const secret = 'shhh';
      const body = '{"foo":"bar"}';
      const sig = computeHmac(secret, body);
      expect(sig).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should verify correct signature', () => {
      const secret = 'shhh';
      const body = 'test-body';
      const sig = computeHmac(secret, body);
      expect(verifyHmac(secret, body, sig)).toBe(true);
    });

    it('should reject wrong signature', () => {
      const secret = 'shhh';
      const body = 'test-body';
      expect(verifyHmac(secret, body, 'wrong')).toBe(false);
    });

    it('should reject wrong secret', () => {
      const body = 'test';
      const sig = computeHmac('correct-secret', body);
      expect(verifyHmac('wrong-secret', body, sig)).toBe(false);
    });

    it('should accept Buffer body', () => {
      const secret = 'shhh';
      const body = Buffer.from('buffer-body');
      const sig = computeHmac(secret, body);
      expect(verifyHmac(secret, body, sig)).toBe(true);
    });
  });

  describe('generateSessionId / generateWebhookSecret', () => {
    it('should generate base64url session ID', () => {
      const id = generateSessionId();
      expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(id.length).toBeGreaterThan(40);
    });

    it('should generate hex webhook secret', () => {
      const secret = generateWebhookSecret();
      expect(secret).toMatch(/^[a-f0-9]{64}$/);
    });
  });
});
