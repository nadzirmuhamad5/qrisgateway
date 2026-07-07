/**
 * GET /api/admin/sse — Server-Sent Events for real-time updates.
 *
 * Streams events to admin dashboard:
 * - stats: dashboard stats every 5 seconds
 * - transaction: new/updated transaction events
 * - heartbeat: keep-alive every 15 seconds
 *
 * Note: Vercel serverless functions have a 25-second timeout on Hobby plan.
 * For production real-time, use Vercel's Edge Runtime or Pusher/Ably.
 */

import { NextRequest } from 'next/server';
import { db, schema, count, eq } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { getSettingInt } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEARTBEAT_INTERVAL_MS = 15_000;
const STATS_INTERVAL_MS = 5_000;
const MAX_CONNECTION_MS = 25_000; // Vercel Hobby plan limit

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const heartbeatSec = await getSettingInt('sse_heartbeat_sec', 15);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      let isClosed = false;

      const send = (event: string, data: unknown) => {
        if (isClosed) return;
        const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          isClosed = true;
        }
      };

      // Initial hello
      send('connected', { message: 'SSE connected', time: new Date().toISOString() });

      // Send stats immediately
      const sendStats = () => {
        if (isClosed) return;
        try {
          const pendingCount = db
            .select({ count: count() })
            .from(schema.transactions)
            .where(eq(schema.transactions.status, 'pending'))
            .all()[0]?.count ?? 0;

          const now = new Date();
          const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);

          const paidCount = db
            .select({ count: count() })
            .from(schema.transactions)
            .where(eq(schema.transactions.status, 'paid'))
            .all()[0]?.count ?? 0;

          const expiredCount = db
            .select({ count: count() })
            .from(schema.transactions)
            .where(eq(schema.transactions.status, 'expired'))
            .all()[0]?.count ?? 0;

          send('stats', {
            pending: pendingCount,
            paid24h: paidCount,
            expired24h: expiredCount,
            timestamp: now.toISOString(),
          });
        } catch (err) {
          console.error('[SSE] stats error:', err);
        }
      };

      sendStats();

      const statsInterval = setInterval(sendStats, STATS_INTERVAL_MS);

      const heartbeatInterval = setInterval(() => {
        if (isClosed) return;
        send('heartbeat', { time: new Date().toISOString() });
      }, Math.max(1000, heartbeatSec * 1000));

      // Auto-close after MAX_CONNECTION_MS (Vercel limit)
      const maxTimeout = setTimeout(() => {
        send('close', { reason: 'max_connection_time', retry: true });
        clearInterval(statsInterval);
        clearInterval(heartbeatInterval);
        try {
          controller.close();
        } catch {}
        isClosed = true;
      }, MAX_CONNECTION_MS);

      // Handle client disconnect
      request.signal?.addEventListener('abort', () => {
        isClosed = true;
        clearInterval(statsInterval);
        clearInterval(heartbeatInterval);
        clearTimeout(maxTimeout);
        try {
          controller.close();
        } catch {}
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable Nginx buffering
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
