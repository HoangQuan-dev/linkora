import { cookies } from 'next/headers';
import { z } from 'zod';
import { MESSAGE_LIMIT } from '@/lib/ai/chat-reply';
import { callAiService } from '@/lib/ai/service';
import { env } from '@/lib/env';
import { isOwnerOf } from '@/lib/page/is-owner';
import { createServerSupabase } from '@/lib/supabase/server';

export const maxDuration = 30;

// A random number, only used to find the conversation again and to count messages
const VISITOR_COOKIE = 'linkora-visitor';
const VISITOR_DAYS = 90;

const usernameSchema = z.string().min(1).max(30);
const messageSchema = z.object({ username: usernameSchema, message: z.string().trim().min(1).max(MESSAGE_LIMIT) });

async function readVisitorId() {
  return z.uuid().safeParse((await cookies()).get(VISITOR_COOKIE)?.value).data;
}

/** Whether the AI can answer now, and the visitor's conversation so far. */
export async function GET(request: Request) {
  const username = usernameSchema.safeParse(new URL(request.url).searchParams.get('username'));
  if (!username.success) return new Response(null, { status: 400 });
  const query = new URLSearchParams({ username: username.data, visitorId: (await readVisitorId()) ?? crypto.randomUUID() });
  const response = await callAiService(`/v1/chat?${query}`, 5_000);
  return Response.json(response ? await response.json() : { available: false, messages: [] }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(env.siteUrl).origin) return new Response(null, { status: 403 });
  const input = messageSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });

  const visitorId = (await readVisitorId()) ?? crypto.randomUUID();
  (await cookies()).set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.siteUrl.startsWith('https'),
    path: '/',
    maxAge: VISITOR_DAYS * 24 * 60 * 60,
  });
  const isOwner = await isOwnerOf(await createServerSupabase(), input.data.username);
  const response = await callAiService('/v1/chat', 25_000, { ...input.data, visitorId, isOwner });
  if (!response) return new Response(null, { status: 503 });
  return new Response(response.body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } });
}
