import { z } from 'zod';
import { MESSAGE_LIMIT } from '@/lib/ai/chat-reply';
import { callAiService } from '@/lib/ai/service';
import { isFromThisSite, keepVisitorId, readVisitorId } from '@/lib/ai/visitor';
import { isOwnerOf } from '@/lib/page/is-owner';
import { createServerSupabase } from '@/lib/supabase/server';

export const maxDuration = 30;

const usernameSchema = z.string().min(1).max(30);
const messageSchema = z.object({ username: usernameSchema, message: z.string().trim().min(1).max(MESSAGE_LIMIT), startLead: z.boolean().default(false) });

/** Whether the AI can answer now, and the visitor's conversation so far. */
export async function GET(request: Request) {
  const username = usernameSchema.safeParse(new URL(request.url).searchParams.get('username'));
  if (!username.success) return new Response(null, { status: 400 });
  const query = new URLSearchParams({ username: username.data, visitorId: (await readVisitorId()) ?? crypto.randomUUID() });
  const response = await callAiService(`/v1/chat?${query}`, 5_000);
  return Response.json(response ? await response.json() : { available: false, messages: [], confirmation: null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!isFromThisSite(request)) return new Response(null, { status: 403 });
  const input = messageSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });

  const visitorId = await keepVisitorId();
  const isOwner = await isOwnerOf(await createServerSupabase(), input.data.username);
  const response = await callAiService('/v1/chat', 25_000, { ...input.data, visitorId, isOwner });
  if (!response) return new Response(null, { status: 503 });
  return new Response(response.body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } });
}
