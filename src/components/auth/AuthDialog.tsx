'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { authErrorKey } from '@/lib/auth';
import { env } from '@/lib/env';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { PasswordField } from './PasswordField';

type Mode = 'signIn' | 'signUp';

type AuthDialogProps = {
  initialMode?: Mode;
  /** Shown over the editor when the session ends: only sign-in, and it cannot be dismissed. */
  sessionExpired?: boolean;
  onClose?: () => void;
  onSignedIn: (userId: string) => void;
};

export function AuthDialog({ initialMode = 'signIn', sessionExpired = false, onClose, onSignedIn }: AuthDialogProps) {
  const t = useTranslations();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function run(action: () => Promise<{ error: unknown }>) {
    setBusy(true);
    setError(null);
    setSent(null);
    const { error } = await action().catch((error: unknown) => ({ error }));
    if (error) setError(t(`errors.${authErrorKey(error)}`));
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const { auth } = createBrowserSupabase();
    void run(async () => {
      if (mode === 'signIn') {
        const { data, error } = await auth.signInWithPassword({ email, password });
        if (!error) onSignedIn(data.user.id);
        return { error };
      }
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: `${env.siteUrl}/auth/callback` } });
      if (data.session) onSignedIn(data.session.user.id);
      else if (!error) setSent(t('auth.checkSignUpEmail', { email }));
      return { error };
    });
  }

  function resetPassword() {
    if (!email) return setError(t('auth.enterEmailFirst'));
    void run(async () => {
      const redirectTo = `${env.siteUrl}/auth/callback?next=/auth/update-password`;
      const { error } = await createBrowserSupabase().auth.resetPasswordForEmail(email, { redirectTo });
      if (!error) setSent(t('auth.checkResetEmail', { email }));
      return { error };
    });
  }

  function switchMode() {
    setMode(mode === 'signIn' ? 'signUp' : 'signIn');
    setError(null);
    setSent(null);
  }

  return (
    <Dialog title={t(`auth.${mode}Title`)} onClose={onClose}>
      {sessionExpired && <p>{t('auth.sessionExpired')}</p>}
      <form onSubmit={submit} className="space-y-4">
        <TextField label={t('auth.email')} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <PasswordField
          label={t('auth.password')}
          hint={mode === 'signUp' ? t('auth.passwordHint') : undefined}
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error && <Notice tone="bad">{error}</Notice>}
        {sent && <Notice tone="good">{sent}</Notice>}
        <Button type="submit" disabled={busy} className="w-full">
          {t(`auth.${mode}`)}
        </Button>
      </form>
      <div className="flex flex-col">
        {mode === 'signIn' && (
          <Button variant="quiet" onClick={resetPassword} disabled={busy}>
            {t('auth.forgot')}
          </Button>
        )}
        {!sessionExpired && (
          <Button variant="quiet" onClick={switchMode}>
            {t(mode === 'signIn' ? 'auth.toSignUp' : 'auth.toSignIn')}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
