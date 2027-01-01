import { z } from 'zod';
import { COMMAND_LIMIT } from '@/lib/ai/block-drafts';
import { callAiService, isAiConfigured } from '@/lib/ai/service';
import { isFromThisSite } from '@/lib/ai/visitor';
import { createServerSupabase } from '@/lib/supabase/server';

export const maxDuration = 30;

const bodySchema = z.object({ pageId: z.uuid(), command: z.string().trim().min(1).max(COMMAND_LIMIT) });

/** A route and not a server action: the browser sends those one by one, so a slow draft would hold back saving. */
export async function POST(request: Request) {
  if (!isFromThisSite(request)) return new Response(null, { status: 403 });
  const input = bodySchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  if (!isAiConfigured) return new Response(null, { status: 503 });

  const { pageId, command } = input.data;
  const supabase = await createServerSupabase();
  const { data, error: signInError } = await supabase.auth.getUser();
  if (!data.user) return new Response(null, { status: signInError?.name === 'AuthRetryableFetchError' ? 503 : 401 });

  const { data: isAllowed, error } = await supabase.rpc('take_draft_command', { p_page_id: pageId });
  if (error) {
    // The browser is now signed in to another account
    if (error.message === 'page_not_found') return new Response(null, { status: 401 });
    console.error('take_draft_command failed', error);
    return new Response(null, { status: 503 });
  }
  if (!isAllowed) return new Response(null, { status: 429 });

  const response = await callAiService('/v1/blocks/draft', 25_000, { pageId, command });
  if (!response) return new Response(null, { status: 503 });
  if (!response.ok) return Response.json({ reason: 'ceiling' }, { status: 429 });
  return new Response(response.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
