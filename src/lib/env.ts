// next.config.ts refuses to start when one of these is missing
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL!,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL!.replace(/\/$/, ''),
};
