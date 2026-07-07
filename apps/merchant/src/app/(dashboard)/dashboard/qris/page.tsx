'use client';

import { useState, useEffect } from 'react';
import { apiAuth, apiCall } from '@/lib/api';
import type { QrisConfigResponse } from '@/lib/types';

export default function QrisConfigPage() {
  const [config, setConfig] = useState<QrisConfigResponse | null>(null);
  const [provider, setProvider] = useState('dana');
  const [qrisTemplate, setQrisTemplate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiAuth<QrisConfigResponse>('/api/merchant/qris-config')
      .then((data) => {
        setConfig(data);
        setProvider(data.provider);
        setQrisTemplate(data.qrisTemplate);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const data = await apiCall<QrisConfigResponse>('/api/merchant/qris-config', {
        method: 'PUT',
        body: { provider, qrisTemplate },
        token: localStorage.getItem('merchant_token') ?? undefined,
      });
      setConfig(data);
      setMessage('✅ QRIS config berhasil disimpan');
    } catch (err) {
      setMessage('❌ Gagal menyimpan: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">QRIS Config</h1>
        <p className="text-sm text-gray-500 mt-1">Atur QRIS template merchant Anda</p>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
          >
            <option value="dana">DANA</option>
            <option value="gobiz">GoBiz</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">QRIS Template</label>
          <textarea
            value={qrisTemplate}
            onChange={(e) => setQrisTemplate(e.target.value)}
            rows={4}
            className="w-full px-3 py-2 border rounded-lg text-sm font-mono focus:ring-2 focus:ring-black focus:outline-none"
            placeholder="Tempel QRIS string dari provider Anda"
          />
          <p className="text-xs text-gray-400 mt-1">QRIS string / template dari akun DANA atau GoBiz Anda</p>
        </div>

        {message && (
          <div className={`text-sm p-3 rounded-lg ${message.startsWith('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            {message}
          </div>
        )}

        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-black text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
        >
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
      </div>
    </div>
  );
}
