import { z } from 'zod';
import { env } from '@/lib/env';
import { shouldRecordEvent } from '@/lib/page/events';
import { createServerSupabase } from '@/lib/supabase/server';

const eventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('view'), username: z.string().max(30) }),
  z.object({ type: z.literal('click'), username: z.string().max(30), blockId: z.uuid() }),
]);

export async function POST(request: Request) {
  const event = eventSchema.safeParse(await request.json().catch(() => null));
  if (!event.success) return new Response(null, { status: 400 });

  if (shouldRecordEvent(request.headers, new URL(env.siteUrl).origin)) {
    const supabase = await createServerSupabase();
    if (!(await isOwner(supabase, event.data.username))) {
      const { error } = await supabase.rpc('record_event', {
        p_username: event.data.username,
        p_type: event.data.type,
        p_block_id: event.data.type === 'click' ? event.data.blockId : undefined,
      });
      if (error) console.error('record_event failed', error);
    }
  }
  return new Response(null, { status: 204 });
}

async function isOwner(supabase: Awaited<ReturnType<typeof createServerSupabase>>, username: string) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return false;
  const { data: page } = await supabase.from('pages').select('username').maybeSingle();
  return page?.username?.toLowerCase() === username.toLowerCase();
}
