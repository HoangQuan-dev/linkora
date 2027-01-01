'use client';

import { ChevronRight } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from '@/components/editor/EditorContext';
import { ActionFailed } from '@/components/ui/ActionFailed';
import { Button } from '@/components/ui/Button';
import { Choices } from '@/components/ui/Choices';
import { callAction } from '@/lib/page/call-action';
import { listLeads } from '@/lib/page/leads';
import { LEAD_STATUSES, type ActionResult, type Lead, type LeadStatus } from '@/lib/page/types';
import { cn } from '@/lib/utils';
import { LeadDetails } from './LeadDetails';

/** `onChanged` tells that a status changed or a request was deleted. */
export function LeadsPanel({ onChanged }: { onChanged: () => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const pageId = useEditor((state) => state.pageId);
  const hasAi = useEditor((state) => state.draft.blocks.some((block) => block.type === 'ai'));
  const [status, setStatus] = useState<LeadStatus | null>(null);
  const [pages, setPages] = useState(1);
  const [result, setResult] = useState<ActionResult<{ leads: Lead[]; hasMore: boolean }> | null>(null);
  const [openLead, setOpenLead] = useState<Lead | null>(null);
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    const thisLoad = ++lastLoad.current;
    const next = await callAction(listLeads(pageId, status, pages));
    // A slower, older reply must not replace a newer one
    if (thisLoad === lastLoad.current) setResult(next);
  }, [pageId, status, pages]);

  useEffect(() => {
    void load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  function show(next: LeadStatus | null) {
    setResult(null);
    setPages(1);
    setStatus(next);
  }

  function changed(id: string, lead: Lead | null) {
    // Another request may have been opened since
    setOpenLead((open) => (open?.id === id ? lead : open));
    void load();
    onChanged();
  }

  const leads = result?.ok ? result.data.leads : [];
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();

  return (
    <>
      {(leads.length > 0 || status) && (
        <Choices
          label={t('leads.show')}
          value={status}
          onChange={show}
          options={[{ value: null, label: t('leads.all') }, ...LEAD_STATUSES.map((value) => ({ value, label: t(`leads.status.${value}`) }))]}
        />
      )}
      {!result && <p role="status">{t('leads.loading')}</p>}
      {result?.ok === false && <ActionFailed error={result.error} onRetry={load} />}
      {result?.ok && leads.length === 0 && (
        <div className="py-6">
          <h2 className="wide text-xl font-bold">{t(status ? 'leads.noneWithStatus' : 'leads.emptyTitle')}</h2>
          {!status && <p className="mt-1 text-muted">{t(hasAi ? 'leads.emptyBody' : 'leads.emptyWithoutAi')}</p>}
        </div>
      )}
      {leads.length > 0 && (
        <ul aria-label={t('editor.leads')} className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {leads.map((lead) => (
            <li key={lead.id}>
              <button type="button" onClick={() => setOpenLead(lead)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-ground focus-visible:-outline-offset-2">
                <span className="min-w-0 grow">
                  <span className="block truncate font-semibold">{lead.name ?? lead.contact}</span>
                  {lead.answers[0] && <span className="block truncate text-sm">{lead.answers[0].answer}</span>}
                  <span className="block text-sm text-muted">{format.dateTime(new Date(lead.consentedAt), { dateStyle: 'medium', timeStyle: 'short', timeZone })}</span>
                </span>
                <span className={cn('shrink-0 rounded-full border px-2.5 py-0.5 text-sm font-semibold', lead.status === 'new' ? 'border-enamel bg-enamel text-white' : 'border-field-line text-muted')}>
                  {t(`leads.status.${lead.status}`)}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {result?.ok && result.data.hasMore && (
        <Button variant="secondary" onClick={() => setPages(pages + 1)}>
          {t('leads.more')}
        </Button>
      )}
      {openLead && <LeadDetails key={openLead.id} lead={openLead} onChanged={(lead) => changed(openLead.id, lead)} onClose={() => setOpenLead(null)} />}
    </>
  );
}
