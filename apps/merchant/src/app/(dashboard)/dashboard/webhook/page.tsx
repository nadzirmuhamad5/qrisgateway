'use client';

import { useState, useEffect } from 'react';
import { apiAuth, apiCall } from '@/lib/api';
import type { WebhookConfigResponse } from '@/lib/types';

export default function WebhookPage() {
  const [config, setConfig] = useState<WebhookConfigResponse | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiAuth<WebhookConfigResponse>('/api/merchant/webhook')
      .then((data) => {
        setConfig(data);
        setWebhookUrl(data.webhookUrl ?? '');
        setIsActive(data.isActive);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const data = await apiCall<WebhookConfigResponse>('/api/merchant/webhook', {
        method: 'PUT',
        body: { webhookUrl: webhookUrl || null, isActive },
        token: localStorage.getItem('merchant_token') ?? undefined,
      });
      setConfig(data);
      setMessage('✅ Webhook berhasil disimpan');
    } catch (err) {
      setMessage('❌ Gagal: ' + (err instanceof Error ? err.message : 'Unknown'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Webhook</h1>
        <p className="text-sm text-gray-500 mt-1">Terima notifikasi transaksi via webhook</p>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Webhook URL</label>
          <input
            type="url" value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
            placeholder="https://api.anda.com/webhook/qris"
          />
        </div>

        <div className="flex items-center gap-3">
          <input
            type="checkbox" id="active" checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="rounded border-gray-300"
          />
          <label htmlFor="active" className="text-sm text-gray-700">Aktifkan webhook</label>
        </div>

        {message && (
          <div className={`text-sm p-3 rounded-lg ${message.startsWith('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            {message}
          </div>
        )}

        <button onClick={handleSave} disabled={saving}
          className="bg-black text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50">
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
      </div>
    </div>
  );
}
