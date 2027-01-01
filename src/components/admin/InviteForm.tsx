'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { invitePeople } from '@/lib/admin/actions';
import { env } from '@/lib/env';
import { callAction } from '@/lib/page/call-action';

export function InviteForm() {
  const t = useTranslations('admin');
  const errors = useTranslations('errors.action');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);

  async function invite(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setIsDone(false);
    const result = await callAction(invitePeople(text));
    setBusy(false);
    if (!result.ok) return setError(errors(result.error));
    if (result.data.wrong.length > 0) return setError(t('wrongEmails', { lines: result.data.wrong.join(', ') }));
    setText('');
    setIsDone(true);
  }

  return (
    <form onSubmit={invite} className="max-w-xl space-y-4">
      <TextArea label={t('emails')} hint={t('emailsHint')} error={error} autoCapitalize="none" spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} />
      <Button type="submit" disabled={busy || !text.trim()}>
        {t('invite')}
      </Button>
      {isDone && <Notice tone="good">{t('invited', { site: env.siteUrl })}</Notice>}
    </form>
  );
}
