/**
 * POST /api/admin/login — Admin login with rate limit lockout + audit log.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema, eq } from '@/lib/db';
import { verifyPassword } from '@/lib/crypto';
import { createSession, setSessionCookie, getRequestIp } from '@/lib/auth';
import { validate, loginSchema } from '@/lib/security/validation';
import { checkAdminLoginRateLimit } from '@/lib/security/rate-limit';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';
import { issueCsrfToken } from '@/lib/security/csrf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  // L3: Rate limit per IP (10 attempts per hour)
  const ip = (await getRequestIp()) ?? 'unknown';
  const ipRate = checkAdminLoginRateLimit(ip);
  if (!ipRate.allowed) {
    return NextResponse.json(
      {
        error: 'rate_limited',
        message: 'Too many login attempts from this IP. Try again later.',
      },
      {
        status: 429,
        headers: { 'Retry-After': Math.ceil(ipRate.resetMs / 1000).toString() },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'Invalid JSON' }, { status: 400 });
  }

  // L2: Validate input
  const validation = validate(loginSchema, body);
  if (!validation.success) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Username and password required' },
      { status: 400 },
    );
  }
  const { username, password } = validation.data;

  const adminRows = db
    .select()
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.username, username))
    .limit(1)
    .all();

  if (adminRows.length === 0) {
    await auditLog({
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      targetType: 'admin_user',
      targetId: username,
      details: { reason: 'user_not_found', ip },
    });
    return NextResponse.json(
      { error: 'invalid_credentials', message: 'Invalid username or password' },
      { status: 401 },
    );
  }

  const admin = adminRows[0];

  // Check lockout
  if (admin.lockedUntil && admin.lockedUntil > new Date()) {
    await auditLog({
      adminUserId: admin.id,
      action: AUDIT_ACTIONS.SESSION_LOCKED,
      targetType: 'admin_user',
      targetId: admin.id,
      details: { lockedUntil: admin.lockedUntil.toISOString(), ip },
    });
    return NextResponse.json(
      {
        error: 'locked',
        message: 'Account locked. Try again later.',
        lockedUntil: admin.lockedUntil.toISOString(),
      },
      { status: 423 },
    );
  }

  // Verify password
  const valid = verifyPassword(password, {
    hash: admin.passwordHash,
    salt: admin.salt,
    n: admin.scryptN,
    r: admin.scryptR,
    p: admin.scryptP,
    dklen: admin.scryptDklen,
  });

  if (!valid) {
    const newFailedAttempts = admin.failedAttempts + 1;
    const shouldLock = newFailedAttempts >= MAX_ATTEMPTS;
    const lockedUntil = shouldLock ? new Date(Date.now() + LOCKOUT_MS) : null;

    db.update(schema.adminUsers)
      .set({ failedAttempts: newFailedAttempts, lockedUntil, updatedAt: new Date() })
      .where(eq(schema.adminUsers.id, admin.id))
      .run();

    await auditLog({
      adminUserId: admin.id,
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      targetType: 'admin_user',
      targetId: admin.id,
      details: { reason: 'wrong_password', attempts: newFailedAttempts, locked: shouldLock, ip },
    });

    if (shouldLock) {
      return NextResponse.json(
        {
          error: 'locked',
          message: `Account locked after ${MAX_ATTEMPTS} failed attempts.`,
          lockedUntil: lockedUntil!.toISOString(),
        },
        { status: 423 },
      );
    }

    const attemptsLeft = MAX_ATTEMPTS - newFailedAttempts;
    return NextResponse.json(
      {
        error: 'invalid_credentials',
        message: 'Invalid username or password',
        attemptsLeft,
      },
      { status: 401 },
    );
  }

  // Success — reset failed attempts
  db.update(schema.adminUsers)
    .set({ failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.adminUsers.id, admin.id))
    .run();

  const { sessionId, expiresAt } = await createSession(admin.id, ip, request.headers.get('user-agent'));
  await setSessionCookie(sessionId, expiresAt);

  // Issue CSRF token (L4)
  await issueCsrfToken();

  await auditLog({
    adminUserId: admin.id,
    action: AUDIT_ACTIONS.LOGIN_SUCCESS,
    targetType: 'admin_user',
    targetId: admin.id,
    details: { ip, sessionId },
  });

  return NextResponse.json({
    ok: true,
    user: { id: admin.id, username: admin.username },
  });
}
