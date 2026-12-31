import type { createServerSupabase } from '@/lib/supabase/server';

export async function isOwnerOf(supabase: Awaited<ReturnType<typeof createServerSupabase>>, username: string) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return false;
  const { data: page } = await supabase.from('pages').select('username').maybeSingle();
  return page?.username?.toLowerCase() === username.toLowerCase();
}
