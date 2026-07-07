/**
 * Unit tests for QRIS string generator.
 */

import { describe, it, expect } from 'vitest';
import { generateQrisString } from '../qris';

// Mock static QRIS template (Bank Indonesia format)
const STATIC_TEMPLATE =
  '00020101021226670016ID.CO.QRIS.WWW01189360092800123456780215ID10234567890110303UMI51440014ID.CO.QRIS.WWW0215202401011000000000IDR5204599953033605802ID5911MockMerchant6007Jakarta6105123406304ABCD';

describe('qris', () => {
  describe('generateQrisString', () => {
    it('should generate QRIS string for valid amount', () => {
      const qris = generateQrisString(STATIC_TEMPLATE, 50000);
      expect(qris).toMatch(/^00020101/);
      expect(qris).toContain('5303360'); // currency IDR (tag 53 = 360)
      // Tag 54 = amount, format: "54" + 2-digit length + value
      // For 50000 (5 digits): "540550000"
      expect(qris).toContain('540550000');
      expect(qris).toMatch(/6304[A-F0-9]{4}$/); // ends with CRC tag
    });

    it('should include dynamic point of initiation (tag 01 = 12)', () => {
      const qris = generateQrisString(STATIC_TEMPLATE, 50000);
      // Tag 01 layout: "01" + "02" (length) + value
      // Static = "11", Dynamic = "12"
      // Position: after tag 00 (payload format = "0112")
      // So format is: "00" + "02" + "01" (payload format indicator) + "01" + "02" + "12" (point of initiation)
      // Find tag 01 by searching for "0102" (length 02)
      const idx = qris.indexOf('0102', 6); // skip the first "010212" of payload format
      expect(idx).toBeGreaterThan(0);
      // After "0102" (tag + length), next 2 chars should be "12" (dynamic)
      expect(qris.slice(idx, idx + 6)).toBe('010212');
    });

    it('should reject amount below minimum', () => {
      expect(() => generateQrisString(STATIC_TEMPLATE, 999)).toThrow(/1000/);
    });

    it('should reject amount above maximum', () => {
      expect(() => generateQrisString(STATIC_TEMPLATE, 10_000_001)).toThrow(/10000000/);
    });

    it('should reject non-integer amount', () => {
      expect(() => generateQrisString(STATIC_TEMPLATE, 50000.5)).toThrow();
    });

    it('should reject empty template', () => {
      expect(() => generateQrisString('', 50000)).toThrow(/empty/i);
    });

    it('should handle large amounts (7 digits)', () => {
      const qris = generateQrisString(STATIC_TEMPLATE, 1_000_000);
      // 7-digit amount: "5407" (tag + length 07) + "1000000"
      expect(qris).toContain('54071000000');
    });

    it('should produce consistent CRC for same input', () => {
      const q1 = generateQrisString(STATIC_TEMPLATE, 50000);
      const q2 = generateQrisString(STATIC_TEMPLATE, 50000);
      expect(q1).toBe(q2);
    });

    it('should produce different CRC for different amounts', () => {
      const q1 = generateQrisString(STATIC_TEMPLATE, 50000);
      const q2 = generateQrisString(STATIC_TEMPLATE, 50001);
      expect(q1).not.toBe(q2);
      // CRC is last 4 chars after "6304"
      const crc1 = q1.slice(-4);
      const crc2 = q2.slice(-4);
      expect(crc1).not.toBe(crc2);
    });
  });
});
