import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { MerchantsManager } from '@/components/merchants-manager';

export const dynamic = 'force-dynamic';

export default async function MerchantsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return <MerchantsManager />;
}
