import { notFound } from 'next/navigation';
import { db, schema, eq } from '@/lib/db';
import { PaymentClient } from './payment-client';

export const dynamic = 'force-dynamic';

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const rows = db.select().from(schema.transactions).where(eq(schema.transactions.id, id)).limit(1).all();
  if (rows.length === 0) notFound();
  const tx = rows[0];

  // Get merchant branding if applicable
  let branding = { logoUrl: null as string | null, primaryColor: '#000000' };
  if (tx.merchantId) {
    const brandRows = db.select()
      .from(schema.merchantBranding)
      .where(eq(schema.merchantBranding.merchantId, tx.merchantId))
      .limit(1)
      .all();
    if (brandRows.length > 0) {
      branding = {
        logoUrl: brandRows[0].logoUrl,
        primaryColor: brandRows[0].primaryColor,
      };
    }
  }

  const initialData = {
    id: tx.id,
    status: tx.status,
    amountTotal: tx.amountTotal,
    createdAt: tx.createdAt?.toISOString?.() ?? tx.createdAt,
    expiresAt: tx.expiresAt?.toISOString?.() ?? tx.expiresAt,
    paidAt: tx.paidAt?.toISOString?.() ?? null,
  };

  return <PaymentClient transaction={initialData} branding={branding} />;
}
