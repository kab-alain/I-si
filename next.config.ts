import type { NextConfig } from 'next';

const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
if (mapboxToken && !mapboxToken.startsWith('pk.')) {
  throw new Error('Configure a public Mapbox token for browser maps.');
}

const nextConfig: NextConfig = {};
export default nextConfig;
