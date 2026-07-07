import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AuditLogsViewer } from '@/components/audit-logs-viewer';

export const dynamic = 'force-dynamic';

export default async function AuditLogsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return <AuditLogsViewer />;
}
