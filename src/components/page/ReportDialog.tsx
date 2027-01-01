'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { REPORT_LIMIT, REPORT_REASONS, type ReportReason } from '@/lib/page/reports';

export function ReportDialog({ username, onClose }: { username: string; onClose: () => void }) {
  const t = useTranslations('report');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'failed' | 'sent'>('writing');

  async function send(event: FormEvent) {
    event.preventDefault();
    setState('sending');
    const response = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, reason, details }),
    }).catch(() => null);
    setState(response?.ok ? 'sent' : 'failed');
  }

  return (
    <Dialog title={t('title')} onClose={onClose}>
      {state === 'sent' ? (
        <Notice tone="good">{t('sent')}</Notice>
      ) : (
        <form onSubmit={send} className="space-y-4">
          <fieldset>
            <legend className="font-semibold">{t('reason')}</legend>
            {REPORT_REASONS.map((value) => (
              <label key={value} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="reason" checked={reason === value} onChange={() => setReason(value)} className="size-5 accent-enamel" />
                {t(`reasons.${value}`)}
              </label>
            ))}
          </fieldset>
          <TextArea label={t('details')} hint={t('detailsHint')} maxLength={REPORT_LIMIT} value={details} onChange={(event) => setDetails(event.target.value)} />
          {state === 'failed' && <Notice tone="bad">{t('failed')}</Notice>}
          <Button type="submit" disabled={!reason || state === 'sending'} className="w-full">
            {t('send')}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
