'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { authErrorKey } from '@/lib/auth';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { PasswordField } from './PasswordField';

export function UpdatePasswordForm() {
  const t = useTranslations();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await createBrowserSupabase().auth.updateUser({ password });
    if (!error) return window.location.assign('/');
    setError(t(`errors.${authErrorKey(error)}`));
    setBusy(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6">
      <h1 className="wide text-3xl font-bold">{t('auth.newPasswordTitle')}</h1>
      <form onSubmit={submit} className="space-y-4">
        <PasswordField label={t('auth.newPassword')} hint={t('auth.passwordHint')} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" disabled={busy}>
          {t('auth.savePassword')}
        </Button>
      </form>
    </main>
  );
}
