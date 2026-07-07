'use client';

import { useRouter, usePathname } from 'next/navigation';
import { clearToken, getToken } from '@/lib/api';
import { useEffect } from 'react';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/dashboard/qris', label: 'QRIS Config', icon: '🔲' },
  { href: '/dashboard/transactions', label: 'Transaksi', icon: '📋' },
  { href: '/dashboard/api-keys', label: 'API Key', icon: '🔑' },
  { href: '/dashboard/webhook', label: 'Webhook', icon: '🔗' },
  { href: '/dashboard/branding', label: 'Branding', icon: '🎨' },
  { href: '/docs', label: 'Dokumentasi', icon: '📖' },
  { href: '/dashboard/subscription', label: 'Langganan', icon: '💳' },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const token = getToken();

  useEffect(() => {
    if (!token) {
      router.push('/login');
    }
  }, [token, router]);

  const handleLogout = () => {
    clearToken();
    router.push('/login');
  };

  if (!token) return null;

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <nav className="w-64 bg-white border-r p-4 flex flex-col">
        <div className="text-xl font-bold mb-8 px-3">QRIS Gateway</div>
        <div className="flex-1 space-y-1">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => { e.preventDefault(); router.push(item.href); }}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                pathname === item.href
                  ? 'bg-black text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
            </a>
          ))}
        </div>
        <button
          onClick={handleLogout}
          className="text-sm text-gray-500 hover:text-red-600 px-3 py-2 text-left mt-4"
        >
          🚪 Logout
        </button>
      </nav>

      {/* Main content */}
      <main className="flex-1 p-8 bg-gray-50">
        {children}
      </main>
    </div>
  );
}
