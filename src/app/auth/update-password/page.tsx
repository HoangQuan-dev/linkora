import { redirect } from 'next/navigation';
import { UpdatePasswordForm } from '@/components/auth/UpdatePasswordForm';
import { createServerSupabase } from '@/lib/supabase/server';

export default async function UpdatePasswordPage() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/?link=expired');
  return <UpdatePasswordForm />;
}
