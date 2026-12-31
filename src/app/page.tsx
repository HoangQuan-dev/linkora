import { EditorApp } from '@/components/editor/EditorApp';
import { LoadFailed } from '@/components/editor/LoadFailed';
import { SignedOutHome } from '@/components/home/SignedOutHome';
import { getOrCreateOwnerPage } from '@/lib/page/actions';
import { createServerSupabase } from '@/lib/supabase/server';

export default async function Home({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const page = await getOrCreateOwnerPage();
  if (!page.ok) return page.error === 'signed_out' ? <SignedOutHome linkExpired={(await searchParams).link === 'expired'} /> : <LoadFailed />;

  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return <LoadFailed />;
  return <EditorApp initialPage={page.data} user={{ id: data.user.id, email: data.user.email ?? '' }} />;
}
