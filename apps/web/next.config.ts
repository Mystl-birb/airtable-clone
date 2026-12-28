import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The browser only ever talks to THIS site: /api/... is forwarded to NestJS.
  // Same site = login cookies work later without any CORS setup.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:4000'}/api/:path*` }];
  },
  // Lesson 33c: the CSV upload goes through that /api rewrite. Next copies every body it forwards and cuts it at
  // 10 MB by default, and gives up waiting for the API after 30 s. A big CSV can be far over 10 MB and a 100k-row
  // import takes a few seconds, so both go up (60 MB > the API's own 50 MB limit, which gives the clear error).
  experimental: {
    proxyClientMaxBodySize: '60mb',
    proxyTimeout: 120_000,
  },
};

export default nextConfig;