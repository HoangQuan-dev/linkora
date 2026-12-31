import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_CONTACT_EMAIL']) {
  if (!process.env[name]) throw new Error(`Missing ${name}. Copy .env.example to .env.local and fill it in.`);
}

const nextConfig: NextConfig = {
  // A page with 50 full blocks is larger than the default 1 MB
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
};

export default createNextIntlPlugin()(nextConfig);
