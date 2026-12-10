import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // SSR for public discovery (SPEC §8.4): pages fetch from the API server-side
  // with the region pinned by deployment config (ADR-001), never direct DB.
  transpilePackages: ['@spacecadet/domain'],
};

export default nextConfig;
