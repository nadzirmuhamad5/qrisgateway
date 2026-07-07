import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { db, schema, eq, asc } from '@/lib/db';
import { TransactionDetail } from '@/components/transaction-detail';

export const dynamic = 'force-dynamic';

export default async function TransactionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const { id } = await params;

  const txRows = db
    .select()
    .from(schema.transactions)
    .where(eq(schema.transactions.id, id))
    .limit(1)
    .all();

  if (txRows.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Transaction not found</h1>
          <p className="text-sm text-gray-500 mt-2 font-mono">{id}</p>
        </div>
      </div>
    );
  }

  const tx = txRows[0];

  // Get webhook deliveries
  const deliveries = db
    .select()
    .from(schema.webhookDeliveries)
    .where(eq(schema.webhookDeliveries.transactionId, id))
    .orderBy(asc(schema.webhookDeliveries.sentAt))
    .all();

  // Get API key info
  const apiKeyRows = db
    .select({ label: schema.apiKeys.label, keyPrefix: schema.apiKeys.keyPrefix })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.id, tx.apiKeyId))
    .limit(1)
    .all();

  const apiKey = apiKeyRows[0] ?? { label: 'unknown', keyPrefix: 'unknown' };

  return (
    <TransactionDetail
      tx={{
        ...tx,
        paidAt: tx.paidAt,
        expiredAt: tx.expiredAt,
        apiKey,
        webhookDeliveries: deliveries.map((d) => ({
          id: d.id,
          event: d.event,
          attempt: d.attempt,
          isManual: d.isManual,
          status: d.status,
          statusCode: d.statusCode,
          responseBody: d.responseBody,
          sentAt: d.sentAt,
          deliveredAt: d.deliveredAt,
        })),
      }}
    />
  );
}
