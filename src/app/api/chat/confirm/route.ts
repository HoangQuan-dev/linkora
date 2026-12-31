import { after } from 'next/server';
import { z } from 'zod';
import { decisionSchema, usernameSchema } from '@/lib/ai/chat-reply';
import { callAiService } from '@/lib/ai/service';
import { isFromThisSite, readVisitorId } from '@/lib/ai/visitor';
import { isOwnerOf } from '@/lib/page/is-owner';
import { createServerSupabase } from '@/lib/supabase/server';

export const maxDuration = 60;

const bodySchema = z.object({ username: usernameSchema, confirmationId: z.uuid(), agree: z.boolean() });

/** The visitor agrees to send their request, or cancels it. */
export async function POST(request: Request) {
  if (!isFromThisSite(request)) return new Response(null, { status: 403 });
  const input = bodySchema.safeParse(await request.json().catch(() => null));
  const visitorId = await readVisitorId();
  if (!input.success || !visitorId) return new Response(null, { status: 400 });

  const isOwner = await isOwnerOf(await createServerSupabase(), input.data.username);
  const response = await callAiService('/v1/chat/confirm', 10_000, { ...input.data, visitorId, isOwner });
  const decision = decisionSchema.safeParse(await response?.json().catch(() => null));
  if (!decision.success) return new Response(null, { status: 503 });
  // The visitor does not wait for the email
  if (decision.data.result === 'sent') after(() => callAiService('/v1/leads/notify', 45_000, {}));
  return Response.json(decision.data);
}
