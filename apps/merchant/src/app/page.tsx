import { LandingNavbar } from '@/components/landing-navbar';

export default function LandingPage() {
  return (
    <>
      <LandingNavbar />
      <main className="min-h-[calc(100vh-4rem)]">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-20 pb-16 text-center">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-gray-900">
            Terima Pembayaran QRIS{' '}
            <span className="text-black/70">Tanpa Ribet</span>
          </h1>
          <p className="mt-4 text-lg text-gray-500 max-w-2xl mx-auto">
            Payment gateway QRIS self-hosted untuk bisnis Anda. Satu API untuk
            menerima pembayaran dari semua aplikasi e-wallet Indonesia.
          </p>
          <div className="mt-8 flex items-center justify-center gap-4">
            <a
              href="/register"
              className="bg-black text-white px-6 py-3 rounded-xl font-medium hover:bg-gray-800 transition-colors"
            >
              Mulai Gratis
            </a>
            <a
              href="/docs"
              className="border px-6 py-3 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Baca Dokumentasi
            </a>
          </div>
          <p className="mt-3 text-sm text-gray-400">Trial 24 jam gratis — tanpa kartu kredit</p>
        </section>

        {/* Features */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
          <div className="grid sm:grid-cols-3 gap-6">
            <div className="bg-white border rounded-xl p-6">
              <div className="w-10 h-10 bg-black/5 rounded-lg flex items-center justify-center mb-4">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h3 className="font-semibold mb-2">Integrasi 1 Endpoint</h3>
              <p className="text-sm text-gray-500">
                Cukup satu API call untuk membuat transaksi. Dapatkan payment page
                siap pakai — mirip Midtrans Snap.
              </p>
            </div>
            <div className="bg-white border rounded-xl p-6">
              <div className="w-10 h-10 bg-black/5 rounded-lg flex items-center justify-center mb-4">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="font-semibold mb-2">Auto-generated QRIS</h3>
              <p className="text-sm text-gray-500">
                Template QRIS dari merchant diproses otomatis jadi QRIS dinamis
                siap scan — tanpa manual generate.
              </p>
            </div>
            <div className="bg-white border rounded-xl p-6">
              <div className="w-10 h-10 bg-black/5 rounded-lg flex items-center justify-center mb-4">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
              </div>
              <h3 className="font-semibold mb-2">Webhook + Notifikasi</h3>
              <p className="text-sm text-gray-500">
                Dapatkan notifikasi real-time via webhook saat pembayaran sukses.
                Polling SSE juga tersedia.
              </p>
            </div>
          </div>
        </section>

        {/* Integration Flow */}
        <section className="border-t bg-white py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <h2 className="text-2xl font-bold text-center mb-10">Cara Kerja</h2>
            <div className="grid sm:grid-cols-4 gap-4 text-center text-sm">
              {[
                ['1', 'Buat API Key', 'Dari dashboard merchant, buat API key (auto-generate)'],
                ['2', 'Call API', 'POST /api/payment dengan X-API-Key header + amount'],
                ['3', 'Redirect Customer', 'Dapatkan paymentPageUrl, arahkan customer ke sana'],
                ['4', 'Webhook', 'Dapat notifikasi saat pembayaran berhasil'],
              ].map(([num, title, desc]) => (
                <div key={num} className="space-y-2">
                  <div className="w-10 h-10 rounded-full bg-black text-white flex items-center justify-center mx-auto font-bold text-sm">
                    {num}
                  </div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-gray-500">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t py-8 text-center text-xs text-gray-400">
          QRIS Gateway &mdash; Self-Hosted QRIS Payment Gateway
        </footer>
      </main>
    </>
  );
}
