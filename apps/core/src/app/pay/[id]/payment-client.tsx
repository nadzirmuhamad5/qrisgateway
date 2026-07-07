'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

interface TransactionData {
  id: string;
  status: string;
  amountTotal: number;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
}

interface BrandingData {
  logoUrl: string | null;
  primaryColor: string;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
}

function getTimeRemaining(expiresAt: string): { total: number; minutes: number; seconds: number } {
  const total = new Date(expiresAt).getTime() - Date.now();
  if (total <= 0) return { total: 0, minutes: 0, seconds: 0 };
  return {
    total,
    minutes: Math.floor(total / 1000 / 60),
    seconds: Math.floor((total / 1000) % 60),
  };
}

export function PaymentClient({
  transaction: initial,
  branding,
}: {
  transaction: TransactionData;
  branding: BrandingData;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirectUrl');
  const [tx, setTx] = useState(initial);
  const [timeLeft, setTimeLeft] = useState<ReturnType<typeof getTimeRemaining> | null>(null);
  // Only check client-side expiry after timer is initialised (to avoid hydration mismatch)
  const expired = tx.status === 'expired' || (tx.status === 'pending' && timeLeft !== null && timeLeft.total <= 0);

  // Poll for status updates every 15s
  useEffect(() => {
    if (tx.status !== 'pending') return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/payment/${tx.id}/public`);
        if (res.ok) {
          const data = await res.json();
          if (data.status !== tx.status) {
            setTx(data);
            if (data.status === 'paid') router.refresh();
          }
        }
      } catch { /* ignore */ }
    }, 15000);
    return () => clearInterval(interval);
  }, [tx.id, tx.status, router]);

  // Countdown timer — calculate initial value after mount to avoid hydration mismatch
  useEffect(() => {
    setTimeLeft(getTimeRemaining(tx.expiresAt));
    if (tx.status !== 'pending') return;
    const interval = setInterval(() => {
      setTimeLeft(getTimeRemaining(tx.expiresAt));
    }, 1000);
    return () => clearInterval(interval);
  }, [tx.status, tx.expiresAt]);

  const statusDisplay = () => {
    if (tx.status === 'paid') {
      return (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <p className="text-lg font-semibold text-green-700">Pembayaran Berhasil</p>
          <p className="text-sm text-green-600">Terima kasih, pembayaran Anda telah diterima.</p>
          {redirectUrl && (
            <a
              href={redirectUrl}
              className="mt-4 inline-block bg-green-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors"
            >
              Kembali ke Toko
            </a>
          )}
        </div>
      );
    }

    if (expired) {
      return (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <p className="text-lg font-semibold text-red-700">Waktu Habis</p>
          <p className="text-sm text-red-600">Pembayaran ini sudah kadaluarsa. Silakan buat transaksi baru.</p>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg overflow-hidden">
        {/* Branding header */}
        <div
          className="px-6 py-5 flex items-center justify-center gap-3"
          style={{ backgroundColor: branding.primaryColor || '#000000' }}
        >
          {branding.logoUrl ? (
            <img src={branding.logoUrl} alt="Logo" className="h-10 w-auto" />
          ) : (
            <span className="text-white font-bold text-lg">Pembayaran</span>
          )}
        </div>

        <div className="p-6 space-y-6">
          {statusDisplay() ? (
            <div className="py-8">{statusDisplay()}</div>
          ) : (
            <>
              {/* Amount */}
              <div className="text-center">
                <p className="text-sm text-gray-500 mb-1">Total Pembayaran</p>
                <p className="text-3xl font-bold text-gray-900">{formatRupiah(tx.amountTotal)}</p>
              </div>

              {/* QRIS Image */}
              <div className="flex justify-center">
                <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
                  <img
                    src={`/api/payment/${tx.id}/qris.png`}
                    alt="QRIS"
                    className="w-64 h-64"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
              </div>

              <p className="text-center text-sm text-gray-500">
                Scan QRIS di atas untuk melakukan pembayaran
              </p>

              {/* Timer */}
              {timeLeft && (
                <div className="text-center">
                  <p className="text-xs text-gray-400 mb-1">Sisa waktu</p>
                  <p className={`text-xl font-mono font-bold ${timeLeft.minutes < 2 ? 'text-red-600' : 'text-gray-800'}`}>
                    {String(timeLeft.minutes).padStart(2, '0')}:{String(timeLeft.seconds).padStart(2, '0')}
                  </p>
                </div>
              )}

              {/* Auto-refresh indicator */}
              <p className="text-center text-xs text-gray-400">
                Status diperbarui otomatis setiap 15 detik
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
