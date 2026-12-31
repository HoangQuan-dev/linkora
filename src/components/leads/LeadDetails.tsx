'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Choices } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { normalizeUrl } from '@/lib/links';
import { callAction } from '@/lib/page/call-action';
import { deleteLead, getLeadMessages, setLeadStatus } from '@/lib/page/leads';
import { LEAD_STATUSES, type ActionResult, type Lead, type LeadMessage, type LeadStatus } from '@/lib/page/types';

type LeadDetailsProps = {
  lead: Lead;
  /** With null after the request was deleted. */
  onChanged: (lead: Lead | null) => void;
  onClose: () => void;
};

export function LeadDetails({ lead, onChanged, onClose }: LeadDetailsProps) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  async function run(action: Promise<ActionResult<null>>, next: Lead | null) {
    setBusy(true);
    const { ok } = await callAction(action);
    setBusy(false);
    setHasFailed(!ok);
    if (ok) onChanged(next);
  }

  return (
    <Dialog title={lead.name ?? lead.contact} onClose={onClose}>
      <dl className="space-y-3">
        <div>
          <dt className="text-sm text-muted">{t('leads.contact')}</dt>
          <dd className="font-semibold wrap-anywhere">
            <Contact contact={lead.contact} />
          </dd>
        </div>
        {lead.answers.map(({ question, answer }, index) => (
          <div key={index}>
            <dt className="text-sm text-muted wrap-anywhere">{question}</dt>
            <dd className="font-semibold whitespace-pre-line wrap-anywhere">{answer}</dd>
          </div>
        ))}
      </dl>
      <Choices
        label={t('leads.statusLabel')}
        value={lead.status}
        disabled={busy}
        onChange={(status: LeadStatus) => run(setLeadStatus(lead.id, status), { ...lead, status })}
        options={LEAD_STATUSES.map((value) => ({ value, label: t(`leads.status.${value}`) }))}
      />
      {lead.hasConversation ? <Conversation leadId={lead.id} /> : <p className="text-sm text-muted">{t('leads.conversationGone')}</p>}
      {hasFailed && <Notice tone="bad">{t('errors.action.unavailable')}</Notice>}
      <div className="border-t border-line pt-4">
        {isDeleting ? (
          <div className="space-y-3">
            <p role="alert">{t('leads.deleteWarning')}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" disabled={busy} onClick={() => run(deleteLead(lead.id), null)}>
                {t('leads.deleteForGood')}
              </Button>
              <Button variant="secondary" autoFocus disabled={busy} onClick={() => setIsDeleting(false)}>
                {t('leads.keep')}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => setIsDeleting(true)}>
            {t('leads.delete')}
          </Button>
        )}
      </div>
    </Dialog>
  );
}

function Contact({ contact }: { contact: string }) {
  const url = normalizeUrl(contact);
  // A visitor typed it, so it never leads to a website
  if (!url || !/^(tel|mailto):/.test(url)) return contact;
  return (
    <a href={url} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">
      {contact}
    </a>
  );
}

function Conversation({ leadId }: { leadId: string }) {
  const t = useTranslations();
  const [result, setResult] = useState<ActionResult<LeadMessage[]> | null>(null);

  const load = async () => setResult(await callAction(getLeadMessages(leadId)));

  return (
    <details onToggle={(event) => event.currentTarget.open && !result?.ok && load()}>
      <summary className="min-h-11 py-2.5 font-semibold text-link">{t('leads.conversation')}</summary>
      {!result && <p role="status">{t('leads.loading')}</p>}
      {result?.ok === false && (
        <div className="space-y-3">
          <Notice tone="bad">{t(`errors.action.${result.error}`)}</Notice>
          <Button onClick={load}>{t('common.retry')}</Button>
        </div>
      )}
      {result?.ok && (
        <ol className="space-y-3">
          {result.data.map(({ role, text }, index) => (
            <li key={index}>
              <p className="text-sm text-muted">{t(role === 'visitor' ? 'leads.visitor' : 'chat.ai')}</p>
              <p className="whitespace-pre-line wrap-anywhere">{text}</p>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
