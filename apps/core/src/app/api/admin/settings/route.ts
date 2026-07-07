/**
 * GET  /api/admin/settings — Get all settings.
 * POST /api/admin/settings — Update settings.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db, schema } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { getAllSettings, setSetting } from '@/lib/settings';
import { validate, updateSettingsSchema } from '@/lib/security/validation';
import { auditLog, AUDIT_ACTIONS } from '@/lib/security/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const settings = await getAllSettings();
  if (settings.webhook_secret) {
    settings.webhook_secret = settings.webhook_secret.slice(0, 6) + '***';
  }

  return NextResponse.json({ data: settings });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'Invalid JSON' }, { status: 400 });
  }

  // L2: Validate
  const validation = validate(updateSettingsSchema, body);
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, details: validation.details },
      { status: 400 },
    );
  }
  const input = validation.data;

  const beforeSettings = await getAllSettings();

  for (const [key, value] of Object.entries(input)) {
    // Skip masked webhook_secret
    if (key === 'webhook_secret' && value.includes('***')) continue;
    await setSetting(key, value, user.adminUserId);
  }

  // L5: Audit log
  await auditLog({
    adminUserId: user.adminUserId,
    action: AUDIT_ACTIONS.UPDATE_SETTINGS,
    targetType: 'setting',
    details: { changed: Object.keys(input), ip: user.ipAddress },
  });

  const afterSettings = await getAllSettings();
  if (afterSettings.webhook_secret) {
    afterSettings.webhook_secret = afterSettings.webhook_secret.slice(0, 6) + '***';
  }

  return NextResponse.json({ ok: true, data: afterSettings });
}
