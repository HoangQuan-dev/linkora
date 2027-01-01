import { z } from 'zod';
import { usernameSchema } from '@/lib/ai/chat-reply';
import { isFromThisSite } from '@/lib/ai/visitor';
import { REPORT_LIMIT, REPORT_REASONS } from '@/lib/page/reports';
import { createServerSupabase } from '@/lib/supabase/server';

const reportSchema = z.object({ username: usernameSchema, reason: z.enum(REPORT_REASONS), details: z.string().trim().max(REPORT_LIMIT) });

export async function POST(request: Request) {
  if (!isFromThisSite(request)) return new Response(null, { status: 403 });
  const report = reportSchema.safeParse(await request.json().catch(() => null));
  if (!report.success) return new Response(null, { status: 400 });

  const supabase = await createServerSupabase();
  const { username, reason, details } = report.data;
  const { data: isKnown, error } = await supabase.rpc('report_page', { p_username: username, p_reason: reason, p_details: details });
  if (error) {
    console.error('report_page failed', error);
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: isKnown ? 204 : 404 });
}
