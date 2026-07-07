'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface WebhookDelivery {
  id: string;
  event: string;
  attempt: number;
  isManual: boolean;
  status: string;
  statusCode: number | null;
  responseBody: string | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
}

interface TransactionDetailProps {
  tx: {
    id: string;
    amountBase: number;
    uniqueCode: number | null;
    amountTotal: number;
    mode: string;
    qrisString: string;
    status: string;
    customerRef: string | null;
    metadataJson: string | null;
    createdAt: Date;
    expiresAt: Date;
    paidAt: Date | null;
    expiredAt: Date | null;
    matchedMutationId: string | null;
    matchedAmount: number | null;
    apiKey: { label: string; keyPrefix: string };
    webhookDeliveries: WebhookDelivery[];
  };
}

export function TransactionDetail({ tx }: TransactionDetailProps) {
  const { toast } = useToast();
  const [resending, setResending] = useState(false);

  const formatAmount = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);

  const formatTime = (date: Date | string | null) => {
    if (!date) return '—';
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(date));
  };

  const handleResend = async (event: 'paid' | 'expired') => {
    setResending(true);
    try {
      const res = await fetch('/api/admin/webhook/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId: tx.id, event }),
      });
      const data = await res.json();
      if (data.ok) {
        toast({ title: 'Webhook sent', description: `Attempt #${data.attempt} succeeded` });
      } else {
        toast({ title: 'Webhook failed', description: `Status: ${data.statusCode}`, variant: 'destructive' });
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-black text-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center">
          <Link href="/" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-3">
              Transaction
              <Badge
                variant="outline"
                className={
                  tx.status === 'paid'
                    ? 'bg-green-100 text-green-800'
                    : tx.status === 'expired'
                    ? 'bg-gray-100 text-gray-600'
                    : 'bg-amber-100 text-amber-800'
                }
              >
                {tx.status}
              </Badge>
            </h1>
            <p className="text-xs font-mono text-gray-500 mt-1 break-all">{tx.id}</p>
          </div>
          {(tx.status === 'paid' || tx.status === 'expired') && (
            <Button variant="outline" disabled={resending} onClick={() => handleResend(tx.status as 'paid' | 'expired')}>
              <RefreshCw className="w-4 h-4 mr-2" />
              {resending ? 'Sending...' : 'Resend Webhook'}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* QR Code */}
          <Card className="lg:col-span-1">
            <CardHeader><CardTitle className="text-base">QRIS</CardTitle></CardHeader>
            <CardContent>
              <div className="bg-white border rounded p-2 flex items-center justify-center">
                <img src={`/api/admin/transactions/${tx.id}/qris.png`} alt="QRIS" className="w-full max-w-xs" />
              </div>
              <div className="text-xs text-gray-500 mt-2 break-all font-mono bg-gray-50 p-2 rounded">
                {tx.qrisString}
              </div>
            </CardContent>
          </Card>

          {/* Details */}
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="text-base">Transaction Details</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Amount Base</dt>
                  <dd className="font-medium">{formatAmount(tx.amountBase)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Unique Code</dt>
                  <dd className="font-medium">{tx.uniqueCode ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Amount Total</dt>
                  <dd className="font-medium text-lg">{formatAmount(tx.amountTotal)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Mode</dt>
                  <dd><Badge variant="outline">{tx.mode}</Badge></dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Customer Ref</dt>
                  <dd className="font-mono text-xs">{tx.customerRef ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">API Key</dt>
                  <dd className="text-xs">{tx.apiKey.label} <span className="text-gray-500 font-mono">({tx.apiKey.keyPrefix}…)</span></dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Created</dt>
                  <dd>{formatTime(tx.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Expires</dt>
                  <dd>{formatTime(tx.expiresAt)}</dd>
                </div>
                {tx.paidAt && (
                  <div>
                    <dt className="text-xs text-gray-500 uppercase">Paid At</dt>
                    <dd className="text-green-700">{formatTime(tx.paidAt)}</dd>
                  </div>
                )}
                {tx.expiredAt && (
                  <div>
                    <dt className="text-xs text-gray-500 uppercase">Expired At</dt>
                    <dd>{formatTime(tx.expiredAt)}</dd>
                  </div>
                )}
                {tx.matchedMutationId && (
                  <div className="col-span-2">
                    <dt className="text-xs text-gray-500 uppercase">Matched Mutation</dt>
                    <dd className="font-mono text-xs">{tx.matchedMutationId} (Rp {tx.matchedAmount?.toLocaleString('id-ID')})</dd>
                  </div>
                )}
                {tx.metadataJson && (
                  <div className="col-span-2">
                    <dt className="text-xs text-gray-500 uppercase">Metadata</dt>
                    <dd className="font-mono text-xs bg-gray-50 p-2 rounded">{tx.metadataJson}</dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* Webhook deliveries — enhanced with summary stats + expandable details */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Webhook Delivery History</CardTitle>
              {tx.webhookDeliveries.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="outline" className="bg-green-100 text-green-800">
                    {tx.webhookDeliveries.filter((d) => d.status === 'success').length} success
                  </Badge>
                  <Badge variant="outline" className="bg-red-100 text-red-800">
                    {tx.webhookDeliveries.filter((d) => d.status === 'failed').length} failed
                  </Badge>
                  <Badge variant="outline" className="bg-amber-100 text-amber-800">
                    {tx.webhookDeliveries.filter((d) => d.status === 'pending').length} pending
                  </Badge>
                  <Badge variant="outline">
                    {tx.webhookDeliveries.filter((d) => d.isManual).length} manual
                  </Badge>
                  <span className="text-gray-500">
                    {tx.webhookDeliveries.length} total attempts
                  </span>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {tx.webhookDeliveries.length === 0 ? (
              <div className="text-sm text-gray-500 text-center py-8">
                No webhook deliveries yet.
                <br />
                <span className="text-xs">
                  Webhooks are sent automatically when transaction status changes
                  (paid/expired), or manually via the "Resend Webhook" button above.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {tx.webhookDeliveries.map((d) => (
                  <div
                    key={d.id}
                    className={`border rounded-lg p-3 ${
                      d.status === 'success'
                        ? 'border-green-200 bg-green-50/50'
                        : d.status === 'failed'
                        ? 'border-red-200 bg-red-50/50'
                        : 'border-amber-200 bg-amber-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-mono font-bold text-sm">#{d.attempt}</span>
                        <Badge variant="outline">{d.event}</Badge>
                        {d.isManual && (
                          <Badge variant="secondary" className="text-xs">manual</Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={
                            d.status === 'success'
                              ? 'bg-green-100 text-green-800'
                              : d.status === 'failed'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }
                        >
                          {d.status}
                        </Badge>
                        {d.statusCode !== null && (
                          <span className="text-xs font-mono text-gray-600">
                            HTTP {d.statusCode}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500">
                        Sent: {formatTime(d.sentAt)}
                        {d.deliveredAt && ` • Delivered: ${formatTime(d.deliveredAt)}`}
                      </div>
                    </div>
                    {d.responseBody && (
                      <div className="mt-2 text-xs">
                        <div className="text-gray-500 mb-1">Response body:</div>
                        <pre className="bg-gray-900 text-gray-100 p-2 rounded font-mono text-xs overflow-x-auto max-h-32">
                          {d.responseBody.slice(0, 500)}
                          {d.responseBody.length > 500 && '...'}
                        </pre>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
