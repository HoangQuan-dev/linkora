import 'server-only';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { callAiService } from '@/lib/ai/service';
import { pageDraftSchema } from '@/lib/page/schema';
import { createServerSupabase } from '@/lib/supabase/server';
import type { AdminAiUsage, AdminInvite, AdminOverview, AdminPage, AdminPageRow, PageFilter } from './types';

/** For anyone but an operator these pages do not exist. 42501: nobody is signed in. */
function unwrap({ data, error }: { data: unknown; error: { code: string; message: string } | null }) {
  if (!error) return data;
  if (error.code === '42501' || error.message === 'not_operator' || error.message === 'page_not_found') notFound();
  throw new Error(`Reading for an operator failed: ${error.message}`);
}

export async function getOverview() {
  const supabase = await createServerSupabase();
  return unwrap(await supabase.rpc('admin_overview')) as AdminOverview;
}

/** Null for everyone who is not an operator. */
export async function countOpenReports(): Promise<number | null> {
  const supabase = await createServerSupabase();
  const { data: isOperator } = await supabase.rpc('is_operator');
  if (!isOperator) return null;
  const { data } = await supabase.rpc('admin_overview');
  return (data as AdminOverview | null)?.openReports ?? 0;
}

/** The search text may be a whole link to a page. */
export async function listPages(search: string, only: PageFilter, offset: number) {
  const supabase = await createServerSupabase();
  return unwrap(await supabase.rpc('admin_list_pages', { p_search: search.replace(/^.*\/u\//, ''), p_only: only, p_offset: offset })) as { total: number; pages: AdminPageRow[] };
}

export async function getPage(id: string): Promise<AdminPage> {
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createServerSupabase();
  const page = unwrap(await supabase.rpc('admin_get_page', { p_page_id: id })) as AdminPage;
  return { ...page, published: page.published && pageDraftSchema.parse(page.published) };
}

export async function getAiUsage(days: number) {
  const supabase = await createServerSupabase();
  return unwrap(await supabase.rpc('admin_ai_usage', { p_days: days })) as AdminAiUsage;
}

/** Null when the AI service does not answer. */
export async function getAiCeiling(): Promise<number | null> {
  const response = await callAiService('/v1/ceiling', 3_000);
  return response ? (await response.json()).dailyTokens : null;
}

export async function listInvites() {
  const supabase = await createServerSupabase();
  return unwrap(await supabase.rpc('admin_list_invites')) as AdminInvite[];
}
