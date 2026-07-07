import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { SettingsManager } from '@/components/settings-manager';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return <SettingsManager />;
}
