import { cache } from 'react';
import { createServerSupabase } from '@/lib/supabase/server';
import { publishedPageSchema, type PublishedPage } from './schema';

/** Null when no such page is published. Throws when the database fails, so an outage never looks like a missing page. */
export const getPublishedPage = cache(async (username: string): Promise<PublishedPage | null> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc('get_published_page', { p_username: username });
  if (error) throw new Error(`get_published_page failed: ${error.message}`);
  return data === null ? null : publishedPageSchema.parse(data);
});

export async function getUsernameByLegacyId(legacyId: string): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc('get_username_by_legacy_id', { p_legacy_id: legacyId });
  if (error) throw new Error(`get_username_by_legacy_id failed: ${error.message}`);
  return data;
}
