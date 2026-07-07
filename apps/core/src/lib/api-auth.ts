/**
 * API key authentication for REST API routes.
 * Uses Drizzle ORM.
 */

import { headers } from 'next/headers';
import { db, schema, eq, isNull } from '@/lib/db';
import { hashApiKey } from '@/lib/crypto';

export interface AuthenticatedKey {
  id: string;
  label: string;
  keyPrefix: string;
  scopes: string[];
  merchantId: string | null;
}

export async function authenticateApiKey(): Promise<AuthenticatedKey | null> {
  const h = await headers();
  const header = h.get('x-api-key');
  if (!header || !header.startsWith('ak_')) return null;

  const keyHash = hashApiKey(header);

  // Lookup: hash matches AND not revoked
  const rows = db
    .select()
    .from(schema.apiKeys)
    .where(and(eq(schema.apiKeys.keyHash, keyHash), isNull(schema.apiKeys.revokedAt)))
    .limit(1)
    .all();

  if (rows.length === 0) return null;
  const apiKey = rows[0];

  // Touch last used (fire and forget)
  db.update(schema.apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(schema.apiKeys.id, apiKey.id))
    .run();

  return {
    id: apiKey.id,
    label: apiKey.label,
    keyPrefix: apiKey.keyPrefix,
    scopes: apiKey.scopes.split(',').filter(Boolean),
    merchantId: apiKey.merchantId ?? null,
  };
}

// Import "and" locally to avoid circular dependency warning
import { and } from 'drizzle-orm';

export async function requireApiKey(): Promise<AuthenticatedKey> {
  const key = await authenticateApiKey();
  if (!key) {
    throw new ApiAuthError(401, 'missing_or_invalid_api_key', 'Valid X-API-Key header is required');
  }
  return key;
}

export class ApiAuthError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function apiError(
  statusCode: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
) {
  return Response.json(
    { error: code, message, ...(details ? { details } : {}) },
    { status: statusCode },
  );
}
