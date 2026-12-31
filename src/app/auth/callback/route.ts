import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '@/lib/auth';
import { env } from '@/lib/env';
import { createServerSupabase } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(env.siteUrl + safeNextPath(searchParams.get('next')));
  }
  return NextResponse.redirect(`${env.siteUrl}/?link=expired`);
}
