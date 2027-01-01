'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { removeInvite } from '@/lib/admin/actions';
import { callAction } from '@/lib/page/call-action';
import type { ActionError } from '@/lib/page/types';

export function RemoveInvite({ email }: { email: string }) {
  const t = useTranslations('admin');
  const errors = useTranslations('errors.action');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);

  async function remove() {
    setBusy(true);
    const result = await callAction(removeInvite(email));
    setBusy(false);
    setError(result.ok ? null : result.error);
  }

  return (
    <>
      {error && <span role="alert" className="text-sm text-bad">{errors(error)}</span>}
      <Button variant="quiet" disabled={busy} aria-label={t('removeNamed', { email })} onClick={remove}>
        {t('remove')}
      </Button>
    </>
  );
}
