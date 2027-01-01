'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { dismissReports, setPageHidden } from '@/lib/admin/actions';
import { callAction } from '@/lib/page/call-action';
import type { ActionError, ActionResult } from '@/lib/page/types';

export function PageActions({ pageId, isHidden, hasReports }: { pageId: string; isHidden: boolean; hasReports: boolean }) {
  const t = useTranslations('admin');
  const errors = useTranslations('errors.action');
  const [isAsking, setIsAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const [done, setDone] = useState<'dismissed' | 'hiddenNow' | 'openNow' | null>(null);

  async function run(action: Promise<ActionResult<null>>, success: typeof done) {
    setBusy(true);
    setError(null);
    setDone(null);
    const result = await callAction(action);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setIsAsking(false);
    setReason('');
    setDone(success);
  }

  function changeHidden(event: FormEvent) {
    event.preventDefault();
    void run(setPageHidden(pageId, isHidden ? null : reason), isHidden ? 'openNow' : 'hiddenNow');
  }

  const label = t(isHidden ? 'open' : 'hide');
  const problem = error && <Notice tone="bad">{errors(error)}</Notice>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {hasReports && (
          <Button variant="secondary" disabled={busy} onClick={() => run(dismissReports(pageId), 'dismissed')}>
            {t('dismiss')}
          </Button>
        )}
        <Button variant={isHidden ? 'primary' : 'danger'} disabled={busy} onClick={() => setIsAsking(true)}>
          {label}
        </Button>
      </div>
      {!isAsking && problem}
      {done && <Notice tone="good">{t(done)}</Notice>}
      {isAsking && (
        <Dialog title={label} onClose={() => setIsAsking(false)}>
          <form onSubmit={changeHidden} className="space-y-4">
            {isHidden ? (
              <p>{t('openWarning')}</p>
            ) : (
              <TextArea label={t('reason')} hint={t('reasonHint')} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
            )}
            {problem}
            <Button type="submit" variant={isHidden ? 'primary' : 'danger'} disabled={busy || (!isHidden && !reason.trim())} className="w-full">
              {label}
            </Button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
