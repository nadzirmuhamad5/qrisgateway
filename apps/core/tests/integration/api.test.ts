/**
 * Integration tests for API routes.
 * Uses real Drizzle DB (test.db) seeded with sample data.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { POST as createPayment } from '../../src/app/api/payment/route';
import { GET as getPayment } from '../../src/app/api/payment/[id]/route';
import { GET as listPayments } from '../../src/app/api/payments/route';
import { GET as getHealth } from '../../src/app/api/health/route';
import { POST as login } from '../../src/app/api/admin/login/route';
import { db, schema } from '../../db';
import { hashApiKey, hashPassword } from '../../src/lib/crypto';
import { eq } from 'drizzle-orm';

// Use standard Request — Next.js route handlers accept it
type Req = Request;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRequest(url: string, init: RequestInit = {}): Request {
  const req = new Request(`http://localhost:3000${url}`, init);
  // Sync request headers to mock headers() store
  const headersObj = (init.headers as Record<string, string>) || {};
  for (const [k, v] of Object.entries(headersObj)) {
    (globalThis as any).__setMockHeader?.(k, v);
  }
  return req;
}

function makeJsonRequest(url: string, method: string, body: unknown, headers: Record<string, string> = {}): Request {
  return makeRequest(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// Test setup
// ---------------------------------------------------------------------------

const TEST_API_KEY = 'ak_test1234567890abcdef1234567890ab';
const TEST_ADMIN_USER = 'testadmin';
const TEST_ADMIN_PASSWORD = 'TestPass123!';

beforeAll(async () => {
  // Seed test admin
  const existing = db.select().from(schema.adminUsers).where(eq(schema.adminUsers.username, TEST_ADMIN_USER)).all();
  if (existing.length === 0) {
    const { hash, salt } = hashPassword(TEST_ADMIN_PASSWORD, { n: 16384, r: 8, p: 1, dklen: 32 });
    db.insert(schema.adminUsers).values({
      id: 'admin-test-1',
      username: TEST_ADMIN_USER,
      passwordHash: hash,
      salt,
      scryptN: 16384,
      scryptR: 8,
      scryptP: 1,
      scryptDklen: 32,
    }).run();
  }

  // Seed test API key
  const existingKey = db.select().from(schema.apiKeys).where(eq(schema.apiKeys.keyHash, hashApiKey(TEST_API_KEY))).all();
  if (existingKey.length === 0) {
    const admin = db.select().from(schema.adminUsers).where(eq(schema.adminUsers.username, TEST_ADMIN_USER)).all()[0];
    db.insert(schema.apiKeys).values({
      id: 'key-test-1',
      label: 'Test Key',
      keyHash: hashApiKey(TEST_API_KEY),
      keyPrefix: TEST_API_KEY.slice(0, 8),
      scopes: 'payment',
      createdBy: admin.id,
    }).run();
  }

  // Seed settings (QRIS template)
  db.insert(schema.settings)
    .values({
      key: 'static_qris',
      value: '00020101021226670016ID.CO.QRIS.WWW01189360092800123456780215ID10234567890110303UMI51440014ID.CO.QRIS.WWW0215202401011000000000IDR5204599953033605802ID5911MockMerchant6007Jakarta61051234063AABB',
      valueType: 'string',
      description: 'Test QRIS template',
    })
    .onConflictDoNothing()
    .run();
});

afterAll(() => {
  // Cleanup test transactions
  db.delete(schema.transactions).where(eq(schema.transactions.apiKeyId, 'key-test-1')).run();
});

// ---------------------------------------------------------------------------
// /api/health
// ---------------------------------------------------------------------------

describe('GET /api/health', () => {
  it('should return 200 with status ok', async () => {
    const request = makeRequest('/api/health');
    const response = await getHealth(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.status).toBe('ok');
    expect(data.db).toBe('ok');
    expect(data.pending_count).toBeGreaterThanOrEqual(0);
    // secrets_validated may be false in test env (env vars set by vitest setup
    // may not match production regex patterns). Just verify the field exists.
    expect(typeof data.secrets_validated).toBe('boolean');
  });
});

// ---------------------------------------------------------------------------
// POST /api/payment
// ---------------------------------------------------------------------------

describe('POST /api/payment', () => {
  it('should create transaction with valid API key (server mode)', async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 50000, mode: 'server', customer_ref: 'TEST-001' },
      { 'X-API-Key': TEST_API_KEY },
    );

    const response = await createPayment(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.id).toMatch(/^[A-Z0-9]+$/);
    expect(data.amountBase).toBe(50000);
    expect(data.uniqueCode).toBeGreaterThanOrEqual(0);
    expect(data.uniqueCode).toBeLessThanOrEqual(999);
    expect(data.amountTotal).toBe(50000 + data.uniqueCode);
    expect(data.mode).toBe('server');
    expect(data.status).toBe('pending');
    expect(data.qrisString).toMatch(/^00020101/);
    expect(data.qrisPngUrl).toMatch(/\/api\/payment\/.+\/qris\.png$/);
  });

  it('should create transaction with valid API key (client mode)', async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 75000, mode: 'client' },
      { 'X-API-Key': TEST_API_KEY },
    );

    const response = await createPayment(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.amountTotal).toBe(75000);
    expect(data.uniqueCode).toBeNull();
    expect(data.mode).toBe('client');
  });

  it('should reject missing API key', async () => {
    const request = makeJsonRequest('/api/payment', 'POST', { amount: 50000, mode: 'server' });
    const response = await createPayment(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('missing_or_invalid_api_key');
  });

  it('should reject invalid API key', async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 50000, mode: 'server' },
      { 'X-API-Key': 'ak_invalid1234567890abcdef1234567890' },
    );
    const response = await createPayment(request);
    expect(response.status).toBe(401);
  });

  it('should reject amount below minimum', async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 999, mode: 'server' },
      { 'X-API-Key': TEST_API_KEY },
    );
    const response = await createPayment(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('validation_failed');
  });

  it('should reject amount above maximum', async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 10_000_001, mode: 'server' },
      { 'X-API-Key': TEST_API_KEY },
    );
    const response = await createPayment(request);
    expect(response.status).toBe(400);
  });

  it('should reject invalid mode', async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 50000, mode: 'invalid' },
      { 'X-API-Key': TEST_API_KEY },
    );
    const response = await createPayment(request);
    expect(response.status).toBe(400);
  });

  it('should reject unknown fields (strict mode)', async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 50000, mode: 'server', hack: 'xss' },
      { 'X-API-Key': TEST_API_KEY },
    );
    const response = await createPayment(request);
    expect(response.status).toBe(400);
  });

  it('should reject malformed JSON', async () => {
    const request = makeRequest('/api/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': TEST_API_KEY },
      body: 'not-json{',
    });
    const response = await createPayment(request);
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBe('invalid_json');
  });
});

// ---------------------------------------------------------------------------
// GET /api/payment/[id]
// ---------------------------------------------------------------------------

describe('GET /api/payment/[id]', () => {
  let createdTxId: string;

  beforeAll(async () => {
    const request = makeJsonRequest(
      '/api/payment',
      'POST',
      { amount: 60000, mode: 'server', customer_ref: 'DETAIL-TEST' },
      { 'X-API-Key': TEST_API_KEY },
    );
    const response = await createPayment(request);
    const data = await response.json();
    createdTxId = data.id;
  });

  it('should return transaction detail', async () => {
    const request = makeRequest(`/api/payment/${createdTxId}`, {
      headers: { 'X-API-Key': TEST_API_KEY },
    });
    const response = await getPayment(request, { params: Promise.resolve({ id: createdTxId }) });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.id).toBe(createdTxId);
    expect(data.amountBase).toBe(60000);
    expect(data.status).toBe('pending');
    expect(data.webhookDeliveries).toEqual([]);
  });

  it('should return 404 for non-existent ID', async () => {
    const request = makeRequest('/api/payment/01NONEXISTENTID1234567890', {
      headers: { 'X-API-Key': TEST_API_KEY },
    });
    const response = await getPayment(request, { params: Promise.resolve({ id: '01NONEXISTENTID1234567890' }) });
    expect(response.status).toBe(404);
  });

  it('should reject invalid ID format', async () => {
    const request = makeRequest('/api/payment/!@#$', {
      headers: { 'X-API-Key': TEST_API_KEY },
    });
    const response = await getPayment(request, { params: Promise.resolve({ id: '!@#$' }) });
    expect(response.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// GET /api/payments
// ---------------------------------------------------------------------------

describe('GET /api/payments', () => {
  it('should list pending transactions with pagination', async () => {
    const request = makeRequest('/api/payments?limit=10&offset=0', {
      headers: { 'X-API-Key': TEST_API_KEY },
    });
    const response = await listPayments(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(Array.isArray(data.data)).toBe(true);
    expect(data.pagination).toBeDefined();
    expect(data.pagination.limit).toBe(10);
    expect(data.pagination.offset).toBe(0);
    expect(typeof data.pagination.total).toBe('number');
  });

  it('should apply defaults for missing pagination', async () => {
    const request = makeRequest('/api/payments', {
      headers: { 'X-API-Key': TEST_API_KEY },
    });
    const response = await listPayments(request);
    const data = await response.json();

    expect(data.pagination.limit).toBe(50);
    expect(data.pagination.offset).toBe(0);
  });

  it('should reject limit > 200', async () => {
    const request = makeRequest('/api/payments?limit=500', {
      headers: { 'X-API-Key': TEST_API_KEY },
    });
    const response = await listPayments(request);
    expect(response.status).toBe(400);
  });

  it('should reject negative offset', async () => {
    const request = makeRequest('/api/payments?offset=-1', {
      headers: { 'X-API-Key': TEST_API_KEY },
    });
    const response = await listPayments(request);
    expect(response.status).toBe(400);
  });

  it('should reject missing API key', async () => {
    const request = makeRequest('/api/payments');
    const response = await listPayments(request);
    expect(response.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// POST /api/admin/login
// ---------------------------------------------------------------------------

describe('POST /api/admin/login', () => {
  it('should succeed with correct credentials', async () => {
    const request = makeJsonRequest('/api/admin/login', 'POST', {
      username: TEST_ADMIN_USER,
      password: TEST_ADMIN_PASSWORD,
    });
    const response = await login(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.user.username).toBe(TEST_ADMIN_USER);
    // Note: Set-Cookie header is set via mock cookies() in vitest setup,
    // not via Response.headers. So we verify the response body instead.
    expect(data.user.id).toBeDefined();
  });

  it('should reject wrong password', async () => {
    const request = makeJsonRequest('/api/admin/login', 'POST', {
      username: TEST_ADMIN_USER,
      password: 'wrong',
    });
    const response = await login(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('invalid_credentials');
    expect(data.attemptsLeft).toBeGreaterThan(0);
  });

  it('should reject non-existent user', async () => {
    const request = makeJsonRequest('/api/admin/login', 'POST', {
      username: 'nobody',
      password: 'whatever',
    });
    const response = await login(request);
    expect(response.status).toBe(401);
  });

  it('should reject empty username', async () => {
    const request = makeJsonRequest('/api/admin/login', 'POST', {
      username: '',
      password: 'pass',
    });
    const response = await login(request);
    expect(response.status).toBe(400);
  });

  it('should reject malformed JSON', async () => {
    const request = makeRequest('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json{',
    });
    const response = await login(request);
    expect(response.status).toBe(400);
  });
});
