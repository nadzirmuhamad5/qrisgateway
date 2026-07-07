import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { TransactionsList } from '@/components/transactions-list';

export const dynamic = 'force-dynamic';

export default async function TransactionsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return <TransactionsList />;
}
