/**
 * QRIS string generator — modifies static template to inject amount + CRC.
 *
 * This uses a robust TLV parser that handles sub-TLV complexity inside tag 26
 * (Merchant Account Information) which varies across Indonesian payment providers
 * (DANA, GoPay, OVO, etc.) and may not follow strict 2-char-tag + 2-char-len
 * encoding for its sub-fields.
 */

const TAG_PAYLOAD_FORMAT = '00';
const TAG_POINT_OF_INITIATION = '01';
const TAG_MERCHANT_ACCOUNT = '26';
const TAG_MERCHANT_CATEGORY_CODE = '52';
const TAG_TRANSACTION_CURRENCY = '53';
const TAG_TRANSACTION_AMOUNT = '54';
const TAG_COUNTRY_CODE = '58';
const TAG_MERCHANT_NAME = '59';
const TAG_MERCHANT_CITY = '60';
const TAG_POSTAL_CODE = '61';
const TAG_CRC = '63';

const POINT_OF_INITIATION_DYNAMIC = '12';
const TRANSACTION_CURRENCY_IDR = '360';

/** Tags that appear AFTER merchant-account (26) in standard EMVCo QR ordering.
 *  Used for tag-26 extension recovery — we only search for these so that
 *  sub-TLV data inside tag 26 (which may contain 00, 01, etc.) doesn't
 *  cause false-positive alignment. */
const POST_26_TAGS = new Set([
  '51', '52', '53', '54', '55', '56', '57',
  '58', '59', '60', '61', '62', '63', '64', '65',
]);

function computeCrc16(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function buildTag(tag: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * Robust TLV parser for QRIS strings.
 *
 * Standard QRIS uses 2-char tag + 2-digit decimal length. However, tag 26
 * (Merchant Account Information) often embeds sub-TLV data from specific
 * providers that can cause the parser to lose sync. This parser detects when
 * the claimed length for tag 26 doesn't align with the next valid outer tag
 * and extends the value to maintain proper alignment.
 */
function parseQrisTags(qris: string): { tags: Map<string, string>; order: string[] } {
  const tags = new Map<string, string>();
  const order: string[] = [];
  let i = 0;

  while (i < qris.length) {
    if (i + 4 > qris.length) break;

    const tag = qris.slice(i, i + 2);
    const lenStr = qris.slice(i + 2, i + 4);

    // Both tag and length must be two decimal digits
    if (!/^\d{2}$/.test(lenStr) || !/^\d{2}$/.test(tag)) {
      i++; // skip one byte and try again
      continue;
    }

    let len = parseInt(lenStr, 10);
    if (i + 4 + len > qris.length) break;

    // ---- Tag 26 special handling ----
    // Sub-TLV inside merchant-account data varies per provider and may not be
    // proper 2-char-tag / 2-char-len.  If the byte after the claimed value is
    // not 2 digits (tags are always numeric), extend tag 26's value until the
    // next valid known tag is found.
    if (tag === TAG_MERCHANT_ACCOUNT) {
      const valueEnd = i + 4 + len;
      const nextTwo = qris.slice(valueEnd, valueEnd + 2);

      if (nextTwo.length === 2 && !/^\d{2}$/.test(nextTwo)) {
        // Extend — scan forward for the next known tag
        let search = valueEnd;
        while (search < qris.length - 3) {
          const candidateTag = qris.slice(search, search + 2);
          const candidateLen = parseInt(qris.slice(search + 2, search + 4), 10);
          if (
            POST_26_TAGS.has(candidateTag) &&
            !Number.isNaN(candidateLen) &&
            candidateLen > 0 &&
            search + 4 + candidateLen <= qris.length
          ) {
            len = search - (i + 4);
            break;
          }
          search++;
        }
      }
    }

    const value = qris.slice(i + 4, i + 4 + len);
    tags.set(tag, value);
    order.push(tag);
    i += 4 + len;
  }

  return { tags, order };
}

export function generateQrisString(staticTemplate: string, amount: number): string {
  if (!staticTemplate) {
    throw new Error('Static QRIS template is empty');
  }
  if (!Number.isInteger(amount) || amount < 1000 || amount > 10000000) {
    throw new Error(`Amount must be integer between 1000 and 10000000, got ${amount}`);
  }

  // Parse original tags and order (robust parser handles tag-26 quirks)
  const { tags, order } = parseQrisTags(staticTemplate);

  // Override/insert required values
  tags.set(TAG_POINT_OF_INITIATION, POINT_OF_INITIATION_DYNAMIC);
  tags.set(TAG_TRANSACTION_CURRENCY, TRANSACTION_CURRENCY_IDR);
  tags.set(TAG_TRANSACTION_AMOUNT, amount.toString());

  // Define where to insert missing tags: amount (54) goes after currency (53)
  const insertAfterMap: Record<string, string> = {
    [TAG_TRANSACTION_AMOUNT]: TAG_TRANSACTION_CURRENCY, // 54 after 53
  };

  // Rebuild in original order, inserting missing tags at correct positions
  const seen = new Set(order);
  const inserted = new Set<string>();
  const resultTags: string[] = [];

  for (const tag of order) {
    if (tag === TAG_CRC) continue; // skip old CRC, recompute at end

    resultTags.push(tag);

    // After emitting a tag, check if a missing tag should follow it
    for (const [insertTag, afterTag] of Object.entries(insertAfterMap)) {
      if (tag === afterTag && !seen.has(insertTag) && !inserted.has(insertTag)) {
        // Ensure the tag has a value before inserting
        if (tags.has(insertTag)) {
          resultTags.push(insertTag);
          inserted.add(insertTag);
        }
      }
    }
  }

  let qrString = '';
  for (const tag of resultTags) {
    const value = tags.get(tag);
    if (value !== undefined) {
      qrString += buildTag(tag, value);
    }
  }

  // CRC computed over all data + CRC tag (63) + expected length (04)
  const crcInput = qrString + TAG_CRC + '04';
  const crcValue = computeCrc16(crcInput);
  qrString += buildTag(TAG_CRC, crcValue);

  return qrString;
}
