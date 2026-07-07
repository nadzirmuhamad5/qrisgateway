'use client';

import { usePathname } from 'next/navigation';

export function LandingNavbar() {
  const pathname = usePathname();

  return (
    <header className="border-b bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <a href="/" className="text-xl font-bold tracking-tight">
            QRIS Gateway
          </a>
          <nav className="hidden sm:flex items-center gap-6 text-sm">
            <a
              href="/"
              className={`transition-colors ${pathname === '/' ? 'text-black font-medium' : 'text-gray-500 hover:text-black'}`}
            >
              Home
            </a>
            <a
              href="/docs"
              className={`transition-colors ${pathname === '/docs' ? 'text-black font-medium' : 'text-gray-500 hover:text-black'}`}
            >
              Docs
            </a>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="/login"
            className="text-sm text-gray-600 hover:text-black transition-colors"
          >
            Masuk
          </a>
          <a
            href="/register"
            className="text-sm bg-black text-white px-4 py-2 rounded-lg font-medium hover:bg-gray-800 transition-colors"
          >
            Daftar
          </a>
        </div>
      </div>
    </header>
  );
}
