# API Reference — QRIS Gateway

Base URL: `http://localhost:3000` (dev) or `https://your-app.vercel.app` (prod)

## Authentication

### API Key (for REST API)

All `/api/payment*` and `/api/payments` endpoints require header:

```
X-API-Key: ak_<32 hex chars>
```

API keys are SHA-256 hashed at rest. Generate via panel (`/api-keys`) or script (`scripts/seed-admin.cjs`).

### Session Cookie (for Admin API)

All `/api/admin/*` endpoints (except `/login`) require session cookie:

```
Cookie: qris_admin_sid=<base64url>
```

Obtained via `POST /api/admin/login`.

---

## Public API

### POST /api/payment — Create Transaction

Create a new QRIS transaction.

**Request:**
```http
POST /api/payment
X-API-Key: ak_xxx
Content-Type: application/json

{
  "amount": 50000,
  "mode": "server",
  "customer_ref": "cust_001",
  "metadata": {"product": "Premium"},
  "expires_in_seconds": 900
}
```

**Parameters:**

| Field | Type | Required | Default | Description |
|-------|------|----------|---------|-------------|
| `amount` | integer | ✅ | — | Amount in IDR (1000–10,000,000) |
| `mode` | string | ✅ | — | `"client"` (no unique code) or `"server"` (auto 0–999) |
| `customer_ref` | string | ❌ | null | External reference (max 64 chars, alphanumeric + `_` `-`) |
| `metadata` | object | ❌ | null | Custom metadata (max 2KB JSON) |
| `expires_in_seconds` | integer | ❌ | 900 | Expiry in seconds (60–3600) |

**Response 200:**
```json
{
  "id": "01KWH3J0DYR6WFR3ZMJPKSSYYE",
  "amountBase": 50000,
  "uniqueCode": 0,
  "amountTotal": 50000,
  "mode": "server",
  "status": "pending",
  "qrisString": "0002010102122667...",
  "qrisPngUrl": "http://localhost:3000/api/payment/01KWH3J0.../qris.png",
  "customerRef": "cust_001",
  "metadata": {"product": "Premium"},
  "createdAt": "2026-07-02T10:00:00.000Z",
  "expiresAt": "2026-07-02T10:15:00.000Z"
}
```

**Errors:**

| HTTP | Code | Description |
|------|------|-------------|
| 400 | `validation_failed` | Invalid amount/mode/customer_ref/metadata |
| 401 | `missing_or_invalid_api_key` | No/invalid API key |
| 409 | `unique_code_exhausted` | All codes 0–999 in use (server mode) |
| 500 | `qris_generation_failed` | Static QRIS template not configured |

---

### GET /api/payment/:id — Get Transaction Detail

**Response 200:**
```json
{
  "id": "01KWH3J0...",
  "amountBase": 50000,
  "uniqueCode": 0,
  "amountTotal": 50000,
  "mode": "server",
  "status": "pending",
  "qrisString": "00020101...",
  "customerRef": "cust_001",
  "metadata": {"product": "Premium"},
  "createdAt": "2026-07-02T10:00:00.000Z",
  "expiresAt": "2026-07-02T10:15:00.000Z",
  "paidAt": null,
  "expiredAt": null,
  "settlement": null,
  "webhookDeliveries": []
}
```

**Settlement object** (when status=paid):
```json
{
  "mutationId": "MUT-987654",
  "matchedAmount": 50000,
  "matchedAt": "2026-07-02T10:05:00.000Z"
}
```

---

### GET /api/payment/:id/qris.png — Download QRIS PNG

Returns `image/png` (360×360, error correction level M).

```bash
curl http://localhost:3000/api/payment/01KWH3J0.../qris.png \
  -H "X-API-Key: ak_xxx" \
  -o qris.png
```

---

### GET /api/payments — List Pending Transactions

**Query Parameters:**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | integer | 50 | Items per page (1–200) |
| `offset` | integer | 0 | Pagination offset |

**Response 200:**
```json
{
  "data": [
    {
      "id": "01KWH3J0...",
      "amountTotal": 50000,
      "status": "pending",
      "customerRef": "cust_001",
      "expiresAt": "2026-07-02T10:15:00.000Z",
      "createdAt": "2026-07-02T10:00:00.000Z"
    }
  ],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "total": 8
  }
}
```

---

### GET /api/health — Health Check

No auth required.

```json
{
  "status": "ok",
  "db": "ok",
  "pending_count": 8,
  "uptime_seconds": 3600,
  "timestamp": "2026-07-02T10:00:00.000Z",
  "secrets_validated": true
}
```

---

## Admin API

### POST /api/admin/login

**Request:**
```json
{
  "username": "admin",
  "password": "Preview123!"
}
```

**Response 200:**
```json
{
  "ok": true,
  "user": {
    "id": "admin-xxx",
    "username": "admin"
  }
}
```

Sets cookie: `qris_admin_sid=<session_id>`

**Rate limit:** 10 attempts per hour per IP. After 5 failed attempts, account locked for 15 minutes.

---

### GET /api/admin/dashboard-stats

```json
{
  "pending": 8,
  "paid24h": 5,
  "expired24h": 2,
  "volume24h": 250000
}
```

---

### GET /api/admin/transactions

**Query Parameters:**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | integer | 50 | Max 200 |
| `offset` | integer | 0 | — |
| `status` | string | all | `pending`, `paid`, `expired`, or `all` |
| `search` | string | — | Search ID or customer_ref |
| `customerRef` | string | — | Filter by customer_ref (substring) |
| `minAmount` | integer | — | Min amount_total |
| `maxAmount` | integer | — | Max amount_total |
| `startDate` | date | — | Created after (ISO date) |
| `endDate` | date | — | Created before (ISO date) |

---

### GET /api/admin/transactions/export

Export filtered transactions as CSV.

**Response:** `text/csv` with BOM UTF-8, `Content-Disposition: attachment; filename="transactions-YYYY-MM-DD.csv"`

**Columns:** ID, Amount Base, Unique Code, Amount Total, Mode, Status, Customer Ref, Created At, Expires At, Paid At, Expired At, Matched Mutation ID, Matched Amount, API Key Label

---

### GET /api/admin/transactions/export-excel

Export filtered transactions as .xlsx.

**Response:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`

Features: Frozen header, auto-filter, bold header, number format for amounts.

---

### GET /api/admin/transactions/:id/webhooks

Get webhook delivery history for a transaction.

**Response:**
```json
{
  "transaction": {"id": "01KWH3J0...", "status": "paid"},
  "summary": {
    "totalAttempts": 3,
    "successCount": 1,
    "failedCount": 2,
    "pendingCount": 0,
    "manualCount": 1,
    "autoCount": 2,
    "lastAttempt": {...},
    "firstSuccess": {...}
  },
  "deliveries": [...]
}
```

---

### GET /api/admin/audit-logs

**Query Parameters:**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | integer | 50 | Max 200 |
| `offset` | integer | 0 | — |
| `action` | string | — | Filter by action (e.g., `login_success`) |
| `targetType` | string | — | Filter by target type |
| `adminUserId` | string | — | Filter by admin user |

**Available actions:** `login_success`, `login_failed`, `logout`, `create_transaction`, `resend_webhook`, `create_api_key`, `revoke_api_key`, `update_settings`, `session_locked`, `purge_audit_logs`

---

### GET /api/admin/audit-logs/retention

Get retention stats.

```json
{
  "data": {
    "total": 134,
    "last7Days": 134,
    "last30Days": 134,
    "last90Days": 134,
    "olderThan90Days": 0,
    "retentionDays": 90
  }
}
```

---

### POST /api/admin/audit-logs/retention

Trigger manual purge of audit logs older than retention period.

**Response:**
```json
{
  "ok": true,
  "deleted": 0,
  "retentionDays": 90,
  "cutoffDate": "2026-04-03T10:00:00.000Z"
}
```

---

### POST /api/admin/webhook/resend

Manually resend webhook for a transaction.

**Request:**
```json
{
  "transactionId": "01KWH3J0...",
  "event": "paid"
}
```

---

### GET /api/admin/sse — Server-Sent Events

Real-time stats stream. Auto-reconnect on close.

**Events:**
- `connected` — initial hello
- `stats` — dashboard stats every 5 seconds
- `heartbeat` — keep-alive every 15 seconds
- `close` — auto-close after 25 seconds (Vercel limit), `retry: true`

**Client example:**
```javascript
const es = new EventSource('/api/admin/sse');
es.addEventListener('stats', (e) => {
  const data = JSON.parse(e.data);
  console.log('Pending:', data.pending);
});
```

---

## Webhook (Outbound)

Sent to URL configured in Settings when transaction status changes.

### Events

| Event | Trigger |
|-------|---------|
| `paid` | Payment detected via GoPay mutation |
| `expired` | Transaction passed expiry without payment |

### Headers

```
X-Event: paid
X-Signature: <hex HMAC-SHA256(secret, body)>
X-Delivery-Id: <ULID>
X-Attempt: 1
Content-Type: application/json
User-Agent: QRIS-Gateway/1.0
```

### Payload (paid)

```json
{
  "event": "paid",
  "transaction_id": "01KWH3J0...",
  "amount_base": 50000,
  "unique_code": 0,
  "amount_total": 50000,
  "mode": "server",
  "customer_ref": "cust_001",
  "metadata": {"product": "Premium"},
  "paid_at": "2026-07-02T10:05:00.000Z",
  "settlement": {
    "mutation_id": "MUT-987654",
    "matched_amount": 50000
  },
  "delivery_id": "WD-001",
  "attempt": 1
}
```

### Retry Policy

- Max 5 attempts
- Backoff: 1s, 4s, 16s, 64s, 60s (capped)
- Retry if HTTP status ≥ 400 or timeout (10s)
- Success if HTTP status 2xx

### Verify Signature (Node.js)

```javascript
const crypto = require('crypto');

app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const signature = req.headers['x-signature'];
  const expected = crypto
    .createHmac('sha256', process.env.WEBHOOK_SECRET)
    .update(req.body)
    .digest('hex');

  if (!crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected)
  )) {
    return res.status(401).send('invalid signature');
  }

  const payload = JSON.parse(req.body);
  // Process...
  res.status(200).send('ok');
});
```

### Verify Signature (PHP)

```php
<?php
$raw = file_get_contents('php://input');
$signature = $_SERVER['HTTP_X_SIGNATURE'];
$expected = hash_hmac('sha256', $raw, getenv('WEBHOOK_SECRET'));
if (!hash_equals($expected, $signature)) {
    http_response_code(401);
    exit('invalid signature');
}
$payload = json_decode($raw, true);
// Process...
http_response_code(200);
```

### Verify Signature (Python)

```python
import hmac, hashlib, json
from fastapi import FastAPI, Request, HTTPException

app = FastAPI()
SECRET = os.environ['WEBHOOK_SECRET'].encode()

@app.post('/webhook')
async def webhook(request: Request):
    raw = await request.body()
    signature = request.headers.get('x-signature', '')
    expected = hmac.new(SECRET, raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(signature, expected):
        raise HTTPException(401, 'invalid signature')
    payload = json.loads(raw)
    # Process...
    return {'status': 'ok'}
```

---

## Cron Job

### POST /api/cron/poll

Called by Vercel Cron every minute. Auth via `Authorization: Bearer $CRON_SECRET`.

**Tasks:**
1. Purge audit logs > 90 days
2. Mark expired transactions
3. Poll GoPay mutations for payment detection
4. Retry failed webhook deliveries

**Response:**
```json
{
  "ok": true,
  "stats": {
    "expiredMarked": 0,
    "mutationsFetched": 0,
    "paidMatched": 0,
    "webhooksDispatched": 0,
    "webhooksRetried": 0,
    "auditLogsPurged": 0,
    "errors": []
  },
  "timestamp": "2026-07-02T10:00:00.000Z"
}
```
