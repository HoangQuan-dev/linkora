import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '@/lib/auth';
import { env } from '@/lib/env';
import { createServerSupabase } from '@/lib/supabase/server';

/** Links in emails. Unlike /auth/callback this needs nothing from the browser that asked for the email. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const token = searchParams.get('token_hash');
  const type = searchParams.get('type');
  if (token && (type === 'email' || type === 'recovery')) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.verifyOtp({ token_hash: token, type });
    if (!error) return NextResponse.redirect(env.siteUrl + safeNextPath(searchParams.get('next')));
  }
  return NextResponse.redirect(`${env.siteUrl}/?link=expired`);
}
