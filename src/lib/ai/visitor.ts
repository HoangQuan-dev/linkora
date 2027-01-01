import 'server-only';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { env } from '@/lib/env';

// A random number, only used to find the conversation again and to count messages
const VISITOR_COOKIE = 'linkora-visitor';
const VISITOR_DAYS = 90;

export async function readVisitorId() {
  return z.uuid().safeParse((await cookies()).get(VISITOR_COOKIE)?.value).data;
}

export async function keepVisitorId() {
  const visitorId = (await readVisitorId()) ?? crypto.randomUUID();
  (await cookies()).set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.siteUrl.startsWith('https'),
    path: '/',
    maxAge: VISITOR_DAYS * 24 * 60 * 60,
  });
  return visitorId;
}

export const isFromThisSite = (request: Request) => request.headers.get('origin') === new URL(env.siteUrl).origin;
