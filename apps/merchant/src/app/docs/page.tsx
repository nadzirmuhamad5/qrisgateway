import { LandingNavbar } from '@/components/landing-navbar';

export const metadata = {
  title: 'Dokumentasi API — QRIS Gateway',
};

export default function DocsPage() {
  return (
    <>
      <LandingNavbar />
      <main className="min-h-[calc(100vh-4rem)] max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div>
          <h1 className="text-3xl font-bold">Dokumentasi API</h1>
          <p className="text-gray-500 mt-2">
            Integrasikan QRIS Gateway ke website Anda. Cukup 1 endpoint — mirip Midtrans Snap.
          </p>
        </div>

        {/* Table of Contents */}
        <nav className="bg-white border rounded-xl p-6 text-sm space-y-2">
          <p className="font-semibold text-gray-400 uppercase tracking-wide text-xs">Daftar Isi</p>
          {[
            ['#flow', 'Integration Flow'],
            ['#auth', 'Auth & API Key'],
            ['#create-payment', 'Create Payment'],
            ['#payment-page', 'Payment Page'],
            ['#check-status', 'Cek Status Transaksi'],
            ['#webhook', 'Webhook'],
            ['#decoding-qris', 'Decoding QRIS'],
            ['#error-handling', 'Error Handling'],
            ['#sdks', 'SDK & Contoh Kode'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="block text-gray-600 hover:text-black transition-colors">
              {label}
            </a>
          ))}
        </nav>

        {/* 1. Integration Flow */}
        <section id="flow">
          <h2 className="text-2xl font-bold mb-4">Integration Flow</h2>
          <p className="text-gray-600 mb-6">
            Berikut adalah alur integrasi standar seperti yang digunakan oleh Midtrans Snap, Xendit, dan Pakasir:
          </p>
          <div className="bg-gray-50 border rounded-xl p-6 font-mono text-sm text-gray-700 space-y-2">
            <p className="text-gray-400">// Backend website merchant → QRIS Gateway API</p>
            <p><span className="text-blue-600">POST</span> /api/payment</p>
            <p className="text-gray-400">// Response: dapat payment page URL</p>
            <p>{'{'}</p>
            <p className="pl-4">paymentPageUrl: <span className="text-green-600">&quot;https://qrisgateway.com/pay/xxx&quot;</span></p>
            <p className="pl-4">status: <span className="text-green-600">&quot;pending&quot;</span></p>
            <p>{'}'}</p>
            <p className="text-gray-400">// Redirect customer ke paymentPageUrl</p>
            <p className="text-gray-400">// Customer scan QRIS → bayar → redirect balik</p>
          </div>
        </section>

        {/* 2. Auth */}
        <section id="auth">
          <h2 className="text-2xl font-bold mb-4">Auth &amp; API Key</h2>
          <p className="text-gray-600 mb-4">
            Setiap request API harus menyertakan API Key yang di-generate dari dashboard merchant.
          </p>
          <div className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-4">
            <p><span className="text-gray-400"># API Key di-pass lewat header</span></p>
            <p>X-API-Key: ak_xxxxxxxxxxxxxxxx</p>
          </div>
          <p className="text-sm text-gray-500 mb-4">
            API Key bisa dibuat dan di-revoke dari menu <strong>API Key</strong> di dashboard merchant.
            Key akan auto-generate — cukup kasih label.
          </p>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
            <strong>Security:</strong> API Key bersifat rahasia. Simpan di backend website merchant,
            jangan pernah ekspos ke frontend/browser.
          </div>
        </section>

        {/* 3. Create Payment */}
        <section id="create-payment">
          <h2 className="text-2xl font-bold mb-4">Create Payment</h2>
          <p className="text-gray-600 mb-4">
            Endpoint utama — cukup 1 call untuk membuat transaksi QRIS.
          </p>

          <div className="bg-gray-50 border rounded-xl p-4 mb-6">
            <p className="font-mono text-sm">
              <span className="text-blue-600 font-semibold">POST</span>{' '}
              <span className="text-gray-800">/api/payment</span>
            </p>
            <p className="text-xs text-gray-400 mt-1">Content-Type: application/json • X-API-Key: ak_xxx</p>
          </div>

          <h3 className="font-semibold mb-2">Request Body</h3>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-6">
{`{
  "amount": 50000,
  "mode": "server",
  "customerRef": "INV-001",
  "redirectUrl": "https://tokosaya.com/payment/selesai",
  "expiresInSeconds": 900,
  "metadata": {
    "item": "Nasi Goreng",
    "qty": 2
  }
}`}
          </pre>

          <table className="w-full text-sm border rounded-xl overflow-hidden mb-6">
            <thead className="bg-gray-50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">Parameter</th>
                <th className="px-4 py-3 font-medium text-gray-600">Tipe</th>
                <th className="px-4 py-3 font-medium text-gray-600">Wajib</th>
                <th className="px-4 py-3 font-medium text-gray-600">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[
                ['amount', 'number', 'Ya', 'Jumlah dalam Rupiah (min 1.000, max 10.000.000)'],
                ['mode', '"client" | "server"', 'Ya', '"server": tambah unique code 0-999 (biar nominal unik), "client": nominal pas'],
                ['customerRef', 'string', 'Tidak', 'Referensi order dari merchant (a-z, 0-9, -, _)'],
                ['redirectUrl', 'string (URL)', 'Tidak', 'URL untuk redirect customer setelah bayar sukses'],
                ['expiresInSeconds', 'number', 'Tidak', 'Masa berlaku (60-3600 detik, default 900)'],
                ['metadata', 'object', 'Tidak', 'Data tambahan, dikembalikan di response & webhook'],
              ].map(([param, type, req, desc]) => (
                <tr key={param} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{param}</td>
                  <td className="px-4 py-3 text-xs text-gray-600">{type}</td>
                  <td className="px-4 py-3 text-xs">{req}</td>
                  <td className="px-4 py-3 text-xs text-gray-600">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 className="font-semibold mb-2">Response</h3>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-6">
{`{
  "id": "01JXXXXXXX",
  "amountBase": 50000,
  "uniqueCode": 123,
  "amountTotal": 50123,
  "mode": "server",
  "status": "pending",
  "qrisString": "000201010211...6304ABCD",
  "qrisPngUrl": "https://qrisgateway.com/api/payment/01JXXXXXXX/qris.png",
  "paymentPageUrl": "https://qrisgateway.com/pay/01JXXXXXXX?redirectUrl=https://tokosaya.com/payment/selesai",
  "customerRef": "INV-001",
  "metadata": {
    "item": "Nasi Goreng",
    "qty": 2
  },
  "createdAt": "2026-07-07T09:00:00.000Z",
  "expiresAt": "2026-07-07T09:15:00.000Z"
}`}
          </pre>
        </section>

        {/* 4. Payment Page */}
        <section id="payment-page">
          <h2 className="text-2xl font-bold mb-4">Payment Page (Hosted)</h2>
          <p className="text-gray-600 mb-4">
            Setelah create payment, redirect customer ke <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">paymentPageUrl</code>.
            Halaman ini akan menampilkan QRIS, timer countdown, dan auto-polling status.
          </p>
          <div className="bg-gray-50 border rounded-xl p-4 mb-4">
            <p className="font-mono text-sm">
              <span className="text-green-600 font-semibold">GET</span>{' '}
              <span className="text-gray-800">/pay/{'{id}'}?redirectUrl=... (optional)</span>
            </p>
          </div>
          <p className="text-sm text-gray-600 mb-4">
            Fitur payment page:
          </p>
          <ul className="list-disc list-inside text-sm text-gray-600 space-y-1 mb-4">
            <li>Menampilkan QRIS image siap scan</li>
            <li>Countdown timer otomatis</li>
            <li>Polling status tiap 15 detik</li>
            <li>Tampilan merchant branding (logo + warna)</li>
            <li>Redirect ke merchant setelah bayar (jika <code className="text-xs bg-gray-100 px-1 py-0.5 rounded">redirectUrl</code> disertakan)</li>
          </ul>
        </section>

        {/* 5. Check Status */}
        <section id="check-status">
          <h2 className="text-2xl font-bold mb-4">Cek Status Transaksi</h2>
          <p className="text-gray-600 mb-4">
            Untuk mengecek status transaksi dari backend merchant:
          </p>
          <div className="bg-gray-50 border rounded-xl p-4 mb-4">
            <p className="font-mono text-sm">
              <span className="text-green-600 font-semibold">GET</span>{' '}
              <span className="text-gray-800">/api/payment/{'{id}'}</span>
            </p>
            <p className="text-xs text-gray-400 mt-1">X-API-Key: ak_xxx</p>
          </div>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-6">
{`{
  "id": "01JXXXXXXX",
  "amountBase": 50000,
  "amountTotal": 50123,
  "status": "paid",
  "customerRef": "INV-001",
  "paidAt": "2026-07-07T09:05:00.000Z",
  "settlement": {
    "mutationId": "GM123456",
    "matchedAmount": 50123,
    "matchedAt": "2026-07-07T09:05:00.000Z"
  },
  "webhookDeliveries": [
    {
      "event": "paid",
      "status": "delivered",
      "sentAt": "2026-07-07T09:05:01.000Z"
    }
  ]
}`}
          </pre>

          <p className="text-sm font-semibold mb-2">Status Values</p>
          <table className="w-full text-sm border rounded-xl overflow-hidden mb-6">
            <thead className="bg-gray-50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="px-4 py-3 font-medium text-gray-600">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[
                ['pending', 'Menunggu pembayaran'],
                ['paid', 'Pembayaran berhasil diverifikasi'],
                ['expired', 'Masa berlaku habis, tidak bisa dibayar'],
              ].map(([status, desc]) => (
                <tr key={status} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{status}</td>
                  <td className="px-4 py-3 text-xs text-gray-600">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 6. Webhook */}
        <section id="webhook">
          <h2 className="text-2xl font-bold mb-4">Webhook</h2>
          <p className="text-gray-600 mb-4">
            Saat status transaksi berubah (paid / expired), QRIS Gateway akan mengirim
            HTTP POST ke URL webhook yang dikonfigurasi di dashboard merchant.
          </p>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 mb-4">
            <strong>Penting:</strong> Untuk memvalidasi webhook asli dari QRIS Gateway,
            gunakan <strong>webhook secret</strong> yang bisa diatur di dashboard.
            Signing method: HMAC-SHA256 dari body request.
          </div>

          <h3 className="font-semibold mb-2">Webhook Payload</h3>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-6">
{`{
  "event": "paid",
  "transactionId": "01JXXXXXXX",
  "amountBase": 50000,
  "amountTotal": 50123,
  "customerRef": "INV-001",
  "status": "paid",
  "paidAt": "2026-07-07T09:05:00.000Z",
  "metadata": {
    "item": "Nasi Goreng",
    "qty": 2
  }
}`}
          </pre>
        </section>

        {/* 7. Decoding QRIS */}
        <section id="decoding-qris">
          <h2 className="text-2xl font-bold mb-4">Decoding QRIS</h2>
          <p className="text-gray-600 mb-4">
            QRIS string menggunakan format EMVCo dengan struktur TLV (Tag-Length-Value).
            Berikut cara decode-nya:
          </p>
          <pre className="bg-gray-50 border rounded-xl p-4 font-mono text-xs text-gray-700 mb-4">
{`00020101021126580011ID.DANA.WWW01189360091620240...53033605802ID5910TOKO TEST

Format: TTLL[value]
  TT = 2 digit tag
  LL = 2 digit panjang value
  [value] = isi data

Tag penting:
  00 = Payload Format Indicator
  01 = Point of Initiation (12 = dinamis)
  26 = Merchant Account Info (sub-TLV)
  52 = Merchant Category Code
  53 = Transaction Currency (360 = IDR)
  54 = Transaction Amount
  58 = Country Code (ID)
  59 = Merchant Name
  60 = Merchant City
  61 = Postal Code
  63 = CRC`}
          </pre>
          <p className="text-sm text-gray-600 mb-4">
            Merchant tidak perlu mengimplementasikan decoder ini secara manual.
            Cukup gunakan QRIS string atau QRIS image dari response API.
          </p>
        </section>

        {/* 8. Error Handling */}
        <section id="error-handling">
          <h2 className="text-2xl font-bold mb-4">Error Handling</h2>
          <p className="text-gray-600 mb-4">
            Semua error mengembalikan format JSON yang konsisten:
          </p>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-4">
{`{
  "error": "validation_failed",
  "message": "Validation failed",
  "details": [
    { "path": "amount", "message": "Number must be at least 1000" }
  ]
}`}
          </pre>

          <table className="w-full text-sm border rounded-xl overflow-hidden mb-6">
            <thead className="bg-gray-50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">HTTP</th>
                <th className="px-4 py-3 font-medium text-gray-600">Error Code</th>
                <th className="px-4 py-3 font-medium text-gray-600">Penyebab</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[
                ['400', 'invalid_json', 'Body bukan JSON valid'],
                ['400', 'validation_failed', 'Parameter tidak sesuai skema'],
                ['401', 'missing_or_invalid_api_key', 'API Key tidak valid atau tidak disertakan'],
                ['403', 'trial_expired', 'Masa trial habis'],
                ['403', 'account_inactive', 'Akun tidak aktif / langganan habis'],
                ['404', 'not_found', 'Transaksi tidak ditemukan'],
                ['409', 'expired', 'Transaksi sudah kadaluarsa'],
                ['500', 'qris_generation_failed', 'Gagal generate QRIS string'],
              ].map(([http, code, cause]) => (
                <tr key={code} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{http}</td>
                  <td className="px-4 py-3 font-mono text-xs">{code}</td>
                  <td className="px-4 py-3 text-xs text-gray-600">{cause}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 9. SDK */}
        <section id="sdks">
          <h2 className="text-2xl font-bold mb-4">SDK &amp; Contoh Kode</h2>
          <p className="text-gray-600 mb-4">
            Berikut contoh integrasi menggunakan cURL, Node.js, dan Go:
          </p>

          <h3 className="font-semibold mb-2">cURL</h3>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-6">
{`curl -X POST https://qrisgateway.com/api/payment \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ak_xxxxxxxxxxxx" \\
  -d '{
    "amount": 50000,
    "mode": "server",
    "customerRef": "INV-001",
    "redirectUrl": "https://tokosaya.com/selesai"
  }'`}
          </pre>

          <h3 className="font-semibold mb-2">Node.js (fetch)</h3>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-6">
{`const API_KEY = 'ak_xxxxxxxxxxxx';
const BASE_URL = 'https://qrisgateway.com';

const res = await fetch(\`\${BASE_URL}/api/payment\`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': API_KEY,
  },
  body: JSON.stringify({
    amount: 50000,
    mode: 'server',
    customerRef: 'INV-001',
    redirectUrl: 'https://tokosaya.com/selesai',
  }),
});

const data = await res.json();

// Redirect customer ke payment page
// window.location.href = data.paymentPageUrl;

// Atau tampilkan QRIS langsung
// document.getElementById('qris').src = data.qrisPngUrl;`}
          </pre>

          <h3 className="font-semibold mb-2">Go (net/http)</h3>
          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 font-mono text-sm overflow-x-auto mb-6">
{`package main

import (
  "bytes"
  "encoding/json"
  "io"
  "net/http"
)

type PaymentRequest struct {
  Amount      int    \`json:"amount"\`
  Mode        string \`json:"mode"\`
  CustomerRef string \`json:"customerRef"\`
}

type PaymentResponse struct {
  PaymentPageUrl string \`json:"paymentPageUrl"\`
  Status         string \`json:"status"\`
}

func createPayment(apiKey string, amount int) (*PaymentResponse, error) {
  body, _ := json.Marshal(PaymentRequest{
    Amount: amount, Mode: "server",
  })
  req, _ := http.NewRequest("POST",
    "https://qrisgateway.com/api/payment",
    bytes.NewReader(body))
  req.Header.Set("X-API-Key", apiKey)
  req.Header.Set("Content-Type", "application/json")

  res, _ := http.DefaultClient.Do(req)
  defer res.Body.Close()

  var result PaymentResponse
  json.NewDecoder(res.Body).Decode(&result)
  return &result, nil
}`}
          </pre>
        </section>
      </main>
    </>
  );
}
