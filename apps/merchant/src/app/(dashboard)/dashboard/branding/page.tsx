'use client';

import { useState, useEffect } from 'react';
import { apiAuth, apiCall } from '@/lib/api';
import type { BrandingResponse } from '@/lib/types';

export default function BrandingPage() {
  const [branding, setBranding] = useState<BrandingResponse | null>(null);
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#000000');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiAuth<BrandingResponse>('/api/merchant/branding')
      .then((data) => {
        setBranding(data);
        setLogoUrl(data.logoUrl ?? '');
        setPrimaryColor(data.primaryColor);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const data = await apiCall<BrandingResponse>('/api/merchant/branding', {
        method: 'PUT',
        body: { logoUrl: logoUrl || null, primaryColor },
        token: localStorage.getItem('merchant_token') ?? undefined,
      });
      setBranding(data);
      setMessage('✅ Branding berhasil disimpan');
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
        <h1 className="text-2xl font-bold">Branding</h1>
        <p className="text-sm text-gray-500 mt-1">Kustomisasi tampilan halaman pembayaran</p>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Logo URL</label>
          <input
            type="url" value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
            placeholder="https://anda.com/logo.png"
          />
          <p className="text-xs text-gray-400 mt-1">URL gambar logo untuk halaman pembayaran</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Warna Utama</label>
          <div className="flex gap-3 items-center">
            <input
              type="color" value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="w-12 h-10 border rounded cursor-pointer"
            />
            <input
              type="text" value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="flex-1 px-3 py-2 border rounded-lg text-sm font-mono focus:ring-2 focus:ring-black focus:outline-none"
              placeholder="#FF6600"
            />
          </div>
        </div>

        {branding?.logoUrl && (
          <div className="border rounded-lg p-4 flex items-center gap-4">
            <img src={branding.logoUrl} alt="Preview" className="w-12 h-12 object-contain rounded" />
            <div>
              <p className="text-xs text-gray-500">Preview logo</p>
              <p className="text-sm">Warna: <span className="font-mono">{branding.primaryColor}</span></p>
            </div>
          </div>
        )}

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
