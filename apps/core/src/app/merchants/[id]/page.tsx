import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { MerchantDetail } from '@/components/merchant-detail';

export const dynamic = 'force-dynamic';

export default async function MerchantDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const { id } = await params;
  return <MerchantDetail merchantId={id} />;
}
