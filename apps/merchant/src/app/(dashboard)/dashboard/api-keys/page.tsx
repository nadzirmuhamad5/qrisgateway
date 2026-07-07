'use client';

import { useState, useEffect } from 'react';
import { apiAuth, apiCall } from '@/lib/api';

interface ApiKey {
  id: string;
  label: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [label, setLabel] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const fetchKeys = async () => {
    try {
      const data = await apiAuth<{ data: ApiKey[] }>('/api/merchant/api-keys');
      setKeys(data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchKeys(); }, []);

  const handleCreate = async () => {
    if (!label.trim()) return;
    setCreating(true);
    try {
      const data = await apiCall<{ key: string }>('/api/merchant/api-keys', {
        method: 'POST',
        body: { label },
        token: localStorage.getItem('merchant_token') ?? undefined,
      });
      setNewKey(data.key);
      setShowNew(false);
      setLabel('');
      fetchKeys();
    } catch (err) {
      alert('Gagal: ' + (err instanceof Error ? err.message : 'Unknown'));
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!confirm('Hapus API key ini?')) return;
    try {
      await apiCall(`/api/merchant/api-keys?id=${id}`, {
        method: 'DELETE',
        token: localStorage.getItem('merchant_token') ?? undefined,
      });
      fetchKeys();
    } catch (err) {
      alert('Gagal: ' + (err instanceof Error ? err.message : 'Unknown'));
    }
  };

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat('id-ID', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">API Keys</h1>
          <p className="text-sm text-gray-500 mt-1">Kelola API key untuk integrasi</p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="bg-black text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-800"
        >
          + Buat Key
        </button>
      </div>

      {newKey && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-2">
          <p className="text-sm font-medium text-green-800">✅ API Key baru berhasil dibuat</p>
          <p className="text-xs text-green-700">Simpan key ini — tidak akan ditampilkan lagi:</p>
          <code className="block bg-white border rounded p-3 font-mono text-sm break-all select-all">{newKey}</code>
          <button
            onClick={() => setNewKey(null)}
            className="text-sm text-green-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {showNew && (
        <div className="bg-white rounded-xl border p-4 space-y-3">
          <label className="block text-sm font-medium text-gray-700">Label</label>
          <input
            type="text" value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
            placeholder="Production Key"
          />
          <div className="flex gap-2">
            <button onClick={handleCreate} disabled={creating}
              className="bg-black text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50">
              {creating ? 'Membuat...' : 'Buat'}
            </button>
            <button onClick={() => setShowNew(false)}
              className="px-4 py-2 rounded-lg text-sm border hover:bg-gray-50">
              Batal
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border overflow-hidden">
        {keys.length === 0 ? (
          <div className="text-center py-12 text-sm text-gray-500">Belum ada API key</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b text-xs uppercase tracking-wide text-gray-500">
              <tr className="text-left">
                <th className="px-4 py-3 font-medium">Label</th>
                <th className="px-4 py-3 font-medium">Prefix</th>
                <th className="px-4 py-3 font-medium">Dibuat</th>
                <th className="px-4 py-3 font-medium">Terakhir</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {keys.map((k) => (
                <tr key={k.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{k.label}</td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">{k.keyPrefix}...</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatTime(k.createdAt)}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{k.lastUsedAt ? formatTime(k.lastUsedAt) : '—'}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => handleRevoke(k.id)}
                      className="text-red-600 text-xs hover:underline">
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
