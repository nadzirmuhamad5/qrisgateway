/**
 * Admin session & auth helpers (cookie-based).
 * Uses Drizzle ORM.
 */

import { cookies } from 'next/headers';
import { db, schema, eq, isNull, and, gt } from '@/lib/db';
import { generateSessionId } from '@/lib/crypto';

const COOKIE_NAME = 'qris_admin_sid';
const CSRF_COOKIE_NAME = 'qris_csrf';
const SESSION_HOURS = 8;
const ROTATION_INTERVAL_MS = 30 * 60 * 1000; // rotate session every 30 min

export interface SessionUser {
  id: string;
  username: string;
  adminUserId: string;
  ipAddress: string | null;
}

export async function createSession(
  adminUserId: string,
  ipAddress: string | null,
  userAgent: string | null,
): Promise<{ sessionId: string; expiresAt: Date }> {
  const sessionId = generateSessionId();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600 * 1000);

  db.insert(schema.sessions)
    .values({
      id: sessionId,
      adminUserId,
      ipAddress,
      userAgent,
      expiresAt,
    })
    .run();

  return { sessionId, expiresAt };
}

export async function setSessionCookie(sessionId: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, sessionId, {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
  store.delete(CSRF_COOKIE_NAME);
}

/**
 * Get session user with IP binding check.
 * If session was created from IP A and request comes from IP B, reject.
 * Also implements session rotation: every 30 min, create new session ID.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const sessionId = store.get(COOKIE_NAME)?.value;
    if (!sessionId) return null;

    const requestIp = await getRequestIp();
    const now = new Date();

    // Look up session + admin in one query
    const rows = db
      .select({
        session: schema.sessions,
        admin: schema.adminUsers,
      })
      .from(schema.sessions)
      .innerJoin(schema.adminUsers, eq(schema.sessions.adminUserId, schema.adminUsers.id))
      .where(eq(schema.sessions.id, sessionId))
      .limit(1)
      .all();

    if (rows.length === 0) return null;
    const { session, admin } = rows[0];

    if (session.revokedAt) return null;
    if (session.expiresAt < now) return null;

    // IP binding (skip in dev where IP may change)
    if (process.env.NODE_ENV === 'production' && session.ipAddress && requestIp && session.ipAddress !== requestIp) {
      // Possible session hijack — revoke immediately
      console.warn(`[auth] Session IP mismatch for ${sessionId}: bound=${session.ipAddress} request=${requestIp}`);
      db.update(schema.sessions)
        .set({ revokedAt: now })
        .where(eq(schema.sessions.id, sessionId))
        .run();
      return null;
    }

    // Touch activity
    db.update(schema.sessions)
      .set({ lastActivityAt: now })
      .where(eq(schema.sessions.id, sessionId))
      .run();

    // Session rotation — if session is older than 30 min, rotate to new ID
    const sessionAgeMs = now.getTime() - session.createdAt.getTime();
    if (sessionAgeMs > ROTATION_INTERVAL_MS) {
      const newSessionId = generateSessionId();
      const newExpiresAt = new Date(now.getTime() + SESSION_HOURS * 3600 * 1000);

      db.transaction((tx) => {
        tx.insert(schema.sessions)
          .values({
            id: newSessionId,
            adminUserId: session.adminUserId,
            ipAddress: session.ipAddress,
            userAgent: session.userAgent,
            expiresAt: newExpiresAt,
            rotatedFrom: sessionId,
          })
          .run();
        tx.update(schema.sessions)
          .set({ revokedAt: now })
          .where(eq(schema.sessions.id, sessionId))
          .run();
      });

      try {
        await setSessionCookie(newSessionId, newExpiresAt);
      } catch {
        // Server Component context can't set cookies — rotation done in DB
      }
      return {
        id: newSessionId,
        username: admin.username,
        adminUserId: admin.id,
        ipAddress: requestIp,
      };
    }

    return {
      id: session.id,
      username: admin.username,
      adminUserId: admin.id,
      ipAddress: requestIp,
    };
  } catch (err) {
    console.error('[auth] getSessionUser failed:', err);
    return null;
  }
}

export async function revokeSession(sessionId: string): Promise<void> {
  db.update(schema.sessions)
    .set({ revokedAt: new Date() })
    .where(eq(schema.sessions.id, sessionId))
    .run();
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error('Unauthorized');
  }

  // Check IP whitelist (only in production, when enabled)
  const { requireIpWhitelisted } = await import('@/lib/security/ip-whitelist');
  await requireIpWhitelisted();

  return user;
}

/**
 * Get client IP from request headers (handles X-Forwarded-For, X-Real-IP).
 * Must be called from async context (Next.js 15+ headers() is async).
 */
export async function getRequestIp(): Promise<string | null> {
  try {
    const { headers } = await import('next/headers');
    const h = await headers();

    const forwarded = h.get('x-forwarded-for');
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }
    const realIp = h.get('x-real-ip');
    if (realIp) return realIp.trim();
    return null;
  } catch {
    return null;
  }
}
