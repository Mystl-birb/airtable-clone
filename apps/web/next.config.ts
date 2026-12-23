import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The browser only ever talks to THIS site: /api/... is forwarded to NestJS.
  // Same site = login cookies work later without any CORS setup.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:4000'}/api/:path*` }];
  },
};

export default nextConfig;