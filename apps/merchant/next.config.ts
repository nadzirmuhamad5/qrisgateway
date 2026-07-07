import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.NODE_ENV === 'production' ? 'standalone' : undefined,
  async rewrites() {
    return [
      {
        source: '/api/merchant/:path*',
        destination: `${process.env.NEXT_PUBLIC_CORE_API_URL ?? 'http://localhost:3000'}/api/merchant/:path*`,
      },
    ];
  },
};

export default nextConfig;
