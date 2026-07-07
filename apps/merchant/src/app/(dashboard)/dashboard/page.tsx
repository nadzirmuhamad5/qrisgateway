'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiAuth } from '@/lib/api';
import type { DashboardStatsResponse } from '@/lib/types';

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    try {
      const data = await apiAuth<DashboardStatsResponse>('/api/merchant/dashboard-stats');
      setStats(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const formatAmount = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-1">Overview bisnis QRIS Anda</p>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border p-6">
          <p className="text-sm text-gray-500">Total Transaksi</p>
          <p className="text-3xl font-bold mt-1">{stats?.totalTransactions ?? 0}</p>
        </div>
        <div className="bg-white rounded-xl border p-6">
          <p className="text-sm text-gray-500">Total Pemasukan</p>
          <p className="text-3xl font-bold mt-1">{formatAmount(stats?.totalPaidAmount ?? 0)}</p>
        </div>
        <div className="bg-white rounded-xl border p-6">
          <p className="text-sm text-gray-500">Pending</p>
          <p className="text-3xl font-bold mt-1 text-amber-600">{stats?.pendingTransactions ?? 0}</p>
        </div>
        <div className="bg-white rounded-xl border p-6">
          <p className="text-sm text-gray-500">API Key Aktif</p>
          <p className="text-3xl font-bold mt-1">{stats?.activeApiKeys ?? 0}</p>
        </div>
      </div>

      {/* Subscription status */}
      <div className="bg-white rounded-xl border p-6">
        <h2 className="font-semibold mb-2">Status Langganan</h2>
        {stats?.currentSubscription ? (
          <div className="text-sm space-y-1">
            <p>Paket: <span className="font-medium">{stats.currentSubscription.planName}</span></p>
            <p>Status: <span className="font-medium text-green-600">{stats.currentSubscription.status}</span></p>
            {stats.currentSubscription.expiresAt && (
              <p>Berlaku hingga: {new Date(stats.currentSubscription.expiresAt).toLocaleDateString('id-ID')}</p>
            )}
          </div>
        ) : (
          <div className="text-sm text-gray-500">
            Belum berlangganan.{' '}
            <a href="/dashboard/subscription" className="text-black font-medium hover:underline">Lihat paket</a>
          </div>
        )}
      </div>
    </div>
  );
}
