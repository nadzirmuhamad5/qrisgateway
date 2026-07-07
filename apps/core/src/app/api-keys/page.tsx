import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { ApiKeysManager } from '@/components/api-keys-manager';

export const dynamic = 'force-dynamic';

export default async function ApiKeysPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return <ApiKeysManager />;
}
