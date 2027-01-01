'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { fail, type ActionResult } from '@/lib/page/types';
import { createServerSupabase } from '@/lib/supabase/server';

// The database refuses everyone who is not an operator

const reasonSchema = z.string().trim().min(1).max(500);
const emailSchema = z.email().max(320);

function finish(error: { code: string; message: string } | null): ActionResult<null> {
  if (error) {
    if (error.code === '42501' || error.message === 'not_operator') return fail('signed_out');
    console.error('Action of an operator failed', error);
    return fail('unavailable');
  }
  revalidatePath('/admin', 'layout');
  return { ok: true, data: null };
}

/** Without a reason the page is opened again. */
export async function setPageHidden(pageId: string, reason: string | null): Promise<ActionResult<null>> {
  const input = z.object({ pageId: z.uuid(), reason: reasonSchema.nullable() }).safeParse({ pageId, reason });
  if (!input.success) return fail('invalid');
  const supabase = await createServerSupabase();
  // Without a default in SQL the generated type leaves out that null is allowed
  const { error } = await supabase.rpc('admin_set_page_hidden', { p_page_id: input.data.pageId, p_reason: input.data.reason as string });
  return finish(error);
}

export async function dismissReports(pageId: string): Promise<ActionResult<null>> {
  if (!z.uuid().safeParse(pageId).success) return fail('invalid');
  const supabase = await createServerSupabase();
  return finish((await supabase.rpc('admin_resolve_reports', { p_page_id: pageId })).error);
}

/** One address on each line. Gives the lines that are no address; then nobody is invited. */
export async function invitePeople(text: string): Promise<ActionResult<{ wrong: string[] }>> {
  if (typeof text !== 'string' || text.length > 20_000) return fail('invalid');
  const emails = [...new Set(text.split('\n').map((line) => line.trim().toLowerCase()).filter(Boolean))];
  const wrong = emails.filter((email) => !emailSchema.safeParse(email).success);
  if (wrong.length > 0) return { ok: true, data: { wrong } };
  const supabase = await createServerSupabase();
  const { error } = await supabase.from('invites').upsert(emails.map((email) => ({ email })), { ignoreDuplicates: true });
  const result = finish(error);
  return result.ok ? { ok: true, data: { wrong } } : result;
}

export async function removeInvite(email: string): Promise<ActionResult<null>> {
  if (!emailSchema.safeParse(email).success) return fail('invalid');
  const supabase = await createServerSupabase();
  return finish((await supabase.from('invites').delete().eq('email', email)).error);
}
