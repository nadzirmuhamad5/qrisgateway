/**
 * GoPay Merchant API client — fetch mutations for payment detection.
 * Uses native fetch. Tokens encrypted at rest.
 * Uses Drizzle ORM.
 */

import { db, schema, eq } from '@/lib/db';
import { aesDecrypt, aesEncrypt, getGoPayEncryptionKey } from '@/lib/crypto';

export interface GoPayMutation {
  id: string;
  amount: number;
  type: 'credit' | 'debit';
  description: string | null;
  reference: string | null;
  timestamp: number;
}

export interface ListMutationsResult {
  mutations: GoPayMutation[];
  nextCursor: number | null;
  hasMore: boolean;
}

export class GoPayClient {
  private accessTokenCache: string | null = null;
  private tokenCachedAt: number = 0;

  constructor(
    private readonly baseUrl: string = process.env.GOPAY_BASE_URL ?? 'https://api.merchant.gobiz.go.id',
    private readonly timeoutMs: number = parseInt(process.env.GOPAY_API_TIMEOUT ?? '10000', 10),
  ) {}

  private getAccessToken(): string | null {
    if (this.accessTokenCache && Date.now() - this.tokenCachedAt < 30000) {
      return this.accessTokenCache;
    }

    const rows = db
      .select()
      .from(schema.goPayTokens)
      .where(eq(schema.goPayTokens.tokenType, 'access'))
      .limit(1)
      .all();
    if (rows.length === 0) return null;

    const token = rows[0];
    try {
      const plaintext = aesDecrypt(
        {
          ciphertext: Buffer.from(token.ciphertext),
          iv: Buffer.from(token.iv),
          tag: Buffer.from(token.tag),
        },
        getGoPayEncryptionKey(),
      );
      this.accessTokenCache = plaintext;
      this.tokenCachedAt = Date.now();
      return plaintext;
    } catch (err) {
      console.error('Failed to decrypt GoPay access token:', err);
      return null;
    }
  }

  async storeAccessToken(plaintext: string, expiresAt: Date | null): Promise<void> {
    const encrypted = aesEncrypt(plaintext, getGoPayEncryptionKey());

    // Delete existing then insert (SQLite UPSERT for unique token_type)
    db.transaction((tx) => {
      tx.delete(schema.goPayTokens).where(eq(schema.goPayTokens.tokenType, 'access')).run();
      tx.insert(schema.goPayTokens)
        .values({
          id: 'gpt-' + Math.random().toString(36).slice(2),
          tokenType: 'access',
          ciphertext: Buffer.from(encrypted.ciphertext),
          iv: Buffer.from(encrypted.iv),
          tag: Buffer.from(encrypted.tag),
          expiresAt,
        })
        .run();
    });
    this.accessTokenCache = null;
  }

  async listMutations(input: { since?: number; limit?: number } = {}): Promise<ListMutationsResult> {
    const accessToken = this.getAccessToken();
    if (!accessToken) {
      throw new Error('GoPay access token not configured. Set via Settings page.');
    }

    const url = new URL('/v1/account/transactions', this.baseUrl);
    if (input.since) url.searchParams.set('since', input.since.toString());
    if (input.limit) url.searchParams.set('limit', (input.limit ?? 50).toString());
    url.searchParams.set('type', 'credit');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'User-Agent': 'QRIS-Gateway/1.0',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(`GoPay API ${response.status}: ${body}`);
      }

      const data = (await response.json()) as {
        transactions?: Array<{
          id: string;
          amount: { value: string; currency: string };
          type: string;
          description?: string;
          reference?: string;
          created_at: string;
        }>;
        next_cursor?: string | null;
      };

      const mutations: GoPayMutation[] = (data.transactions ?? []).map((t) => ({
        id: t.id,
        amount: parseFloat(t.amount.value),
        type: t.type === 'credit' ? 'credit' : 'debit',
        description: t.description ?? null,
        reference: t.reference ?? null,
        timestamp: Math.floor(new Date(t.created_at).getTime() / 1000),
      }));

      return {
        mutations,
        nextCursor: data.next_cursor ? parseInt(data.next_cursor, 10) : null,
        hasMore: data.next_cursor != null,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.listMutations({ limit: 1 });
      return true;
    } catch {
      return false;
    }
  }
}

let clientInstance: GoPayClient | null = null;
export function getGoPayClient(): GoPayClient {
  if (!clientInstance) {
    clientInstance = new GoPayClient();
  }
  return clientInstance;
}
