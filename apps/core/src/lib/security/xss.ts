/**
 * Security Layer 7: XSS Prevention
 *
 * - Sanitizes metadata before returning to client
 * - Strips HTML/script tags from any string output
 * - Ensures JSON responses have proper content-type
 */

/**
 * Strip HTML tags and dangerous chars from a string.
 */
export function stripHtml(input: string): string {
  return input
    .replace(/<[^>]*>/g, '') // strip tags
    .replace(/javascript:/gi, '') // strip javascript: URLs
    .replace(/on\w+=/gi, '') // strip on* event handlers
    .trim();
}

/**
 * Sanitize metadata object — recursively strip HTML from string values.
 */
export function sanitizeMetadata(obj: unknown): unknown {
  if (typeof obj === 'string') {
    return stripHtml(obj);
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeMetadata);
  }
  if (obj && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      // Skip keys that look like __proto__ etc (prototype pollution)
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      // Sanitize key (limit length, strip HTML)
      const safeKey = stripHtml(k).slice(0, 64);
      result[safeKey] = sanitizeMetadata(v);
    }
    return result;
  }
  return obj;
}

/**
 * Set safe JSON response headers.
 */
export function setJsonHeaders(response: Response): Response {
  response.headers.set('Content-Type', 'application/json; charset=utf-8');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return response;
}
