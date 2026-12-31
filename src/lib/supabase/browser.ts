import { createBrowserClient } from '@supabase/ssr';
import { env } from '@/lib/env';
import type { Database } from './database.types';

export function createBrowserSupabase() {
  return createBrowserClient<Database>(env.supabaseUrl, env.supabaseAnonKey);
}
