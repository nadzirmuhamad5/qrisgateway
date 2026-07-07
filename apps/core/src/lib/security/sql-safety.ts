/**
 * Security Layer 6: SQL Injection Prevention
 *
 * Drizzle ORM uses parameterized queries by default — every query goes through
 * prepared statements with bound parameters. This module provides:
 * - Verified safe query patterns
 * - Input sanitization for search/filter parameters
 * - Whitelist for sort columns
 */

// Allowed sort columns (whitelist) — prevents SQL injection via ORDER BY
export const ALLOWED_TRANSACTION_SORT = ['createdAt', 'expiresAt', 'amountTotal', 'status'] as const;
export type TransactionSort = (typeof ALLOWED_TRANSACTION_SORT)[number];

export const ALLOWED_TRANSACTION_ORDER = ['asc', 'desc'] as const;
export type SortOrder = (typeof ALLOWED_TRANSACTION_ORDER)[number];

/**
 * Sanitize sort parameter — return only whitelisted values.
 */
export function sanitizeSort(input: string | null | undefined): { sort: TransactionSort; order: SortOrder } {
  const sort = ALLOWED_TRANSACTION_SORT.find((s) => s === input) ?? 'createdAt';
  const order: SortOrder = input === 'asc' ? 'asc' : 'desc';
  return { sort, order };
}

/**
 * Sanitize search query — strip SQL special chars, limit length.
 */
export function sanitizeSearch(input: string | null | undefined): string {
  if (!input) return '';
  // Allow only alphanumerics, dash, underscore, space
  const sanitized = input.replace(/[^a-zA-Z0-9\-_ ]/g, '').slice(0, 64);
  return sanitized;
}

/**
 * Validate ID format (ULID or cuid).
 */
export function isValidId(id: string | null | undefined): boolean {
  if (!id) return false;
  // ULID: 26 chars alphanumeric (0-9A-HJKMNP-TV-Z)
  // CUID: starts with 'c' + alphanumeric
  return /^[a-z0-9]{20,30}$/i.test(id) || /^c[a-z0-9]{20,24}$/i.test(id);
}

/**
 * Escape LIKE patterns — backslash escape %, _, \
 */
export function escapeLikePattern(input: string): string {
  return input.replace(/[%_\\]/g, '\\$&');
}
