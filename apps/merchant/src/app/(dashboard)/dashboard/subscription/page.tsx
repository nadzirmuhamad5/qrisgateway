'use client';

import { useState, useEffect } from 'react';
import { apiAuth, apiCall } from '@/lib/api';
import { toast } from 'sonner';

interface Plan {
  id: string;
  name: string;
  price: number;
  durationDays: number;
}

interface CurrentSubscription {
  id: string;
  status: string;
  planName: string | null;
  planPrice: number | null;
  startedAt: string | null;
  expiresAt: string | null;
}

export default function SubscriptionPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState<string | null>(null);

  useEffect(() => {
    apiAuth<{ current: CurrentSubscription | null; available: Plan[] }>('/api/merchant/subscription')
      .then((data) => {
        setPlans(data.available);
        setSubscription(data.current);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSubscribe = async (planId: string) => {
    setSubscribing(planId);
    try {
      const data = await apiCall<{ transactionId: string; paymentPageUrl: string }>(
        '/api/merchant/subscription/pay',
        {
          method: 'POST',
          body: { plan_id: planId },
          token: localStorage.getItem('merchant_token') ?? undefined,
        },
      );
      window.open(data.paymentPageUrl, '_blank');
      toast.success('Pembayaran dibuat! Scan QRIS di halaman yang terbuka.');
    } catch (err) {
      toast.error('Gagal: ' + (err instanceof Error ? err.message : 'Unknown'));
    } finally {
      setSubscribing(null);
    }
  };

  const formatAmount = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);

  const durationLabel = (days: number) => {
    if (days >= 365) return `${Math.floor(days / 365)} tahun`;
    if (days >= 30) return `${Math.floor(days / 30)} bulan`;
    return `${days} hari`;
  };

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Langganan</h1>
        <p className="text-sm text-gray-500 mt-1">Pilih paket langganan untuk bisnis Anda</p>
      </div>

      {/* Current subscription */}
      {subscription && subscription.status !== 'none' && (
        <div className="bg-white rounded-xl border p-6">
          <h2 className="font-semibold mb-2">Langganan Saat Ini</h2>
          <div className="text-sm space-y-1">
            <p>Paket: <span className="font-medium">{subscription.planName ?? '-'}</span></p>
            <p>Status: <span className="font-medium text-green-600">{subscription.status}</span></p>
            {subscription.expiresAt && (
              <p>Berlaku hingga: {new Date(subscription.expiresAt).toLocaleDateString('id-ID')}</p>
            )}
          </div>
        </div>
      )}

      {/* Plans grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((plan) => (
          <div key={plan.id} className="bg-white rounded-xl border p-6 flex flex-col">
            <div className="flex-1">
              <h3 className="font-semibold text-lg">{plan.name}</h3>
              <p className="text-3xl font-bold mt-2">{formatAmount(plan.price)}</p>
              <p className="text-sm text-gray-500 mt-1">{durationLabel(plan.durationDays)}</p>
            </div>
            <button
              onClick={() => handleSubscribe(plan.id)}
              disabled={subscribing === plan.id}
              className="mt-4 w-full bg-black text-white py-2 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
            >
              {subscribing === plan.id ? 'Memproses...' : 'Langganan'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
